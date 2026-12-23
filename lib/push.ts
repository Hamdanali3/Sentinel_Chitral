"use client";

import type { Valley } from "./valleys";

const SAVED = "sentinel-alerts";
type Saved = { token: string; valleys: Valley[] };

/** A problem the visitor can act on. */
export class PushError extends Error {}

export function savedAlerts(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(SAVED) ?? "null");
  } catch {
    return null;
  }
}

async function deviceToken(): Promise<string> {
  const [{ firebaseReady, getFirebase, VAPID_KEY }, { getMessaging, getToken, isSupported }] = await Promise.all([import("./firebase"), import("firebase/messaging")]);
  if (!firebaseReady || !VAPID_KEY) throw new PushError("Alerts are not switched on for this site yet. Until then, check the Today page and follow PDMA on 1700.");
  if (!(await isSupported())) throw new PushError("This browser cannot receive alerts. On an iPhone, add the site to the Home Screen first and open it from there. On a computer or Android phone, use Chrome, Edge or Firefox.");
  if ((await Notification.requestPermission()) !== "granted") throw new PushError("The browser is blocking notifications from this site. Allow them in the site settings next to the address bar, then try again.");
  return getToken(getMessaging(getFirebase()), { vapidKey: VAPID_KEY });
}

async function save(method: "POST" | "DELETE", body: object) {
  const response = await fetch("/api/subscribe", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new PushError((await response.json().catch(() => null))?.error ?? "The choice could not be saved. Try again in a minute.");
}

export async function turnOn(valleys: Valley[]) {
  const token = await deviceToken();
  await save("POST", { token, valleys });
  localStorage.setItem(SAVED, JSON.stringify({ token, valleys }));
}

export async function turnOff() {
  const saved = savedAlerts();
  if (saved) await save("DELETE", { token: saved.token });
  localStorage.removeItem(SAVED);
}
