"use client";

import { useEffect } from "react";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="wrap pt-10"><div className="max-w-2xl">
      <h1>This page could not be loaded</h1>
      <p className="mt-4 text-lg">Try again in a moment. If water is rising near you, move up the slope and call Rescue <a href="tel:1122" className="link font-semibold">1122</a>.</p>
      <button type="button" className="btn mt-6" onClick={retry}>Try again</button>
    </div></div>
  );
}
