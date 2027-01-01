import { Power, ScreenShare } from "lucide-react";
import { useEffect, useState } from "react";

import { cn } from "@/lib/utils";

import type { Engine } from "../core/engine";
import { becomeScreen, remoteUrl } from "../core/session";
import type { Status } from "../core/types";
import { QrCode } from "../lib/qr-code";
import type { Displays } from "./displays";
import { copyLink } from "../shared/copy-link";
import { type Problem, PROBLEMS } from "../shared/problems";
import { Sheet } from "../shared/sheet";

const CHECK_MS = 2_000;
const CHECKS_UNTIL_ASLEEP = 10;
const ROW_CLASS =
  "press flex h-14 items-center gap-3 rounded-2xl bg-secondary px-4 text-base font-medium";

export function ConnectionButton({
  engine,
  display,
  devices,
  problem,
  onEnd,
}: {
  engine: Engine;
  display: Displays | undefined;
  devices: Status[];
  problem: Problem | null;
  onEnd: () => void;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const isAsleep = useIsAsleep(display !== undefined);
  const cause = problem ?? (isAsleep ? "asleep" : null);
  const explanation = display || !cause ? null : PROBLEMS[cause];
  const remotes = devices.filter((device) => device.role === "remote").length;

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="press flex h-11 shrink-0 items-center gap-2 rounded-full bg-secondary px-4 text-left font-medium tabular-nums"
      >
        <span
          className={cn(
            "size-2.5 rounded-full",
            display
              ? "bg-emerald-400"
              : explanation
                ? "bg-red-400"
                : "animate-pulse bg-amber-400",
          )}
        />
        <span>
          <span className="block text-[11px] leading-none text-muted-foreground">
            Remote
          </span>
          <span
            data-testid="connection"
            className="mt-1 block text-sm leading-none"
          >
            {explanation?.label ?? summarize(display)}
          </span>
        </span>
      </button>
      <Sheet
        open={isOpen}
        onOpenChange={setIsOpen}
        title={
          !display
            ? (explanation?.title ?? "Looking for the screen")
            : display.count > 1
              ? `${display.count} screens connected`
              : "Screen connected"
        }
        description={
          display
            ? `${display.have} of ${display.total} files are on ${display.count > 1 ? "every screen" : "the screen"}${remotes > 0 ? `, and ${remotes} more remote${remotes > 1 ? "s" : ""} joined` : ""}.`
            : (explanation?.text ??
              "Keep the screen's page open and check that both devices are online. It reconnects by itself.")
        }
      >
        <div className="flex items-center gap-4 rounded-2xl bg-secondary p-4">
          <QrCode
            value={remoteUrl(engine.code)}
            className="size-28 shrink-0 rounded-lg"
          />
          <div>
            <p className="font-medium">Add another device</p>
            <p className="mt-1 text-sm leading-snug text-muted-foreground">
              Scan this or open the link there, then allow it here.
            </p>
            <button
              type="button"
              onClick={() => void copyLink(remoteUrl(engine.code))}
              className="press mt-2 h-11 rounded-full bg-accent px-4 text-[15px] font-medium"
            >
              Copy link
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-3">
          <button
            type="button"
            onClick={() => becomeScreen(engine.code)}
            className={ROW_CLASS}
          >
            <ScreenShare className="size-5" />
            Use as the screen instead
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onEnd();
            }}
            className={ROW_CLASS}
          >
            <Power className="size-5" />
            End room
          </button>
        </div>
      </Sheet>
    </>
  );
}

function useIsAsleep(isConnected: boolean): boolean {
  const [wasConnected, setWasConnected] = useState(false);
  const [isAsleep, setIsAsleep] = useState(false);
  if (isConnected && !wasConnected) setWasConnected(true);
  if (isConnected && isAsleep) setIsAsleep(false);

  useEffect(() => {
    if (isConnected || !wasConnected) return;
    let missed = 0;
    const timer = setInterval(() => {
      missed = navigator.onLine ? missed + 1 : 0;
      setIsAsleep(missed >= CHECKS_UNTIL_ASLEEP);
    }, CHECK_MS);
    return () => clearInterval(timer);
  }, [isConnected, wasConnected]);

  return isAsleep;
}

function summarize(display: Displays | undefined): string {
  if (!display) return "Connecting";
  if (display.have < display.total)
    return `Syncing ${display.have}/${display.total}`;
  return display.count > 1 ? `${display.count} screens` : "Connected";
}
