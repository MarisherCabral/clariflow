const LIMIT = 5;
const WINDOW = 15 * 60_000;

/** In memory: resets on restart, and suits a single API instance. */
export class Attempts {
  private failures = new Map<string, { count: number; until: number }>();

  blocked(key: string, now = Date.now()) {
    const entry = this.failures.get(key);
    if (entry && entry.until <= now) this.failures.delete(key);
    return (this.failures.get(key)?.count ?? 0) >= LIMIT;
  }

  fail(key: string, now = Date.now()) {
    const count = (this.failures.get(key)?.count ?? 0) + 1;
    this.failures.set(key, { count, until: now + WINDOW });
  }

  clear(key: string) {
    this.failures.delete(key);
  }
}
