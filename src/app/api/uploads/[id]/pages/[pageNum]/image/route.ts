import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { readFile } from "fs/promises";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string; pageNum: string }> }
) {
  const { id, pageNum } = await params;
  const pageNumber = parseInt(pageNum, 10);

  const page = await prisma.page.findUnique({
    where: { uploadId_pageNumber: { uploadId: id, pageNumber } },
  });

  if (!page?.imagePath) {
    return NextResponse.json({ error: "Page image not found" }, { status: 404 });
  }

  try {
    const buffer = await readFile(page.imagePath);
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=3600",
      },
    });
  } catch {
    return NextResponse.json({ error: "Image file not found" }, { status: 404 });
  }
}
