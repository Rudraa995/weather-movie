import { NextRequest, NextResponse } from "next/server";
import { getCredits } from "@/lib/tmdb";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: raw } = await params;
  const id = Number(raw);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "Invalid movie id" }, { status: 400 });
  try {
    const credits = await getCredits(id);
    return NextResponse.json(credits, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load credits" }, { status: 500 });
  }
}
