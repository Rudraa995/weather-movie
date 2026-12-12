import { NextRequest, NextResponse } from "next/server";
import { getSql } from "@/lib/db";
import { getUserIdFromRequest } from "@/lib/auth";

export async function GET(request: NextRequest) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const sql = getSql();
    const rows = await sql`
      SELECT id, query, created_at
      FROM search_history
      WHERE user_id = ${userId}
      ORDER BY created_at DESC
      LIMIT 20
    `;
    return NextResponse.json({ history: rows }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to load history" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid body" }, { status: 400 }); }
  const query = String(body?.query || "").trim();
  if (!query || query.length > 100) return NextResponse.json({ error: "Invalid query" }, { status: 400 });

  try {
    const sql = getSql();
    await sql`INSERT INTO search_history (user_id, query) VALUES (${userId}, ${query})`;
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to save history" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  try {
    const sql = getSql();
    await sql`DELETE FROM search_history WHERE user_id = ${userId}`;
    return NextResponse.json({ ok: true }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "Failed to clear history" }, { status: 500 });
  }
}
