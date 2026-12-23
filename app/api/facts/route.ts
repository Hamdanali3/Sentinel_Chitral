import { NextRequest, NextResponse } from "next/server";
import { FactError, getFacts, TOPICS, type Topic } from "@/lib/facts";
import { VALLEYS } from "@/lib/valleys";

/** GET /api/facts?topic=outlook|valley|floods|replay|lakes|accuracy|safety&valley=&date=&year= */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const topic = q.get("topic") as Topic;
  if (!TOPICS.includes(topic)) return NextResponse.json({ error: `topic must be one of: ${TOPICS.join(", ")}` }, { status: 400 });
  const name = q.get("valley")?.trim();
  const valley = VALLEYS.find((v) => v.toLowerCase() === name?.toLowerCase());
  if (name && !valley) return NextResponse.json({ error: `"${name}" is not covered. The valleys are: ${VALLEYS.join(", ")}.` }, { status: 400 });
  try {
    return NextResponse.json(await getFacts(topic, { valley, date: q.get("date") || undefined, year: q.get("year") || undefined }));
  } catch (error) {
    if (error instanceof FactError) return NextResponse.json({ error: error.message }, { status: topic === "outlook" ? 503 : 400 });
    console.error("[facts]", error);
    return NextResponse.json({ error: "The facts could not be read." }, { status: 500 });
  }
}
