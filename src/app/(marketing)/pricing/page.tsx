import type { Metadata } from "next";
import { PricingPage } from "@/components/marketing/PricingPage";
import { buildOpenGraph, buildTwitter } from "@/lib/site-metadata";

const title = "Pricing — Kettles";
const description =
  "Kettles is free during beta. One plan includes the timer, clients, reports, invoice drafts, and the Windows desktop app. No card required.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/pricing" },
  openGraph: buildOpenGraph(title, description, "/pricing"),
  twitter: buildTwitter(title, description),
};

export default function PricingRoute() {
  return <PricingPage />;
}
