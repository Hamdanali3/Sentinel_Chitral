import { cookies } from "next/headers";
import { isOperator, SESSION_COOKIE } from "@/lib/admin";
import { adminAuth } from "@/lib/firebaseAdmin";

const EIGHT_HOURS = 8 * 60 * 60;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  if (typeof body?.idToken !== "string" || !body.idToken) return Response.json({ error: "Sign in again." }, { status: 400 });
  try {
    const user = await adminAuth.verifyIdToken(body.idToken);
    if (!(await isOperator(user.uid))) return Response.json({ error: "This account is not an operator of this site." }, { status: 403 });
    const session = await adminAuth.createSessionCookie(body.idToken, { expiresIn: EIGHT_HOURS * 1000 });
    (await cookies()).set(SESSION_COOKIE, session, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: EIGHT_HOURS, path: "/" });
    return Response.json({ ok: true });
  } catch (error) {
    console.error("[session]", error);
    return Response.json({ error: "Sign-in failed on the server. Try again in a minute." }, { status: 503 });
  }
}

export async function DELETE() {
  (await cookies()).delete(SESSION_COOKIE);
  return Response.json({ ok: true });
}
