import { Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";

import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

import type { Engine } from "../core/engine";
import type { Item } from "../core/types";
import { useBlobUrl } from "../lib/use-blob-url";
import { Sheet } from "../shared/sheet";

const FRAME_CLASS = "relative mb-4 overflow-hidden rounded-2xl bg-black";
const SIZER_CLASS = "max-h-[46dvh] w-full object-contain";
const OVER_CLASS = "absolute inset-0 size-full object-contain";

export function ItemSheet({
  engine,
  item,
  description,
  isPlayed,
  onShow,
  onStep,
  onRemove,
  onClose,
}: {
  engine: Engine;
  item: Item | null;
  description: string;
  isPlayed: boolean;
  onShow?: (id: string) => void;
  onStep: (direction: 1 | -1) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const [shown, setShown] = useState<Item | null>(item);
  if (item && item !== shown) setShown(item);

  return (
    <Sheet
      open={item !== null}
      onOpenChange={(open) => !open && onClose()}
      title={shown?.label ?? ""}
      description={description}
    >
      {shown && (
        <Body
          key={shown.id}
          engine={engine}
          item={shown}
          isPlayed={isPlayed}
          onShow={onShow}
          onStep={onStep}
          onRemove={onRemove}
          onClose={onClose}
        />
      )}
    </Sheet>
  );
}

function Body({
  engine,
  item,
  isPlayed,
  onShow,
  onStep,
  onRemove,
  onClose,
}: {
  engine: Engine;
  item: Item;
  isPlayed: boolean;
  onShow?: (id: string) => void;
  onStep: (direction: 1 | -1) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
}) {
  const url = useBlobUrl(engine, item.media?.hash) ?? item.url;
  const thumb = useBlobUrl(engine, item.thumb?.hash);

  const name = useRef<HTMLInputElement>(null);

  const act = (action: () => void) => () => {
    action();
    onClose();
  };

  const press = useEffectEvent((event: KeyboardEvent) => {
    const target = event.target instanceof Element ? event.target : null;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (target?.closest("input, video")) return;
    if (event.key === "Enter" && target?.closest("button")) return;
    const action = {
      ArrowLeft: () => onStep(-1),
      ArrowRight: () => onStep(1),
      Delete: () => onRemove(item.id),
      Backspace: () => onRemove(item.id),
      Enter: onShow && act(() => onShow(item.id)),
      F2: () => name.current?.select(),
    }[event.key];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat || event.key.startsWith("Arrow")) action();
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => press(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const rename = (event: React.FocusEvent<HTMLInputElement>) => {
    const label = event.target.value.trim();
    if (!label) event.target.value = item.label;
    else if (label !== item.label) engine.renameItem(item.id, label);
  };

  return (
    <>
      {item.kind === "image" && (url || thumb) && (
        <Picture url={url} thumb={thumb} />
      )}
      {item.kind === "video" && (url || thumb) && (
        <div className={FRAME_CLASS}>
          {thumb && <img src={thumb} alt="" className={SIZER_CLASS} />}
          {url && (
            <video
              src={url}
              poster={thumb ?? undefined}
              controls
              playsInline
              className={thumb ? OVER_CLASS : SIZER_CLASS}
            />
          )}
        </div>
      )}
      {onShow && (
        <Button
          className="h-14 w-full rounded-2xl text-lg"
          onClick={act(() => onShow(item.id))}
        >
          Show on screen
        </Button>
      )}
      <label className="mt-3 flex h-14 items-center gap-3 rounded-2xl border bg-card px-4 focus-within:border-white/40">
        <Pencil className="size-5 shrink-0 text-muted-foreground" />
        <input
          ref={name}
          defaultValue={item.label}
          aria-label="Name"
          autoComplete="off"
          enterKeyHint="done"
          onBlur={rename}
          onKeyDown={(event) =>
            event.key === "Enter" && event.currentTarget.blur()
          }
          className="min-w-0 flex-1 bg-transparent text-lg outline-none"
        />
      </label>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Secondary onClick={act(() => engine.togglePlayed(item.id))}>
          <RotateCcw /> {isPlayed ? "Not shown" : "Skip"}
        </Secondary>
        <Secondary onClick={act(() => onRemove(item.id))}>
          <Trash2 /> Remove
        </Secondary>
      </div>
    </>
  );
}

function Picture({ url, thumb }: { url?: string; thumb: string | null }) {
  const [isLoaded, setIsLoaded] = useState(false);
  return (
    <div className={FRAME_CLASS}>
      {thumb && (
        <img
          src={thumb}
          alt=""
          decoding="sync"
          className={cn(SIZER_CLASS, isLoaded && "opacity-0")}
        />
      )}
      {url && (
        <img
          src={url}
          alt=""
          onLoad={(event) =>
            void event.currentTarget
              .decode()
              .catch(() => undefined)
              .then(() => setIsLoaded(true))
          }
          className={cn(
            thumb ? OVER_CLASS : SIZER_CLASS,
            thumb && !isLoaded && "opacity-0",
          )}
        />
      )}
    </div>
  );
}

function Secondary(props: React.ComponentProps<"button">) {
  return (
    <button
      type="button"
      className="press flex h-18 flex-col items-center justify-center gap-1.5 rounded-2xl bg-secondary text-sm font-medium active:bg-accent [&_svg]:size-5"
      {...props}
    />
  );
}
