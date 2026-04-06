import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { PDFDocument } from "pdf-lib";
import { mkdir, writeFile } from "fs/promises";
import path from "path";

const STORAGE_DIR = process.env.STORAGE_DIR || "./storage";

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;

    if (!file || file.type !== "application/pdf") {
      return NextResponse.json(
        { error: "Please upload a PDF file" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());

    // Count pages
    const pdfDoc = await PDFDocument.load(buffer);
    const totalPages = pdfDoc.getPageCount();

    // Create upload record
    const upload = await prisma.upload.create({
      data: {
        originalName: file.name,
        filePath: "", // will update after saving
        fileSize: buffer.length,
        totalPages,
        status: "UPLOADING",
      },
    });

    // Save file to disk
    const uploadDir = path.join(STORAGE_DIR, "uploads", upload.id);
    await mkdir(uploadDir, { recursive: true });
    const filePath = path.join(uploadDir, "original.pdf");
    await writeFile(filePath, buffer);

    // Update with file path and mark as ready
    await prisma.upload.update({
      where: { id: upload.id },
      data: { filePath, status: "PREPROCESSING" },
    });

    // Create page records
    const pageData = Array.from({ length: totalPages }, (_, i) => ({
      uploadId: upload.id,
      pageNumber: i + 1,
    }));
    await prisma.page.createMany({ data: pageData });

    return NextResponse.json({ id: upload.id, totalPages });
  } catch (error) {
    console.error("Upload error:", error);
    return NextResponse.json(
      { error: "Failed to process upload" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const uploads = await prisma.upload.findMany({
    orderBy: { createdAt: "desc" },
    select: {
      id: true,
      originalName: true,
      fileSize: true,
      totalPages: true,
      status: true,
      errorMessage: true,
      createdAt: true,
      updatedAt: true,
    },
  });
  return NextResponse.json(uploads);
}
