import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; segmentId: string }> }
) {
  const { id, segmentId } = await params;
  const body = await request.json();

  const segment = await prisma.segment.findFirst({
    where: { id: segmentId, uploadId: id },
  });

  if (!segment) {
    return NextResponse.json({ error: "Segment not found" }, { status: 404 });
  }

  const updated = await prisma.segment.update({
    where: { id: segmentId },
    data: {
      ...(body.label !== undefined && { label: body.label }),
      ...(body.sortOrder !== undefined && { sortOrder: body.sortOrder }),
    },
  });

  return NextResponse.json(updated);
}
