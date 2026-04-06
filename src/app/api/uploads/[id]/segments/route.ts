import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const segments = await prisma.segment.findMany({
    where: { uploadId: id },
    orderBy: { sortOrder: "asc" },
    include: { pages: { orderBy: { pageNumber: "asc" } } },
  });

  return NextResponse.json(segments);
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const { assignments } = await request.json();

  // assignments: Array<{ pageId: string, segmentId: string | null }>
  for (const { pageId, segmentId } of assignments) {
    await prisma.page.update({
      where: { id: pageId, uploadId: id },
      data: { segmentId: segmentId || null },
    });
  }

  return NextResponse.json({ success: true });
}
