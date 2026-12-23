import "server-only";
import { recentAlerts, type AlertLog } from "./alerts";

const SHOWN_FOR_HOURS = 24;

/** The latest alert sent in the past day, or null. The site works without Firebase. */
export async function getNotice(): Promise<AlertLog | null> {
  if (!process.env.FIREBASE_PROJECT_ID || !process.env.FIREBASE_PRIVATE_KEY) return null;
  try {
    const [latest] = await recentAlerts(1);
    return latest && Date.parse(latest.sentAt) > Date.now() - SHOWN_FOR_HOURS * 3_600_000 ? latest : null;
  } catch (error) {
    console.error("[notice]", error);
    return null;
  }
}
