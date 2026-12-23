// Marketing route group — public pages outside the app shell (sidebar, auth
// guard). AppShell.tsx detects the marketing paths; keep the two in sync.

import localFont from "next/font/local";

/* Geist Pixel Square, checked in rather than imported from `geist/font/pixel`:
   that module declares five faces and would preload all of them.
   License: public/pet/fonts/OFL-geist-pixel.txt. */
const geistPixel = localFont({
  src: "../../../public/pet/fonts/geist-pixel-square.woff2",
  weight: "500",
  variable: "--font-geist-pixel",
  display: "swap",
});

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return <div className={geistPixel.variable}>{children}</div>;
}
