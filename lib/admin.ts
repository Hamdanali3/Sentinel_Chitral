import "server-only";
import { cookies } from "next/headers";
import { adminAuth, adminDb } from "./firebaseAdmin";

export const SESSION_COOKIE = "sentinel_session";

export const isOperator = async (uid: string) => (await adminDb.collection("admins").doc(uid).get()).exists;

/** The signed-in operator, or null. */
export async function getOperator(): Promise<{ email: string } | null> {
  const session = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!session) return null;
  try {
    const user = await adminAuth.verifySessionCookie(session, true);
    return (await isOperator(user.uid)) ? { email: user.email ?? user.uid } : null;
  } catch (error) {
    console.error("[operator]", error);
    return null;
  }
}
