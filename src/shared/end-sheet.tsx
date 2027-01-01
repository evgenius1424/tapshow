import { useState } from "react";

import { Button } from "@/ui/button";

import type { Session } from "../core/session";
import { useSnapshot } from "../lib/use-engine";
import { Sheet } from "./sheet";

const BUTTON_CLASS = "h-14 w-full rounded-2xl text-lg";

export function EndSheet({
  session,
  open,
  onOpenChange,
}: {
  session: Session;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { deck, borrowed } = useSnapshot(session.engine);
  const [isEnding, setIsEnding] = useState(false);
  const isScreen = session.engine.role === "display";
  const canClear = isScreen ? borrowed > 0 : deck !== null;

  const end = (clear: boolean) => {
    setIsEnding(true);
    void session.end(clear);
  };

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="End this room?"
      description={`The link stops working and every device is disconnected. ${
        isScreen
          ? "Decks made on this device stay here."
          : "Your decks stay on this device."
      }`}
    >
      <div className="grid gap-3">
        <Button
          disabled={isEnding}
          onClick={() => end(false)}
          className={BUTTON_CLASS}
        >
          {isEnding ? "Ending…" : "End room"}
        </Button>
        {canClear && (
          <>
            <Button
              variant="secondary"
              disabled={isEnding}
              onClick={() => end(true)}
              className={BUTTON_CLASS}
            >
              {isScreen
                ? "End and clear this screen"
                : "End and clear other devices"}
            </Button>
            <p className="text-sm leading-snug text-muted-foreground">
              {isScreen
                ? "Removes the decks this screen received from other devices in this room. Good for a borrowed computer."
                : "Other connected devices remove the decks they received in this room. Good for a borrowed screen."}
            </p>
          </>
        )}
      </div>
    </Sheet>
  );
}
