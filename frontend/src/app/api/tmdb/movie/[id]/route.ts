import { NextRequest, NextResponse } from "next/server";
import { getMovie } from "@/lib/tmdb";

function parseId(raw: string): number | null {
  const n = Number(raw);
  if (!Number.isInteger(n) || n <= 0) return null;
  return n;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: raw } = await params;
  const id = parseId(raw);
  if (id === null) return NextResponse.json({ error: "Invalid movie id" }, { status: 400 });
  try {
    const movie = await getMovie(id);
    return NextResponse.json(movie, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load movie" }, { status: 500 });
  }
}
