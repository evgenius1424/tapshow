import { expect, it } from "vitest";

import { BlobCache, SMALL_BLOB_BYTES } from "./blob-cache";

const LARGE = SMALL_BLOB_BYTES + 1;

it("keeps every small file and drops the large file used longest ago", () => {
  const cache = new BlobCache(LARGE * 2);
  cache.set("thumb", blob(10));
  cache.set("a", blob(LARGE));
  cache.set("b", blob(LARGE));
  cache.peek("a");
  cache.set("c", blob(LARGE));
  expect(["thumb", "a", "b", "c"].map((hash) => !!cache.peek(hash))).toEqual([
    true,
    true,
    false,
    true,
  ]);
});

it("skips files that would push everything else out", () => {
  const cache = new BlobCache(LARGE * 2);
  cache.set("a", blob(LARGE));
  cache.set("film", blob(LARGE + 1));
  expect(cache.peek("film")).toBeUndefined();
  expect(cache.peek("a")).toBeDefined();
});

it("frees the space of replaced and deleted files", () => {
  const cache = new BlobCache(LARGE * 2);
  cache.set("a", blob(LARGE));
  cache.set("a", blob(LARGE));
  cache.set("b", blob(LARGE));
  cache.delete("b");
  cache.set("c", blob(LARGE));
  expect(cache.peek("a")).toBeDefined();
});

function blob(size: number): Blob {
  return new Blob([new Uint8Array(size)]);
}
