import { timingSafeEqual } from "node:crypto";
import { revalidatePath } from "next/cache";
import { sendAlert } from "@/lib/alerts";
import { adminDb } from "@/lib/firebaseAdmin";
import { getOutlook } from "@/lib/live";
import { addDays } from "@/lib/engine";
import { longDate } from "@/lib/text";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function allowed(request: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(request.headers.get("authorization") ?? ""), wanted = Buffer.from(`Bearer ${secret}`);
  return Boolean(secret) && given.length === wanted.length && timingSafeEqual(given, wanted);
}

/** Once a day: tell subscribers when their valley reaches Danger today or tomorrow. Off until CRON_SECRET is set. */
export async function GET(request: Request) {
  if (!allowed(request)) return Response.json({ error: "Not allowed." }, { status: 401 });
  const outlook = await getOutlook();
  if (outlook?.source !== "live") return Response.json({ error: "No live forecast, so no alert was sent." }, { status: 503 });
  const until = addDays(outlook.today, 1);
  const sent: object[] = [];
  for (const valley of outlook.valleys) {
    const day = valley.days.find((d) => d.date >= outlook.today && d.date <= until && d.level === "Danger");
    if (!day) continue;
    try {
      // create() fails if this day was already announced, so nobody is told twice.
      await adminDb.collection("automaticAlerts").doc(`${valley.id}-${day.date}`).create({ createdAt: new Date().toISOString() });
    } catch (error) {
      if ((error as { code?: number }).code === 6) continue;
      throw error;
    }
    const message = `The forecast puts ${valley.id} at Danger on ${longDate(day.date)}. Keep away from the stream and be ready to move up the slope. This is an automatic forecast, not an official warning.`;
    sent.push({ valley: valley.id, date: day.date, ...(await sendAlert({ valley: valley.id, riskLevel: "Danger", message, sentBy: "Automatic check" })) });
  }
  if (sent.length) revalidatePath("/");
  return Response.json({ checked: outlook.today, sent });
}
