import { NextRequest, NextResponse } from "next/server";
import { ask, type Turn } from "@/lib/assistant";

export const maxDuration = 60;

const isTurn = (t: unknown): t is Turn => {
  const turn = t as Turn;
  return (turn?.role === "user" || turn?.role === "assistant") && typeof turn.text === "string";
};

/** POST { message, history?, conversation? } and get { text, conversation?, by }. */
export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1000) return NextResponse.json({ error: "Write a question of up to 1000 characters." }, { status: 400 });
  const history = Array.isArray(body.history) ? body.history.filter(isTurn).slice(-6).map((t: Turn) => ({ role: t.role, text: t.text.slice(0, 2000) })) : [];
  const conversation = typeof body.conversation === "string" ? body.conversation.slice(0, 100) : undefined;
  return NextResponse.json(await ask(message, history, conversation));
}
