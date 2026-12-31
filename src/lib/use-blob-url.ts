import { useEffect, useState } from "react";

import { SMALL_BLOB_BYTES } from "../core/blob-cache";
import type { Engine } from "../core/engine";

const kept = new Map<string, string>();

export function useBlobUrl(engine: Engine, hash?: string): string | null {
  const [entry, setEntry] = useState<{ hash: string; url: string } | null>(
    null,
  );
  const known = hash ? keptUrl(engine, hash) : null;

  useEffect(() => {
    if (!hash || known) return;
    let url: string | null = null;
    let cancelled = false;
    const load = async () => {
      const blob = await engine.getBlob(hash);
      if (!blob || cancelled || url) return;
      if (blob.size <= SMALL_BLOB_BYTES) {
        setEntry({ hash, url: keep(hash, blob) });
        return;
      }
      url = URL.createObjectURL(blob);
      setEntry({ hash, url });
    };
    const unsubscribe = engine.onBlob(hash, () => void load());
    void load();
    return () => {
      cancelled = true;
      unsubscribe();
      if (url) URL.revokeObjectURL(url);
    };
  }, [engine, hash, known]);

  return known ?? (entry && entry.hash === hash ? entry.url : null);
}

function keptUrl(engine: Engine, hash: string): string | null {
  const url = kept.get(hash);
  if (url) return url;
  const blob = engine.peekBlob(hash);
  return blob && blob.size <= SMALL_BLOB_BYTES ? keep(hash, blob) : null;
}

function keep(hash: string, blob: Blob): string {
  const url = kept.get(hash) ?? URL.createObjectURL(blob);
  kept.set(hash, url);
  return url;
}
