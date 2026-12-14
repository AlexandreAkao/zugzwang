/** Storage with a character limit, including keys and excluding the value being replaced. */
export class QuotaStorage implements Storage {
  private items = new Map<string, string>();
  quota = Infinity;

  get length() { return this.items.size; }
  get used() {
    let size = 0;
    for (const [key, value] of this.items) size += key.length + value.length;
    return size;
  }
  key(index: number) { return [...this.items.keys()][index] ?? null; }
  getItem(key: string) { return this.items.get(key) ?? null; }
  removeItem(key: string) { this.items.delete(key); }
  clear() { this.items.clear(); }

  setItem(key: string, value: string) {
    const old = this.items.get(key);
    const delta = value.length + (old === undefined ? key.length : -old.length);
    if (this.used + delta > this.quota) throw new DOMException('Full', 'QuotaExceededError');
    this.items.set(key, value);
  }
}
