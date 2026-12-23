import "server-only";
import { adminDb, adminMessaging } from "./firebaseAdmin";
import { isValley, type Level, type Valley } from "./valleys";

export type AlertLevel = Exclude<Level, "Low">;
export type AlertLog = { id: string; valley: Valley | "ALL"; riskLevel: AlertLevel; message: string; sentBy: string; sentAt: string; successCount: number; failureCount: number };
export type Alert = Pick<AlertLog, "valley" | "riskLevel" | "message" | "sentBy">;

const BATCH = 500; // the most FCM accepts in one request
const GONE = new Set(["messaging/registration-token-not-registered", "messaging/invalid-registration-token", "messaging/mismatched-credential"]);

const active = () => adminDb.collection("subscriptions").where("active", "==", true);
export const countSubscribers = async () => (await active().count().get()).data().count;

export async function recentAlerts(limit = 20): Promise<AlertLog[]> {
  const found = await adminDb.collection("alertLogs").orderBy("sentAt", "desc").limit(limit).get();
  return found.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AlertLog, "id">) }));
}

/** Push to everyone who chose this valley, forget devices that are gone, and keep a record. */
export async function sendAlert({ valley, riskLevel, message, sentBy }: Alert) {
  const query = valley === "ALL" ? active() : active().where("valleys", "array-contains", valley);
  const devices = (await query.get()).docs.filter((d) => typeof d.data().fcmToken === "string");
  const link = isValley(valley) ? `/valley/${valley.toLowerCase()}` : "/";
  const title = `${riskLevel}: flood risk in ${valley === "ALL" ? "Chitral" : valley}`;
  let successCount = 0;
  const gone: string[] = [];
  for (let i = 0; i < devices.length; i += BATCH) {
    const part = devices.slice(i, i + BATCH);
    const { responses } = await adminMessaging.sendEachForMulticast({
      tokens: part.map((d) => d.data().fcmToken as string),
      // Data only, so the site's own service worker always draws the notification and opens the right page.
      data: { title, body: message, link, tag: `${valley}-${riskLevel}` },
      webpush: { headers: { Urgency: "high", TTL: "43200" } },
    });
    responses.forEach((r, k) => {
      if (r.success) successCount++;
      else if (r.error && GONE.has(r.error.code)) gone.push(part[k].id);
    });
  }
  for (let i = 0; i < gone.length; i += BATCH) {
    const batch = adminDb.batch();
    gone.slice(i, i + BATCH).forEach((id) => batch.delete(adminDb.collection("subscriptions").doc(id)));
    await batch.commit();
  }
  const result = { successCount, failureCount: devices.length - successCount, removedInvalidTokens: gone.length };
  await adminDb.collection("alertLogs").add({ valley, riskLevel, message, sentBy, sentAt: new Date().toISOString(), ...result });
  return result;
}
