import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { preprocessUpload, renderOnlyUpload } from "@/lib/pdf/preprocessor";
import { runOcrCrawl, runSegmentation } from "@/lib/ai/pipeline";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { searchParams } = new URL(request.url);
  const skipPreprocessing = searchParams.get("skipPreprocessing") === "true";

  console.log(`[process] Received process request for upload ${id} (skipPreprocessing=${skipPreprocessing})`);

  const upload = await prisma.upload.findUnique({ where: { id } });
  if (!upload) {
    console.error(`[process] Upload ${id} not found`);
    return NextResponse.json({ error: "Upload not found" }, { status: 404 });
  }

  // Don't re-process if already past preprocessing
  if (upload.status !== "PREPROCESSING") {
    console.log(`[process] Upload ${id} already in status ${upload.status}, skipping`);
    return NextResponse.json({ status: upload.status });
  }

  console.log(`[process] Starting pipeline for upload ${id} ("${upload.originalName}")`);

  // Run the pipeline asynchronously (don't await — let it run in background)
  runPipeline(id, skipPreprocessing).catch((err) => {
    console.error(`[process] Pipeline FAILED for upload ${id}:`, err);
    prisma.upload
      .update({
        where: { id },
        data: {
          status: "FAILED",
          errorMessage: err instanceof Error ? err.message : "Unknown error",
        },
      })
      .catch((dbErr) =>
        console.error(`[process] Failed to update error status in DB:`, dbErr)
      );
  });

  return NextResponse.json({ status: "PREPROCESSING" });
}

async function runPipeline(uploadId: string, skipPreprocessing: boolean) {
  const startTime = Date.now();

  // Stage 1: Preprocessing (or just render pages if skipped)
  if (skipPreprocessing) {
    console.log(`[pipeline] ========== STAGE 1: RENDER ONLY (preprocessing skipped) ==========`);
    await prisma.upload.update({
      where: { id: uploadId },
      data: { status: "PREPROCESSING" },
    });
    const renderStart = Date.now();
    await renderOnlyUpload(uploadId);
    console.log(`[pipeline] Render completed in ${((Date.now() - renderStart) / 1000).toFixed(1)}s`);
  } else {
    console.log(`[pipeline] ========== STAGE 1: PREPROCESSING ==========`);
    await prisma.upload.update({
      where: { id: uploadId },
      data: { status: "PREPROCESSING" },
    });
    const preprocessStart = Date.now();
    await preprocessUpload(uploadId);
    console.log(`[pipeline] Preprocessing completed in ${((Date.now() - preprocessStart) / 1000).toFixed(1)}s`);
  }

  // Stage 2a: OCR
  console.log(`[pipeline] ========== STAGE 2a: OCR CRAWL ==========`);
  await prisma.upload.update({
    where: { id: uploadId },
    data: { status: "OCR_CRAWLING" },
  });
  const ocrStart = Date.now();
  await runOcrCrawl(uploadId);
  console.log(`[pipeline] OCR crawl completed in ${((Date.now() - ocrStart) / 1000).toFixed(1)}s`);

  // Stage 2b: Segmentation
  console.log(`[pipeline] ========== STAGE 2b: SEGMENTATION ==========`);
  await prisma.upload.update({
    where: { id: uploadId },
    data: { status: "SEGMENTING" },
  });
  const segmentStart = Date.now();
  await runSegmentation(uploadId);
  console.log(`[pipeline] Segmentation completed in ${((Date.now() - segmentStart) / 1000).toFixed(1)}s`);

  // Done — ready for review
  await prisma.upload.update({
    where: { id: uploadId },
    data: { status: "REVIEW" },
  });

  const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`[pipeline] ========== PIPELINE COMPLETE ==========`);
  console.log(`[pipeline] Upload ${uploadId} ready for review (total: ${totalTime}s)`);
}
