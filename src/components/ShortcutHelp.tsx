"use client";

import { Modal } from "@/components/ui/modal";
import { Kbd } from "./Kbd";
import {
  SCOPE_HINTS,
  SCOPE_LABELS,
  shortcutsByScope,
} from "@/lib/shortcuts";

/**
 * The `?` cheat sheet. Renders from lib/shortcuts.ts so it cannot drift from
 * what is actually bound.
 */
export function ShortcutHelp({
  open,
  onClose,
  isDesktopApp,
}: {
  open: boolean;
  onClose: () => void;
  isDesktopApp: boolean;
}) {
  const groups = shortcutsByScope(isDesktopApp);

  return (
    <Modal open={open} onClose={onClose} title="Keyboard shortcuts" className="max-w-[720px]">
      <div className="gap-3xl sm:columns-2">
        {groups.map(([scope, list]) => (
          <section key={scope} className="mb-xl flex flex-col gap-xs">
            <div className="flex flex-col">
              <h4 className="text-[13px] font-semibold text-text-primary">
                {SCOPE_LABELS[scope]}
              </h4>
              {SCOPE_HINTS[scope] && (
                <span className="text-[11px] text-text-faint">{SCOPE_HINTS[scope]}</span>
              )}
            </div>
            <ul className="flex flex-col">
              {list.map((s) => (
                <li
                  key={`${scope}-${s.keys.join("+")}-${s.description}`}
                  className="flex items-center justify-between gap-lg break-inside-avoid py-1"
                >
                  <span className="text-[13px] text-text-secondary">{s.description}</span>
                  <Kbd keys={s.keys} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Modal>
  );
}
