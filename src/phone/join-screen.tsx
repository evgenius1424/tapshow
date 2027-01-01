import { Layers, ScreenShare } from "lucide-react";

import { remoteUrl } from "../core/session";
import { LinkForm } from "../shared/link-form";

const LINK_CLASS =
  "press flex h-14 items-center justify-center gap-2 rounded-2xl bg-secondary text-base font-medium";

export function JoinScreen({ hasEnded = false }: { hasEnded?: boolean }) {
  return (
    <main className="mx-auto flex h-dvh max-w-2xl flex-col justify-between px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      <div>
        <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance">
          {hasEnded ? "That room has ended" : "This device is the remote"}
        </h1>
        <p className="mt-4 text-lg leading-snug text-muted-foreground">
          {hasEnded ? "To start a new one, open " : "Open "}
          {location.host} on the big screen, then scan the code it shows with
          your camera.
        </p>
        <div className="mt-8">
          <LinkForm onCode={(code) => location.assign(remoteUrl(code))} />
        </div>
      </div>
      <div className="grid gap-3">
        <a href="/decks" className={LINK_CLASS}>
          <Layers className="size-5" />
          Edit my decks
        </a>
        <a href="/screen" className={LINK_CLASS}>
          <ScreenShare className="size-5" />
          Use as the screen instead
        </a>
      </div>
    </main>
  );
}
