import { PDFDocument } from "pdf-lib";
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";

const STORAGE_DIR = process.env.STORAGE_DIR || "./storage";

type SplitSegment = {
  label: string;
  pageNumbers: number[]; // 1-indexed original page numbers
  sourceFileName: string;
};

export type SplitResult = {
  label: string;
  fileName: string;
  filePath: string;
  pageCount: number;
  fileSize: number;
  sourcePages: number[];
  sourceFileName: string;
};

/**
 * Split a PDF into individual documents based on segment page assignments.
 * Embeds traceability metadata in each output PDF.
 */
export async function splitPdf(
  originalPdfPath: string,
  segments: SplitSegment[]
): Promise<SplitResult[]> {
  const pdfBytes = await readFile(originalPdfPath);
  const sourcePdf = await PDFDocument.load(pdfBytes);
  const libraryDir = path.join(STORAGE_DIR, "library");
  await mkdir(libraryDir, { recursive: true });

  const results: SplitResult[] = [];

  for (const segment of segments) {
    if (segment.pageNumbers.length === 0) continue;

    const newPdf = await PDFDocument.create();

    // Copy pages (convert 1-indexed to 0-indexed)
    const pageIndices = segment.pageNumbers.map((n) => n - 1);
    const copiedPages = await newPdf.copyPages(sourcePdf, pageIndices);
    for (const page of copiedPages) {
      newPdf.addPage(page);
    }

    // Embed traceability metadata
    newPdf.setTitle(segment.label);
    newPdf.setSubject(
      `Split from: ${segment.sourceFileName} | Pages: ${segment.pageNumbers.join(", ")}`
    );
    newPdf.setKeywords([
      `source:${segment.sourceFileName}`,
      `pages:${segment.pageNumbers.join(",")}`,
    ]);
    newPdf.setProducer("PDF Parser");

    const outputBytes = await newPdf.save();
    const safeLabel = segment.label
      .replace(/[^a-zA-Z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .toLowerCase();
    const fileName = `${safeLabel}-${Date.now()}.pdf`;
    const filePath = path.join(libraryDir, fileName);
    await writeFile(filePath, outputBytes);

    results.push({
      label: segment.label,
      fileName,
      filePath,
      pageCount: segment.pageNumbers.length,
      fileSize: outputBytes.length,
      sourcePages: segment.pageNumbers,
      sourceFileName: segment.sourceFileName,
    });
  }

  return results;
}
