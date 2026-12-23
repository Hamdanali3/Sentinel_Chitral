import { adminDb } from "@/lib/firebaseAdmin";
import { isValley } from "@/lib/valleys";

const TOKEN = /^[\w:-]{20,1000}$/;
const bad = (error: string, status = 400) => Response.json({ error }, { status });

async function save(request: Request, change: (body: Record<string, unknown>) => Record<string, unknown> | string) {
  const body = await request.json().catch(() => null);
  if (typeof body?.token !== "string" || !TOKEN.test(body.token)) return bad("The browser did not give a valid device key. Reload the page and try again.");
  const fields = change(body);
  if (typeof fields === "string") return bad(fields);
  try {
    await adminDb.collection("subscriptions").doc(body.token).set({ ...fields, updatedAt: new Date().toISOString() }, { merge: true });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[subscribe]", error);
    return bad("The choice could not be saved. Try again in a minute.", 503);
  }
}

/** Turn alerts on for a device. Body: { token, valleys }. */
export const POST = (request: Request) =>
  save(request, ({ token, valleys }) =>
    Array.isArray(valleys) && valleys.length > 0 && valleys.every(isValley) ? { fcmToken: token, valleys: [...new Set(valleys)], active: true } : "Choose at least one valley.");

/** Turn alerts off for a device. Body: { token }. */
export const DELETE = (request: Request) => save(request, () => ({ active: false }));
