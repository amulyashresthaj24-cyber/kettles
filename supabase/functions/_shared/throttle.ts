/**
 * A fixed-window failure counter, kept in memory.
 *
 * Only the fallback for the report-shares password limit: the real count lives
 * in Postgres (report_share_password_attempts), which survives restarts and is
 * shared by every instance. This one is used when that call fails, e.g. while
 * the migration has not been applied yet, so the limit never disappears.
 */
export class MemoryThrottle {
  private entries = new Map<string, { count: number; windowStart: number }>();

  constructor(
    private readonly windowMs: number,
    private readonly maxFails: number,
    private readonly now: () => number = Date.now
  ) {}

  /** True while `key` may still try. */
  allowed(key: string): boolean {
    const entry = this.entries.get(key);
    if (!entry || this.now() - entry.windowStart >= this.windowMs) return true;
    return entry.count < this.maxFails;
  }

  /** Count one failure; an expired window starts over at 1. */
  recordFailure(key: string): number {
    const at = this.now();
    const entry = this.entries.get(key);
    if (!entry || at - entry.windowStart >= this.windowMs) {
      this.entries.set(key, { count: 1, windowStart: at });
      return 1;
    }
    entry.count += 1;
    return entry.count;
  }
}
