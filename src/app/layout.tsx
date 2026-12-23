import type { Metadata } from "next";
import localFont from "next/font/local";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import "./analog.css";
import { AppShell } from "@/components/AppShell";
import { AuthProvider } from "@/lib/auth";
import { getSiteOrigin } from "@/lib/site-url";
import { FIRST_PAINT_SCRIPT } from "@/lib/first-paint";
import {
  SITE_DESCRIPTION,
  SITE_NAME,
  buildOpenGraph,
  buildTwitter,
} from "@/lib/site-metadata";

/* Variable Urbanist, checked in so production builds do not download it from
   Google. The file is the latin cut and holds weights 400–900. Same subset the
   Google loader used. License: src/app/fonts/OFL.txt. */
const urbanist = localFont({
  src: "./fonts/urbanist-latin.woff2",
  weight: "400 900",
  variable: "--font-urbanist",
  display: "swap",
});

/* Analog headings and digits. Not preloaded: a browser only fetches it once
   something on screen uses it, so the normal themes never do. The marketing
   layout preloads its own, and the desktop pet loads the same file. License:
   public/pet/fonts/OFL-geist-pixel.txt. */
const geistPixel = localFont({
  src: "../../public/pet/fonts/geist-pixel-square.woff2",
  weight: "500",
  variable: "--font-geist-pixel",
  display: "swap",
  preload: false,
});

/* tailwind.config maps font-mono to --font-geist-mono, which nothing ever
   defined — every font-mono surface fell back to the browser default.
   Geist Mono is the documented mono face (Docs/design.md) but is not in
   next/font/google's manifest on Next 14, so it comes from the official
   self-hosted `geist` package, which exposes --font-geist-mono. */
export const metadata: Metadata = {
  metadataBase: new URL(getSiteOrigin()),
  title: SITE_NAME,
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: "/images/kettlesicon.svg",
  },
  openGraph: buildOpenGraph(SITE_NAME, SITE_DESCRIPTION),
  twitter: buildTwitter(SITE_NAME, SITE_DESCRIPTION),
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The script sets data-theme and data-analog before React sees the element.
    <html lang="en" className={`${urbanist.variable} ${GeistMono.variable} ${geistPixel.variable}`} suppressHydrationWarning>
      <body className="bg-base font-sans text-text-primary antialiased">
        <script dangerouslySetInnerHTML={{ __html: FIRST_PAINT_SCRIPT }} />
        <AuthProvider>
          <AppShell>{children}</AppShell>
        </AuthProvider>
      </body>
    </html>
  );
}
