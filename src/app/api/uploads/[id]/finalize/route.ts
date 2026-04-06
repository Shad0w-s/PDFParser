import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { splitPdf } from "@/lib/pdf/splitter";

export async function POST(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const upload = await prisma.upload.findUnique({
    where: { id },
    include: {
      segments: {
        include: { pages: { orderBy: { pageNumber: "asc" } } },
      },
    },
  });

  if (!upload) {
    return NextResponse.json({ error: "Upload not found" }, { status: 404 });
  }

  if (upload.status !== "REVIEW") {
    return NextResponse.json(
      { error: "Upload must be in REVIEW status to finalize" },
      { status: 400 }
    );
  }

  try {
    const segmentsToSplit = upload.segments.map((seg) => ({
      label: seg.label,
      pageNumbers: seg.pages.map((p) => p.pageNumber),
      sourceFileName: upload.originalName,
    }));

    const results = await splitPdf(upload.filePath, segmentsToSplit);

    // Create library items
    for (const result of results) {
      await prisma.libraryItem.create({
        data: {
          uploadId: id,
          segmentLabel: result.label,
          fileName: result.fileName,
          filePath: result.filePath,
          pageCount: result.pageCount,
          fileSize: result.fileSize,
          sourcePages: result.sourcePages,
          sourceFileName: result.sourceFileName,
        },
      });
    }

    await prisma.upload.update({
      where: { id },
      data: { status: "FINALIZED" },
    });

    return NextResponse.json({ success: true, count: results.length });
  } catch (error) {
    console.error("Finalize error:", error);
    return NextResponse.json(
      { error: "Failed to finalize" },
      { status: 500 }
    );
  }
}
