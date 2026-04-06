import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const upload = await prisma.upload.findUnique({
    where: { id },
    include: {
      pages: { orderBy: { pageNumber: "asc" } },
      segments: {
        orderBy: { sortOrder: "asc" },
        include: { pages: { orderBy: { pageNumber: "asc" } } },
      },
    },
  });

  if (!upload) {
    return NextResponse.json({ error: "Upload not found" }, { status: 404 });
  }

  return NextResponse.json(upload);
}
