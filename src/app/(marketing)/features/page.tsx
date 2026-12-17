import type { Metadata } from "next";
import { FeaturesPage } from "@/components/marketing/FeaturesPage";
import { buildOpenGraph, buildTwitter } from "@/lib/site-metadata";

const title = "Features — Kettles";
const description =
  "Task-linked timer, clients and projects, kanban, Pomodoro, calendar, reports, invoice drafts, and the Windows desktop app. Free during beta.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/features" },
  openGraph: buildOpenGraph(title, description, "/features"),
  twitter: buildTwitter(title, description),
};

export default function FeaturesRoute() {
  return <FeaturesPage />;
}
