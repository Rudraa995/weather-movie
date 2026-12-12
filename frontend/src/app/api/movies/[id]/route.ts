import { NextRequest, NextResponse } from "next/server";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMAGE = "https://image.tmdb.org/t/p/w500";

const GENRE_MAP: Record<number, string> = {
  28: "Action", 12: "Adventure", 16: "Animation", 35: "Comedy", 80: "Crime",
  99: "Documentary", 18: "Drama", 10751: "Family", 14: "Fantasy", 36: "History",
  27: "Horror", 10402: "Music", 9648: "Mystery", 10749: "Romance", 878: "Science Fiction",
  10770: "TV Movie", 53: "Thriller", 10752: "War", 37: "Western",
};

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const token = process.env.TMDB_ACCESS_TOKEN || "";
  if (!token) {
    return NextResponse.json({ error: "TMDB token not configured" }, { status: 500 });
  }

  const { id } = await params;

  try {
    const res = await fetch(`${TMDB_BASE}/movie/${id}?language=en-US`, {
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json;charset=utf-8",
      },
      cache: "no-store",
    });

    if (!res.ok) {
      return NextResponse.json({ error: "Failed to load movie details" }, { status: 502 });
    }

    const m = await res.json();
    const details = {
      id: m.id,
      title: m.title,
      year: m.release_date ? parseInt(m.release_date.slice(0, 4), 10) : null,
      release_date: m.release_date || null,
      genres: (m.genres || []).map((g: any) => g.name),
      rating: m.vote_average,
      overview: m.overview || "",
      poster: m.poster_path ? `${TMDB_IMAGE}${m.poster_path}` : null,
      backdrop: m.backdrop_path ? `https://image.tmdb.org/t/p/w780${m.backdrop_path}` : null,
      runtime: m.runtime || null,
      tagline: m.tagline || "",
      status: m.status || "",
    };

    return NextResponse.json(details, { status: 200 });
  } catch (err) {
    return NextResponse.json({ error: "Failed to load movie details" }, { status: 500 });
  }
}

function methodNotAllowed() {
  return NextResponse.json({ error: "Method not allowed" }, { status: 405 });
}

export async function POST() { return methodNotAllowed(); }
export async function PUT() { return methodNotAllowed(); }
export async function PATCH() { return methodNotAllowed(); }
export async function DELETE() { return methodNotAllowed(); }
