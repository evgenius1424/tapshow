import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";

import { cn } from "@/lib/utils";

import type { Engine } from "../core/engine";
import type { Item } from "../core/types";
import { useBlobUrl } from "../lib/use-blob-url";
import { Backdrop } from "./backdrop";
import { TextCard } from "./text-card";

const FADE_MS = 160;
const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const PREVIEW_DELAY_MS = 120;
const SPINNER_DELAY_MS = 1_200;
const MAX_WARM_ITEMS = 6;
const MAX_WARM_VIDEOS = 2;

type Progress = "preview" | "ready" | "failed";

export function Stage({
  engine,
  item,
  upcoming,
  blank,
  paused,
}: {
  engine: Engine;
  item: Item | null;
  upcoming: Item[];
  blank: boolean;
  paused: boolean;
}) {
  const [stack, setStack] = useState<Item[]>([]);
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [isCovered, setIsCovered] = useState(blank);
  const nodes = useRef(new Map<string, HTMLElement>());
  const lastStack = useRef<string[]>([]);

  const target = item && keyOf(item);
  const top = stack.at(-1);
  const topKey = top ? keyOf(top) : null;
  const state = target ? progress[target] : undefined;
  const hasWaited = useElapsed(target, PREVIEW_DELAY_MS);
  const isLate = useElapsed(target, SPINNER_DELAY_MS);
  const canReveal = state === "ready" || (state === "preview" && hasWaited);

  if (blank && !isCovered) setIsCovered(true);
  if (!item && stack.length > 0) setStack([]);
  if (item && canReveal && topKey !== target) {
    setStack([...stack.filter((other) => keyOf(other) !== target), item]);
  }

  useLayoutEffect(() => {
    const previous = lastStack.current;
    lastStack.current = stack.map(keyOf);
    const former = previous.at(-1);
    const node = topKey ? nodes.current.get(topKey) : undefined;
    if (!topKey || !node || former === topKey) return;
    if (isCovered) {
      setStack((current) => current.slice(-1));
      return;
    }
    const formerNode = former ? nodes.current.get(former) : undefined;
    const from =
      formerNode && previous.includes(topKey) ? 1 - opacityOf(formerNode) : 0;
    node.animate([{ opacity: from }, { opacity: 1 }], {
      duration: FADE_MS,
      easing: EASE_OUT,
    });
  }, [stack, topKey, isCovered]);

  useEffect(() => {
    if (!topKey) return;
    const timer = setTimeout(
      () =>
        setStack((current) =>
          current.length > 1 && keyOf(current.at(-1)!) === topKey
            ? current.slice(-1)
            : current,
        ),
      FADE_MS,
    );
    return () => clearTimeout(timer);
  }, [topKey]);

  useEffect(() => {
    if (!blank && isCovered && (topKey === target || state === "failed"))
      setIsCovered(false);
  }, [blank, isCovered, topKey, target, state]);

  const showing =
    !blank && item && topKey === target && state === "ready" ? item.id : null;
  const failed = item && state === "failed" ? item.id : null;
  useEffect(() => {
    engine.report({ showing, failed });
  }, [engine, showing, failed]);
  useEffect(() => () => engine.report({ showing: null }), [engine]);

  const layers = useMemo(
    () => layersOf(stack, item, upcoming, progress),
    [stack, item, upcoming, progress],
  );
  const mounted = layers.map(keyOf).join("\n");
  const [lastMounted, setLastMounted] = useState(mounted);
  if (mounted !== lastMounted) {
    setLastMounted(mounted);
    const keys = new Set(layers.map(keyOf));
    setProgress((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => keys.has(key)),
      ),
    );
  }

  return (
    <div className="absolute inset-0 isolate">
      {layers.map((layer) => {
        const key = keyOf(layer);
        const depth = stack.findIndex((other) => keyOf(other) === key);
        const isTop = key === topKey;
        return (
          <div
            key={key}
            ref={(node) => {
              if (node) nodes.current.set(key, node);
              else nodes.current.delete(key);
            }}
            data-testid={isTop ? "stage" : undefined}
            data-layer={depth === -1 ? "warm" : "shown"}
            aria-hidden={!isTop}
            className="absolute inset-0 overflow-hidden bg-black will-change-[opacity]"
            style={{ zIndex: depth + 1, opacity: depth === -1 ? 0.001 : 1 }}
          >
            <Layer
              engine={engine}
              item={layer}
              isTop={isTop}
              isPaused={paused || blank || !isTop}
              onProgress={(next) =>
                setProgress((current) =>
                  current[key] === next ||
                  (next === "preview" && current[key] !== undefined)
                    ? current
                    : { ...current, [key]: next },
                )
              }
            />
          </div>
        );
      })}
      <div
        className={cn(
          "pointer-events-none absolute inset-0 bg-black ease-out",
          stack.length > 0 && "transition-opacity",
          isCovered || blank ? "duration-100" : "duration-150",
        )}
        style={{
          opacity: isCovered || blank ? 1 : 0,
          zIndex: layers.length + 2,
        }}
        data-testid="blank"
      />
      {isLate && state !== "ready" && state !== "failed" && !blank && (
        <div
          className="absolute bottom-[4vmin] left-1/2 size-[3vmin] -translate-x-1/2 animate-spin rounded-full border-[0.4vmin] border-white/20 border-t-white/90"
          style={{ zIndex: layers.length + 3 }}
        />
      )}
    </div>
  );
}

