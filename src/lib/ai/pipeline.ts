import { prisma } from "@/lib/db";
import { toolCall, getDefaultConfig } from "./tool-call";
import "./providers";
import { OCR_PROMPT, SEGMENTATION_PROMPT } from "./prompts";
import { SEGMENT_COLORS } from "@/lib/constants";
import { getPageBase64 } from "@/lib/pdf/renderer";

// Fireworks rate limits: 1 req/s soft limit
// We send OCR requests in parallel batches with a delay between batches
const OCR_BATCH_SIZE = 3; // concurrent requests per batch
const BATCH_DELAY_MS = 1500; // delay between batches

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Process a single page OCR and save result to DB.
 */
async function ocrSinglePage(
  page: { id: string; pageNumber: number; imagePath: string | null },
  config: ReturnType<typeof getDefaultConfig>
): Promise<void> {
  if (!page.imagePath) {
    console.warn(`[ocr] Page ${page.pageNumber}: skipping — no image`);
    return;
  }

  const pageData = await getPageBase64(page.imagePath);
  console.log(`[ocr] Page ${page.pageNumber}: sending (${(pageData.base64.length / 1024).toFixed(0)} KB)`);

  const result = await toolCall(
    { images: [pageData] },
    OCR_PROMPT,
    config,
    (raw) => raw
  );

  const preview = result.raw.slice(0, 80).replace(/\n/g, " ");
  console.log(`[ocr] Page ${page.pageNumber}: ${result.raw.length} chars — "${preview}..."`);

  if (!result.parsed || result.parsed.trim().length === 0) {
    console.warn(`[ocr] Page ${page.pageNumber}: empty response`);
  }

  await prisma.page.update({
    where: { id: page.id },
    data: {
      ocrText: result.parsed || "[MODEL RETURNED EMPTY]",
      ocrCompleted: true,
    },
  });
}

/**
 * Pass 1: OCR Crawler — process pages in parallel batches.
 */
export async function runOcrCrawl(uploadId: string) {
  const config = getDefaultConfig();
  console.log(`[ocr] Starting OCR — provider: ${config.provider}, model: ${config.model}`);
  console.log(`[ocr] API key: ${config.apiKey ? "yes (" + config.apiKey.slice(0, 8) + "...)" : "MISSING"}`);
  console.log(`[ocr] Batch size: ${OCR_BATCH_SIZE}, batch delay: ${BATCH_DELAY_MS}ms`);

  const pages = await prisma.page.findMany({
    where: { uploadId, isRemoved: false },
    orderBy: { pageNumber: "asc" },
  });
  console.log(`[ocr] ${pages.length} pages to process`);

  // Process in batches for rate limiting
  for (let batchStart = 0; batchStart < pages.length; batchStart += OCR_BATCH_SIZE) {
    const batch = pages.slice(batchStart, batchStart + OCR_BATCH_SIZE);
    const batchNum = Math.floor(batchStart / OCR_BATCH_SIZE) + 1;
    const totalBatches = Math.ceil(pages.length / OCR_BATCH_SIZE);

    console.log(`[ocr] Batch ${batchNum}/${totalBatches}: pages ${batch.map(p => p.pageNumber).join(", ")}`);

    // Run batch in parallel
    const results = await Promise.allSettled(
      batch.map((page) => ocrSinglePage(page, config))
    );

    // Check for failures
    for (let i = 0; i < results.length; i++) {
      if (results[i].status === "rejected") {
        const err = (results[i] as PromiseRejectedResult).reason;
        console.error(`[ocr] Page ${batch[i].pageNumber} FAILED:`, err);
        throw new Error(`OCR failed on page ${batch[i].pageNumber}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    // Rate limit delay between batches (skip after last batch)
    if (batchStart + OCR_BATCH_SIZE < pages.length) {
      console.log(`[ocr] Waiting ${BATCH_DELAY_MS}ms before next batch...`);
      await sleep(BATCH_DELAY_MS);
    }
  }

  console.log(`[ocr] OCR complete for upload ${uploadId}`);
}

type SegmentationResult = {
  label: string;
  pages: number[];
  reasoning: string;
}[];

/**
 * Pass 2: Segmentation Agent — analyze all OCR results and group into documents.
 */
export async function runSegmentation(uploadId: string) {
  const config = getDefaultConfig();
  console.log(`[segment] Starting segmentation for upload ${uploadId}`);

  const pages = await prisma.page.findMany({
    where: { uploadId, isRemoved: false, ocrCompleted: true },
    orderBy: { pageNumber: "asc" },
  });
  console.log(`[segment] ${pages.length} OCR'd pages`);

  const ocrSummary = pages
    .map((p) => `--- Page ${p.pageNumber} ---\n${p.ocrText || "[NO TEXT]"}`)
    .join("\n\n");

  // Check if we got any meaningful OCR text
  const pagesWithText = pages.filter(
    (p) => p.ocrText && p.ocrText !== "[EMPTY PAGE]" && p.ocrText !== "[MODEL RETURNED EMPTY]" && p.ocrText.trim().length > 0
  );
  console.log(`[segment] ${pagesWithText.length}/${pages.length} pages have meaningful OCR text`);

  if (pagesWithText.length === 0) {
    console.log(`[segment] No meaningful OCR text — creating single fallback segment`);
    const segment = await prisma.segment.create({
      data: {
        uploadId,
        label: "Document",
        colorHex: SEGMENT_COLORS[0],
        sortOrder: 0,
        aiReasoning: "No text content detected — all pages grouped as a single document",
      },
    });
    await prisma.page.updateMany({
      where: { uploadId, isRemoved: false },
      data: { segmentId: segment.id },
    });
    return;
  }

  console.log(`[segment] Sending ${(ocrSummary.length / 1024).toFixed(1)} KB to ${config.provider}...`);

  const result = await toolCall<SegmentationResult>(
    { text: ocrSummary },
    SEGMENTATION_PROMPT,
    config,
    (raw) => {
      const jsonMatch = raw.match(/\[\s*\{[\s\S]*\}\s*\]/);
      if (!jsonMatch) {
        console.error(`[segment] No JSON found in response:\n${raw.slice(0, 500)}`);
        throw new Error("No JSON array found in segmentation response");
      }
      return JSON.parse(jsonMatch[0]);
    }
  );

  console.log(`[segment] ${result.parsed.length} segments returned`);

  for (let i = 0; i < result.parsed.length; i++) {
    const seg = result.parsed[i];
    const colorHex = SEGMENT_COLORS[i % SEGMENT_COLORS.length];

    console.log(`[segment] "${seg.label}" — pages [${seg.pages.join(", ")}]`);

    const segment = await prisma.segment.create({
      data: {
        uploadId,
        label: seg.label,
        colorHex,
        sortOrder: i,
        aiReasoning: seg.reasoning,
      },
    });

    await prisma.page.updateMany({
      where: { uploadId, pageNumber: { in: seg.pages } },
      data: { segmentId: segment.id },
    });
  }

  console.log(`[segment] Segmentation complete`);
}
