export const SMALL_BLOB_BYTES = 256 * 1024;

export class BlobCache {
  private readonly small = new Map<string, Blob>();
  private readonly large = new Map<string, Blob>();
  private size = 0;

  constructor(private readonly budget: number) {}

  peek(hash: string): Blob | undefined {
    const small = this.small.get(hash);
    if (small) return small;
    const large = this.large.get(hash);
    if (large) {
      this.large.delete(hash);
      this.large.set(hash, large);
    }
    return large;
  }

  set(hash: string, blob: Blob): void {
    this.delete(hash);
    if (blob.size <= SMALL_BLOB_BYTES) {
      this.small.set(hash, blob);
      return;
    }
    if (blob.size > this.budget / 2) return;
    this.large.set(hash, blob);
    this.size += blob.size;
    for (const oldest of this.large.keys()) {
      if (this.size <= this.budget) break;
      this.delete(oldest);
    }
  }

  delete(hash: string): void {
    this.small.delete(hash);
    this.size -= this.large.get(hash)?.size ?? 0;
    this.large.delete(hash);
  }
}
