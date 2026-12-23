"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { firebaseReady, getFirebase } from "@/lib/firebase";

// Firebase says which of the two was wrong unless the project hides it; people are told the same either way.
const WRONG = "The email or password is wrong.";
const REASONS: Record<string, string> = {
  "auth/invalid-credential": WRONG,
  "auth/wrong-password": WRONG,
  "auth/user-not-found": WRONG,
  "auth/invalid-email": "The email address is not complete.",
  "auth/user-disabled": "This account is switched off.",
  "auth/too-many-requests": "Too many tries. Wait a few minutes, then try again.",
  "auth/network-request-failed": "The sign-in service could not be reached. Check your connection.",
};

export default function SignInPage() {
  const router = useRouter();
  const [error, setError] = useState(firebaseReady ? "" : "Operator sign-in is not set up yet. Add the Firebase keys listed in .env.example.");
  const [busy, setBusy] = useState(false);

  async function signIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      const { getAuth, inMemoryPersistence, setPersistence, signInWithEmailAndPassword } = await import("firebase/auth");
      const auth = getAuth(getFirebase());
      await setPersistence(auth, inMemoryPersistence); // the server's session cookie is what keeps an operator signed in
      const { user } = await signInWithEmailAndPassword(auth, String(form.get("email")), String(form.get("password")));
      const response = await fetch("/api/auth/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ idToken: await user.getIdToken() }) });
      if (!response.ok) throw new Error((await response.json()).error);
      router.push("/admin/dashboard");
      router.refresh();
    } catch (e) {
      const code = (e as { code?: string }).code;
      setError(code ? REASONS[code] ?? "Sign-in failed. Try again." : (e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="wrap pt-10">
      <form onSubmit={signIn} className="mx-auto max-w-sm space-y-5">
        <h1 className="!text-3xl">Operator sign-in</h1>
        <p role="alert" className="text-danger-ink empty:hidden">{error}</p>
        <div><label htmlFor="email" className="label">Email</label><input id="email" name="email" type="email" autoComplete="username" required className="field" /></div>
        <div><label htmlFor="password" className="label">Password</label><input id="password" name="password" type="password" autoComplete="current-password" required className="field" /></div>
        <button className="btn w-full" disabled={busy || !firebaseReady}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>
    </div>
  );
}
