# Kettles (codebase: Flowmate) — Product Summary

Generated: 2026-04-25. Updated: 2026-12-03. Status: Shipped.

## Core Problem
Solo freelancers (2+ clients) can't trust logged time maps to real work. Result: underbilling, invisible distraction tax, broken self-trust.

## Wedge
Task-linked timer. Pick task → timer runs → time locks to task → weekly report shows hours per client.

## Defensibility
The ledger. Once it's the source of truth for income, it's sticky.

## Key Decisions (final)
- Monolith first (Next.js) — not microservices
- Supabase backend — not local PostgreSQL
- Desktop first — web app plus a Windows desktop app (Tauri). Phone web uses a bottom tab bar under 768px; the sidebar and multi-column layouts stay from 768px up
- Sidebar navigation (`src/components/Sidebar.tsx`)
- Timer state persists to DB — survives tab close
- Session Complete = receipt, not celebration

## Design Tokens and Typography
Tokens live in `src/app/globals.css` (`--accent`, `--text-*`, `--surface-*`, `--border-*`).
The design system, including the type scale, is in [`design.md`](design.md).
Fonts: Urbanist for UI, Geist Mono for numbers and the timer, both self-hosted via `next/font`.

## Reviews cleared
- Eng review: CLEAR (7 issues fixed, 2 critical gaps addressed)
- Design review: CLEAR (score 3/10 → 8/10)
