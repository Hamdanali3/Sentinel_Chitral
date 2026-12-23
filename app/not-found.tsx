import Link from "next/link";
import { VALLEYS } from "@/lib/valleys";

export default function NotFound() {
  return (
    <div className="wrap pt-10"><div className="max-w-2xl">
      <h1>This page does not exist</h1>
      <p className="mt-4 text-lg">The address may be mistyped, or the page has moved. <Link href="/" className="link">Go to today&apos;s risk</Link> or open a valley:</p>
      <ul className="mt-5 grid grid-cols-2 gap-x-6 sm:grid-cols-4">{VALLEYS.map((v) => <li key={v}><Link href={`/valley/${v.toLowerCase()}`} className="link inline-block py-2">{v}</Link></li>)}</ul>
    </div></div>
  );
}
