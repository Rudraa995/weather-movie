import { NextRequest, NextResponse } from "next/server";
import { getUserIdFromRequest } from "@/lib/auth";
import { rateLimit } from "@/lib/rateLimit";
import { groqChat } from "@/lib/groq";
import { getSql } from "@/lib/db";

export async function POST(request: NextRequest) {
  const userId = getUserIdFromRequest(request);
  if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const rl = rateLimit(`${userId}:${ip}`);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Rate limited" }, { status: 429, headers: { "Retry-After": String(rl.retryAfter) } });
  }

  let body: any;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }

  const messages = body?.messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > 10) {
    return NextResponse.json({ error: "Invalid messages" }, { status: 400 });
  }

  const cleaned: { role: "user" | "assistant"; content: string }[] = [];
  for (const m of messages) {
    if (!m || (m.role !== "user" && m.role !== "assistant")) return NextResponse.json({ error: "Invalid role" }, { status: 400 });
    const content = String(m.content || "").trim().slice(0, 500);
    if (!content) return NextResponse.json({ error: "Empty message" }, { status: 400 });
    cleaned.push({ role: m.role, content });
  }

  // Optional favorites context
  let favContext = "";
  try {
    const sql = getSql();
    const rows = await sql`SELECT title FROM favorites WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 10`;
    if (rows.length) favContext = `User's favorite movies: ${rows.map((r: any) => r.title).join(", ")}.`;
  } catch {
    favContext = "";
  }

  const systemPrompt = `You are a helpful movie and TV assistant. Only discuss movies, TV shows, cinema, actors, directors, genres, and related topics. Politely refuse unrelated requests. Do not claim knowledge you don't have; say when unsure. ${favContext}`;

  const chatMessages = [
    { role: "system" as const, content: systemPrompt },
    ...cleaned.map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
  ];

  try {
    const reply = await groqChat(chatMessages, { maxTokens: 512, temperature: 0.7 });
    return NextResponse.json({ reply }, { status: 200 });
  } catch {
    return NextResponse.json({ error: "AI service unavailable" }, { status: 500 });
  }
}
