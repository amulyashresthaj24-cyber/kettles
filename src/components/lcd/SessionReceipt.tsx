import type { ReactNode } from "react";
import { Cat } from "./parts";

/** A logged session in Analog, printed once from the slot the cat sits on. */
export function SessionReceipt({
  headline,
  task,
  project,
  rows,
  total,
  remark,
  children,
}: {
  headline: string;
  task: string;
  project: string;
  rows: [label: string, value: string][];
  total: string;
  remark?: string;
  /** Where to go next. */
  children: ReactNode;
}) {
  return (
    <section className="lcd-receipt" aria-labelledby="receipt-title" role="status" aria-live="polite">
      <div className="lcd-receipt-top">
        <h1 id="receipt-title">{headline}</h1>
        <Cat state="happy" scale={0.25} beat={140} />
      </div>
      <div className="lcd-receipt-slot">
        <div className="lcd-slip">
          <div>
            <p className="text-[17px] font-bold leading-snug">{task}</p>
            <p className="text-[14px] text-text-muted">{project}</p>
          </div>
          <dl>
            {rows.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd className="tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="lcd-slip-total">
            <span>On this task</span>
            {total}
          </p>
          {remark && <p className="text-[14px] text-text-secondary">{remark}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </section>
  );
}
