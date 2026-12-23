"use client";

import { useRouter } from "next/navigation";

export default function SignOut() {
  const router = useRouter();
  return <button type="button" className="btn-quiet" onClick={async () => { await fetch("/api/auth/session", { method: "DELETE" }); router.push("/admin/login"); router.refresh(); }}>Sign out</button>;
}
