import { createCanvas } from "@napi-rs/canvas";
import { mkdir, writeFile, readFile } from "fs/promises";
import path from "path";

let pdfjsLib: typeof import("pdfjs-dist");

async function getPdfjs() {
  if (!pdfjsLib) {
    console.log("[renderer] Loading pdfjs-dist legacy build for Node.js...");
    pdfjsLib = await import("pdfjs-dist/legacy/build/pdf.mjs");

    const workerPath = path.join(
      process.cwd(),
      "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs"
    );
    pdfjsLib.GlobalWorkerOptions.workerSrc = workerPath;

    console.log("[renderer] pdfjs-dist legacy build loaded");
  }
  return pdfjsLib;
}

const RENDER_SCALE = 2;

// Cache parsed PDF documents to avoid re-reading from disk per page
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const docCache = new Map<string, any>();

async function loadDoc(pdfPath: string) {
  if (docCache.has(pdfPath)) {
    return docCache.get(pdfPath);
  }
  const pdfjs = await getPdfjs();
  const buffer = await readFile(pdfPath);
  const data = new Uint8Array(buffer);
  console.log(`[renderer] Loading PDF: ${path.basename(pdfPath)} (${(data.length / 1024).toFixed(0)} KB)`);
  const doc = await pdfjs.getDocument({ data }).promise;
  docCache.set(pdfPath, doc);
  return doc;
}

/** Clear a cached document after processing is done. */
export function releaseDoc(pdfPath: string) {
  const doc = docCache.get(pdfPath);
  if (doc) {
    doc.destroy();
    docCache.delete(pdfPath);
    console.log(`[renderer] Released cached doc: ${path.basename(pdfPath)}`);
  }
}

/**
 * Render a single page to PNG and extract its text in one pass.
 * The PDF document is loaded once and cached for all pages.
 */
export async function renderPageToImage(
  pdfPath: string,
  pageNumber: number,
  outputDir: string
): Promise<string> {
  const doc = await loadDoc(pdfPath);
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale: RENDER_SCALE });

  const canvas = createCanvas(viewport.width, viewport.height);
  const context = canvas.getContext("2d");

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await page.render({ canvasContext: context as any, viewport } as any).promise;

  await mkdir(outputDir, { recursive: true });
  const outputPath = path.join(
    outputDir,
    `page-${String(pageNumber).padStart(3, "0")}.png`
  );
  const pngBuffer = canvas.toBuffer("image/png");
  await writeFile(outputPath, pngBuffer);

  if (pngBuffer.length < 5000) {
    console.warn(`[renderer] Page ${pageNumber}: ${pngBuffer.length} bytes — may be blank`);
  } else {
    console.log(`[renderer] Page ${pageNumber}: ${(pngBuffer.length / 1024).toFixed(0)} KB PNG saved`);
  }

  return outputPath;
}

/**
 * Extract embedded text from a page (structural text, not scanned).
 * Uses the same cached document as renderPageToImage.
 */
export async function extractPageText(
  pdfPath: string,
  pageNumber: number
): Promise<string> {
  const doc = await loadDoc(pdfPath);
  const page = await doc.getPage(pageNumber);
  const content = await page.getTextContent();
  const text = content.items
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((item: any) => (item.str ?? ""))
    .join(" ")
    .trim();
  console.log(`[renderer] Page ${pageNumber} text: ${text.length} chars`);
  return text;
}

/**
 * Get base64-encoded PNG for sending to AI models.
 */
export async function getPageBase64(pagePath: string): Promise<{ base64: string; mimeType: string }> {
  const buffer = await readFile(pagePath);
  return { base64: buffer.toString("base64"), mimeType: "image/png" };
}
