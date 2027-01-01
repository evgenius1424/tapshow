import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Pause,
  Play,
  Shuffle,
} from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "@/ui/button";

import type { Engine } from "../core/engine";
import type { Item, RoomState, Status } from "../core/types";
import { isDesktop } from "../lib/device";
import { Thumb } from "./item-grid";

export function LiveBar({
  engine,
  item,
  room,
  display,
  order,
  isEditor,
  isLocal,
  best,
  onShowBest,
  children,
}: {
  engine: Engine;
  item: Item | null;
  room: RoomState;
  display: Status | undefined;
  order: string[];
  isEditor: boolean;
  isLocal: boolean;
  best: Item | null;
  onShowBest: () => void;
  children?: React.ReactNode;
}) {
  const isDelivered = item !== null && display?.showing === item.id;
  const hide = room.blank ? (
    <Button
      onClick={() => engine.setBlank(false)}
      className={cn(
        "h-14 flex-1 rounded-2xl text-lg",
        children && "h-12 flex-none px-4 text-base",
      )}
    >
      <Eye className="size-5" />
      Show again
    </Button>
  ) : (
    <Control
      label="Hide from screen"
      onClick={() => engine.setBlank(true)}
      className={children ? "h-12 w-14 flex-none" : undefined}
    >
      <EyeOff />
    </Control>
  );
  return (
    <footer
      className={cn(
        !children && "lg:flex lg:items-center lg:justify-between lg:gap-8",
        "border-t bg-card px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]",
      )}
    >
      <div className="flex h-12 min-w-0 flex-1 items-center gap-3">
        {best ? (
          <button
            type="button"
            data-testid="show-best"
            onClick={onShowBest}
            className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl bg-primary px-4 has-[img]:pl-1.5 text-left text-lg font-semibold text-primary-foreground press"
          >
            {best.kind !== "text" && (
              <Thumb
                engine={engine}
                item={best}
                className="size-9 shrink-0 rounded-xl bg-black/10"
              />
            )}
            <span className="truncate">
              {room.blank || isLocal ? "Open" : "Show"} {best.label}
            </span>
          </button>
        ) : room.blank ? (
          <div className="min-w-0 flex-1" data-testid="hidden-notice">
            <p className="text-[17px] leading-tight font-semibold">
              The screen is black
            </p>
            <p className="mt-0.5 truncate text-sm text-muted-foreground">
              {item ? `Hidden: ${item.label}` : "Edit in private."}
            </p>
          </div>
        ) : item ? (
          <>
            <Thumb
              engine={engine}
              item={item}
              className="size-12 shrink-0 rounded-lg"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[17px] leading-tight font-semibold">
                {item.label}
              </p>
              <p
                className="mt-0.5 flex items-center gap-1.5 text-sm text-muted-foreground"
                data-testid="delivery"
              >
                <span
                  className={cn(
                    "size-2 rounded-full",
                    isDelivered ? "bg-live" : "bg-white/30",
                  )}
                />
                <span
                  key={isDelivered ? "delivered" : "sending"}
                  className={
                    isDelivered || !display ? undefined : "appear-late"
                  }
                >
                  {describe(display, isDelivered)}
                </span>
              </p>
            </div>
            {item.kind === "video" && (
              <Control
                label={room.paused ? "Play video" : "Pause video"}
                onClick={() => engine.setPaused(!room.paused)}
                className="h-12 w-14 flex-none"
              >
                {room.paused ? <Play /> : <Pause />}
              </Control>
            )}
          </>
        ) : (
          <p className="text-muted-foreground">
            {isLocal
              ? "Pick an item to rename or remove it."
              : isEditor
                ? isDesktop
                  ? "Arrows move, Enter opens, Delete removes."
                  : "Pick an item to rename, show or remove it."
                : children
                  ? "Type a letter or tap to show."
                  : isDesktop
                    ? "Type a name and press Enter, or click to show."
                    : "Tap to show. Hold for a private look."}
          </p>
        )}
        {children && !isLocal && <div className="ml-auto">{hide}</div>}
      </div>
      {children}
      {!children && !isLocal && (
        <div className="mt-3 flex gap-2 lg:mt-0 lg:w-96">
          {!room.blank && (
            <Control label="Previous" onClick={() => engine.step(-1, order)}>
              <ChevronLeft />
            </Control>
          )}
          {hide}
          {!room.blank && (
            <>
              <Control label="Random" onClick={() => engine.random(order)}>
                <Shuffle />
              </Control>
              <Control label="Next" onClick={() => engine.step(1, order)}>
                <ChevronRight />
              </Control>
            </>
          )}
        </div>
      )}
    </footer>
  );
}

function Control({
  label,
  className,
  onClick,
  children,
}: {
  label: string;
  className?: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        navigator.vibrate?.(8);
        onClick();
      }}
      className={cn(
        "grid h-14 flex-1 place-items-center rounded-2xl bg-secondary press active:bg-accent [&_svg]:size-6",
        className,
      )}
    >
      {children}
    </button>
  );
}

function describe(display: Status | undefined, isDelivered: boolean): string {
  if (!display) return "Appears when the screen is back";
  if (display.needsTap) return "Playing muted. Click the screen for sound";
  return isDelivered ? "On screen" : "Sending…";
}
