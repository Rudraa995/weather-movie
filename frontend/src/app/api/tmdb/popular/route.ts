import { NextResponse } from "next/server";
import { getPopular } from "@/lib/tmdb";

export async function GET() {
  try {
    const movies = await getPopular();
    return NextResponse.json({ count: movies.length, movies }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load movies" }, { status: 500 });
  }
}
