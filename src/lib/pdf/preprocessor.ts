import { PDFDocument, degrees } from "pdf-lib";
import { readFile, writeFile } from "fs/promises";
import path from "path";
import { prisma } from "@/lib/db";
import { renderPageToImage, extractPageText, releaseDoc } from "./renderer";
import { analyzePageImage } from "./analyzer";

const STORAGE_DIR = process.env.STORAGE_DIR || "./storage";

/**
 * Render-only mode: just extract pages as single-page PDFs without blank detection or rotation.
 * Used when preprocessing is skipped.
 */
export async function renderOnlyUpload(uploadId: string) {
  console.log(`[render-only] Starting render-only for upload ${uploadId}`);

  const upload = await prisma.upload.findUniqueOrThrow({
    where: { id: uploadId },
  });
  console.log(`[render-only] Loaded upload: "${upload.originalName}" (${upload.totalPages} pages)`);

  const pagesDir = path.join(STORAGE_DIR, "pages", uploadId);

  for (let i = 1; i <= upload.totalPages; i++) {
    console.log(`[render-only] Extracting page ${i}/${upload.totalPages}`);
    let pagePath: string;
    try {
      pagePath = await renderPageToImage(upload.filePath, i, pagesDir);
    } catch (err) {
      console.error(`[render-only] FAILED to extract page ${i}:`, err);
      throw new Error(`Failed to extract page ${i}: ${err instanceof Error ? err.message : String(err)}`);
    }

    await prisma.page.update({
      where: { uploadId_pageNumber: { uploadId, pageNumber: i } },
      data: { imagePath: pagePath },
    });
  }

  releaseDoc(upload.filePath);
  console.log(`[render-only] All ${upload.totalPages} pages extracted`);
}

/**
 * Stage 1: Preprocess a PDF upload.
 * - Extract pages as single-page PDFs
 * - Detect blank pages (via content stream size)
 * - Detect and fix rotation
 * - Update DB records
 */
export async function preprocessUpload(uploadId: string) {
  console.log(`[preprocess] Starting preprocessing for upload ${uploadId}`);

  const upload = await prisma.upload.findUniqueOrThrow({
    where: { id: uploadId },
    include: { pages: { orderBy: { pageNumber: "asc" } } },
  });
  console.log(`[preprocess] Loaded upload: "${upload.originalName}" (${upload.totalPages} pages)`);
  console.log(`[preprocess] PDF path: ${upload.filePath}`);

  const pdfBytes = await readFile(upload.filePath);
  console.log(`[preprocess] Read PDF file: ${(pdfBytes.length / 1024).toFixed(0)} KB`);

  const pdfDoc = await PDFDocument.load(pdfBytes);
  const totalPages = pdfDoc.getPageCount();
  console.log(`[preprocess] pdf-lib loaded document: ${totalPages} pages`);

  const pagesDir = path.join(STORAGE_DIR, "pages", uploadId);
  const uploadDir = path.join(STORAGE_DIR, "uploads", uploadId);

  // Detect majority orientation for rotation heuristic
  let portraitCount = 0;
  let landscapeCount = 0;
  for (let i = 0; i < totalPages; i++) {
    const page = pdfDoc.getPage(i);
    const { width, height } = page.getSize();
    if (height >= width) portraitCount++;
    else landscapeCount++;
  }
  const majorityIsPortrait = portraitCount >= landscapeCount;
  console.log(`[preprocess] Orientation: ${portraitCount} portrait, ${landscapeCount} landscape (majority=${majorityIsPortrait ? "portrait" : "landscape"})`);

  let blankCount = 0;
  let rotatedCount = 0;

  // Process each page
  for (let i = 0; i < totalPages; i++) {
    const pageNumber = i + 1;
    const page = pdfDoc.getPage(i);
    const { width, height } = page.getSize();

    console.log(`[preprocess] --- Page ${pageNumber}/${totalPages} (${Math.round(width)}x${Math.round(height)}) ---`);

    // Rotation correction: if landscape in a mostly-portrait doc
    let rotationApplied = 0;
    if (majorityIsPortrait && width > height * 1.1) {
      page.setRotation(degrees(90));
      rotationApplied = 90;
      rotatedCount++;
      console.log(`[preprocess] Page ${pageNumber}: rotated 90° (was landscape in portrait doc)`);
    }

    // Extract page as single-page PDF
    let pagePath: string;
    try {
      pagePath = await renderPageToImage(upload.filePath, pageNumber, pagesDir);
    } catch (err) {
      console.error(`[preprocess] FAILED to extract page ${pageNumber}:`, err);
      throw new Error(`Failed to extract page ${pageNumber}: ${err instanceof Error ? err.message : String(err)}`);
    }

    // Extract text and analyze for blankness
    let text: string;
    try {
      text = await extractPageText(upload.filePath, pageNumber);
    } catch (err) {
      console.error(`[preprocess] FAILED to extract text from page ${pageNumber}:`, err);
      text = "";
    }

    const analysis = await analyzePageImage(pagePath, text);
    const isBlank = analysis.isBlank;
    const contentDensity = analysis.contentDensity;

    console.log(`[preprocess] Page ${pageNumber}: density=${(contentDensity * 100).toFixed(2)}%, textLen=${analysis.textLength}, blank=${isBlank}`);
    if (isBlank) blankCount++;

    // Update page record
    await prisma.page.update({
      where: {
        uploadId_pageNumber: { uploadId, pageNumber },
      },
      data: {
        isBlank,
        isRemoved: isBlank,
        rotationApplied,
        contentDensity,
        imagePath: pagePath,
      },
    });
  }

  // Save preprocessed PDF (with rotation fixes)
  const preprocessedBytes = await pdfDoc.save();
  const preprocessedPath = path.join(uploadDir, "preprocessed.pdf");
  await writeFile(preprocessedPath, preprocessedBytes);

  // Release cached pdfjs document
  releaseDoc(upload.filePath);

  console.log(`[preprocess] Complete: ${blankCount} blank pages removed, ${rotatedCount} pages rotated`);
  console.log(`[preprocess] Preprocessed PDF saved to ${preprocessedPath}`);
}