function Layer({
  engine,
  item,
  isTop,
  isPaused,
  onProgress,
}: {
  engine: Engine;
  item: Item;
  isTop: boolean;
  isPaused: boolean;
  onProgress: (progress: Progress) => void;
}) {
  const stored = useBlobUrl(engine, item.media?.hash);
  const thumb = useBlobUrl(engine, item.thumb?.hash);
  const [isReady, setIsReady] = useState(false);
  const [isReplacing, setIsReplacing] = useState(false);
  const url = stored ?? (item.media ? null : (item.url ?? null));
  const backdrop = thumb ?? (item.kind === "image" ? url : null);

  const ready = () => {
    setIsReplacing(isTop);
    setIsReady(true);
    onProgress("ready");
  };
  const fail = () => onProgress("failed");

  const reveal = cn(
    "absolute inset-0 size-full object-contain",
    isReplacing && "transition-opacity duration-150",
    !isReady && "opacity-0",
  );

  if (item.kind === "text") return <TextCard text={item.label} ready={ready} />;
  return (
    <>
      {backdrop && <Backdrop url={backdrop} />}
      {thumb && (
        <img
          src={thumb}
          alt=""
          decoding="sync"
          draggable={false}
          onLoad={() => onProgress("preview")}
          className={cn(
            "absolute inset-0 size-full object-contain",
            isReplacing && "transition-opacity delay-150 duration-150",
            isReady && "opacity-0",
          )}
        />
      )}
      {url &&
        (item.kind === "video" ? (
          <VideoView
            engine={engine}
            url={url}
            isTop={isTop}
            isPaused={isPaused}
            className={reveal}
            onReady={ready}
            onFail={fail}
          />
        ) : (
          <PictureView
            url={url}
            className={reveal}
            onReady={ready}
            onFail={fail}
          />
        ))}
    </>
  );
}

function PictureView({
  url,
  className,
  onReady,
  onFail,
}: {
  url: string;
  className: string;
  onReady: () => void;
  onFail: () => void;
}) {
  return (
    <img
      src={url}
      alt=""
      data-testid="picture"
      draggable={false}
      onLoad={(event) =>
        void event.currentTarget.decode().then(onReady, onFail)
      }
      onError={onFail}
      className={className}
    />
  );
}

function VideoView({
  engine,
  url,
  isTop,
  isPaused,
  className,
  onReady,
  onFail,
}: {
  engine: Engine;
  url: string;
  isTop: boolean;
  isPaused: boolean;
  className: string;
  onReady: () => void;
  onFail: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (isPaused) {
      video.pause();
      return;
    }
    const unmute = () => {
      video.muted = false;
      engine.report({ needsTap: false });
    };
    video.play().catch((error: DOMException) => {
      if (error.name !== "NotAllowedError") return;
      video.muted = true;
      engine.report({ needsTap: true });
      window.addEventListener("pointerdown", unmute, { once: true });
      void video.play().catch(() => undefined);
    });
    return () => window.removeEventListener("pointerdown", unmute);
  }, [engine, isPaused]);

  useEffect(() => {
    if (!isTop) return;
    const video = ref.current;
    return () => {
      engine.report({ needsTap: false });
      if (video) video.currentTime = 0;
    };
  }, [engine, isTop]);

  return (
    <video
      ref={ref}
      src={url}
      preload="auto"
      playsInline
      loop
      onLoadedData={onReady}
      onError={onFail}
      className={className}
    />
  );
}

function layersOf(
  stack: Item[],
  item: Item | null,
  upcoming: Item[],
  progress: Record<string, Progress>,
): Item[] {
  const isLoading = (entry: Item) =>
    !["ready", "failed"].includes(progress[keyOf(entry)] ?? "");
  const layers = new Map(stack.map((entry) => [keyOf(entry), entry]));
  if (item) layers.set(keyOf(item), item);
  let isBusy = item !== null && isLoading(item);
  let warm = 0;
  let videos = 0;
  for (const entry of upcoming) {
    if (warm === MAX_WARM_ITEMS) break;
    if (entry.kind === "text" || layers.has(keyOf(entry))) continue;
    if (entry.kind === "video" && ++videos > MAX_WARM_VIDEOS) continue;
    if (isLoading(entry)) {
      if (isBusy) continue;
      isBusy = true;
    }
    warm += 1;
    layers.set(keyOf(entry), entry);
  }
  return [...layers.values()].sort((a, b) => (keyOf(a) < keyOf(b) ? -1 : 1));
}

function keyOf(item: Item): string {
  return `${item.id}:${item.kind === "text" ? item.label : ""}`;
}

function opacityOf(node: HTMLElement): number {
  return Number(getComputedStyle(node).opacity);
}

function useElapsed(key: string | null, ms: number): boolean {
  const [elapsed, setElapsed] = useState<string | null>(null);
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => setElapsed(key), ms);
    return () => {
      clearTimeout(timer);
      setElapsed(null);
    };
  }, [key, ms]);
  return key !== null && elapsed === key;
}
