"use client";

import { Menu, Phone, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import SentinelLogo from "./SentinelLogo";

const PAGES = [
  { href: "/", label: "Today" },
  { href: "/map", label: "Map" },
  { href: "/history", label: "Past floods" },
  { href: "/glaciers", label: "Lakes" },
  { href: "/model", label: "Accuracy" },
  { href: "/about", label: "About" },
];

export default function SiteHeader() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const current = (href: string) => (href === "/" ? path === "/" || path.startsWith("/valley") : path.startsWith(href));
  const links = PAGES.map(({ href, label }) => (
    <li key={href}>
      <Link
        href={href}
        onClick={() => setOpen(false)}
        aria-current={current(href) ? "page" : undefined}
        className={`flex min-h-11 items-center rounded-lg px-3 font-semibold ${current(href) ? "bg-milk text-brand-deep" : "text-soft hover:text-brand-deep"}`}
      >
        {label}
      </Link>
    </li>
  ));
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-white">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-2 focus:z-50 focus:bg-white focus:p-2">Skip to content</a>
      <div className="wrap flex items-center gap-4 py-2">
        <Link href="/" onClick={() => setOpen(false)} className="mr-auto flex"><SentinelLogo size="md" lightText={false} /></Link>
        <nav aria-label="Main" className="hidden lg:block"><ul className="flex gap-0.5">{links}</ul></nav>
        <Link href="/subscribe" className="btn hidden sm:inline-flex">Get alerts</Link>
        <a href="tel:1122" className="btn-quiet !border-danger/40 !text-danger-ink" aria-label="Call Rescue 1122">
          <Phone className="size-4" aria-hidden="true" />1122
        </a>
        <button type="button" className="btn-quiet !px-3 lg:hidden" aria-expanded={open} aria-controls="menu" aria-label={open ? "Close menu" : "Open menu"} onClick={() => setOpen(!open)}>
          {open ? <X className="size-5" /> : <Menu className="size-5" />}
        </button>
      </div>
      {open && (
        <nav id="menu" aria-label="Main" className="wrap border-t border-line py-3 lg:hidden">
          <ul className="grid gap-1">
            {links}
            <li className="sm:hidden"><Link href="/subscribe" onClick={() => setOpen(false)} className="btn mt-2 w-full">Get alerts</Link></li>
          </ul>
        </nav>
      )}
    </header>
  );
}
