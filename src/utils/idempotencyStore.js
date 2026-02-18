export class IdempotencyStore {
  constructor({ ttlMs = 24 * 60 * 60 * 1000 } = {}) {
    this.ttlMs = ttlMs;
    this.store = new Map();
  }

  has(key) {
    this.prune();
    return this.store.has(key);
  }

  mark(key) {
    this.store.set(key, Date.now());
  }

  prune() {
    const cutoff = Date.now() - this.ttlMs;
    for (const [key, createdAt] of this.store.entries()) {
      if (createdAt < cutoff) {
        this.store.delete(key);
      }
    }
  }
}
