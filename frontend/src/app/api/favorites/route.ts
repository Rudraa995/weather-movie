import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getUserIdFromRequest } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const sql = getSql();
    const rows = await sql`
      SELECT id, tmdb_id, title, poster_path, release_date, vote_average, genre_ids, created_at
      FROM favorites
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
    `;
    return NextResponse.json({ favorites: rows }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load favorites" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid body" }, { status: 400 }); }

  const tmdb_id = Number(body?.tmdb_id);
  const title = String(body?.title || "").trim();
  if (!Number.isInteger(tmdb_id) || tmdb_id <= 0 || !title) {
    return NextResponse.json({ error: "Invalid input" }, { status: 400 });
  }

  try {
    const sql = getSql();
    await sql`
      INSERT INTO favorites (user_id, tmdb_id, title, poster_path, release_date, vote_average, genre_ids)
      VALUES (${userId}, ${tmdb_id}, ${title}, ${body.poster_path || null}, ${body.release_date || null}, ${body.vote_average ?? null}, ${body.genre_ids || null})
      ON CONFLICT (user_id, tmdb_id) DO NOTHING
    `;
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to add favorite" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const tmdbId = Number(request.nextUrl.searchParams.get("tmdb_id"));
  if (!Number.isInteger(tmdbId) || tmdbId <= 0) {
    return NextResponse.json({ error: "Invalid tmdb_id" }, { status: 400 });
  }

  try {
    const sql = getSql();
    await sql`DELETE FROM favorites WHERE user_id = ${userId} AND tmdb_id = ${tmdbId}`;
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to remove favorite" }, { status: 500 });
  }
}
