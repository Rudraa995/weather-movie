import { NextRequest, NextResponse } from "next/server";
import { getVideos } from "@/lib/tmdb";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid movie id" }, { status: 400 });
  try {
    const video = await getVideos(id);
    return NextResponse.json({ video }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load videos" }, { status: 500 });
  }
}
