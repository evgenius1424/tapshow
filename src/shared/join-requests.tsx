import { Button } from "@/ui/button";

import type { Gate } from "../core/gate";
import { useGate } from "../lib/use-engine";

export function JoinRequests({ gate }: { gate: Gate }) {
  const { requests } = useGate(gate);
  const request = requests[0];
  if (!request) return null;
  return (
    <section
      role="alertdialog"
      aria-label="Join request"
      className="fixed inset-x-3 top-[max(0.75rem,env(safe-area-inset-top))] z-[1000000000] mx-auto max-w-md animate-in rounded-3xl border bg-popover p-5 shadow-2xl duration-200 ease-out fade-in slide-in-from-top-4"
    >
      <p className="text-lg leading-tight font-semibold">
        {request.role === "remote"
          ? "Let another device in?"
          : "Let another screen in?"}
      </p>
      <p className="mt-1 text-base leading-snug text-muted-foreground">
        It shows the number{" "}
        <span className="font-semibold text-foreground tabular-nums">
          {request.number}
        </span>
        . It will get this deck and can control the room.
      </p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Button
          variant="secondary"
          onClick={() => gate.deny(request.device)}
          className="h-12 rounded-2xl text-base"
        >
          Don't allow
        </Button>
        <Button
          onClick={() => gate.admit(request.device)}
          className="h-12 rounded-2xl text-base"
        >
          Allow
        </Button>
      </div>
    </section>
  );
}
