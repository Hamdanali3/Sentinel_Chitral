import { NextRequest, NextResponse } from "next/server";
import { getModel, getWeather } from "@/lib/data";
import { evaluate } from "@/lib/evaluate";

const MAX_BYTES = 2_000_000;

/** POST a CSV of daily weather and get the model's level for each day, plus a score when the file marks its floods. */
export async function POST(request: NextRequest) {
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return NextResponse.json({ error: "The file is larger than 2 MB." }, { status: 413 });
  const text = await request.text();
  if (text.length > MAX_BYTES) return NextResponse.json({ error: "The file is larger than 2 MB." }, { status: 413 });
  const model = await getModel();
  try {
    return NextResponse.json(await evaluate(text, model, getWeather));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "The file could not be read." }, { status: 400 });
  }
}
