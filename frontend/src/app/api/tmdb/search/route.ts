import { NextRequest, NextResponse } from "next/server";
import { searchMovies } from "@/lib/tmdb";

export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") || "").trim();
  if (!q) return NextResponse.json({ error: "Search query is required" }, { status: 400 });
  if (q.length > 100) return NextResponse.json({ error: "Query too long" }, { status: 400 });
  try {
    const movies = await searchMovies(q);
    return NextResponse.json({ count: movies.length, movies }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load movies" }, { status: 500 });
  }
}
