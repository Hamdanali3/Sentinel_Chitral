import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import Link from "next/link";
import "./globals.css";
import ChatDock from "@/components/ChatDock";
import SiteHeader from "@/components/SiteHeader";
import { EMERGENCY } from "@/lib/text";

const atkinson = Atkinson_Hyperlegible_Next({ subsets: ["latin", "latin-ext"], variable: "--font-atkinson", display: "swap", adjustFontFallback: false });

export const metadata: Metadata = {
  title: { default: "Sentinel Chitral: flood risk in eight valleys", template: "%s | Sentinel Chitral" },
  description: "Daily flood risk for eight valleys in Chitral, Pakistan, from observed weather and the ECMWF forecast, with a record of past floods and measured glacial lakes.",
  manifest: "/manifest.json",
  icons: { icon: "/icon-192x192.png", apple: "/icon-192x192.png" },
};

export const viewport: Viewport = { themeColor: "#0f4c5c" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={atkinson.variable}>
      <body className="flex min-h-dvh flex-col font-sans">
        <SiteHeader />
        <main id="main" className="flex-1 pb-20">{children}</main>
        <footer className="bg-brand-deep py-10 text-milk">
          <div className="wrap grid gap-8 md:grid-cols-[1fr_auto_auto] md:gap-16">
            <div className="max-w-md">
              <p className="font-bold text-white">Sentinel Chitral</p>
              <p className="mt-2 text-base">An independent project. It is not an official warning service. Follow the instructions of PDMA Khyber Pakhtunkhwa and the Pakistan Meteorological Department.</p>
            </div>
            <div>
              <p className="font-bold text-white">Emergency</p>
              <ul className="mt-2 text-base">
                {EMERGENCY.map((e) => <li key={e.tel}><a href={`tel:${e.tel}`} className="inline-block py-1 hover:text-white hover:underline">{e.name}{e.name.endsWith(e.number) ? "" : ` ${e.number}`}</a></li>)}
              </ul>
            </div>
            <ul className="text-base">
              <li><Link href="/about" className="inline-block py-1 hover:text-white hover:underline">Data sources</Link></li>
              <li><Link href="/model" className="inline-block py-1 hover:text-white hover:underline">How accurate it is</Link></li>
              <li><Link href="/admin/login" className="inline-block py-1 hover:text-white hover:underline">Operator sign-in</Link></li>
            </ul>
          </div>
        </footer>
        <ChatDock />
      </body>
    </html>
  );
}
