import { NextResponse } from "next/server";
import { getOutlook } from "@/lib/live";
import { VALLEYS } from "@/lib/valleys";

/** GET /api/valleys/{id}: one valley's outlook. */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const valley = VALLEYS.find((v) => v.toLowerCase() === id.toLowerCase());
  if (!valley) return NextResponse.json({ error: `Unknown valley. Choose one of: ${VALLEYS.join(", ")}.` }, { status: 404 });
  const outlook = await getOutlook();
  if (!outlook) return NextResponse.json({ error: "No weather forecast covers today, so no risk level can be given." }, { status: 503 });
  const { valleys, ...about } = outlook;
  return NextResponse.json({ ...about, ...valleys.find((v) => v.id === valley)! });
}
