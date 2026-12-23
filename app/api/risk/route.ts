import { NextResponse } from "next/server";
import { getOutlook } from "@/lib/live";

/** GET /api/risk: today's level and the outlook for every valley, straight from the model. */
export async function GET() {
  const outlook = await getOutlook();
  if (!outlook) return NextResponse.json({ error: "No weather forecast covers today, so no risk level can be given." }, { status: 503 });
  return NextResponse.json(outlook);
}
