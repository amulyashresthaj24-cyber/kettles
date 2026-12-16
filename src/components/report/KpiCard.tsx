"use client";

import { Stat } from "@/components/ui/panel";

interface KpiCardProps {
  icon?: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}

export function KpiCard({ icon, label, value, sub, highlight }: KpiCardProps) {
  return (
    <Stat
      layout="label-first"
      icon={icon}
      label={label}
      value={value}
      hint={sub}
      tone={highlight ? "positive" : "default"}
    />
  );
}
