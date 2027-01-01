import { cn } from "@/lib/utils";

import { QrCode } from "../lib/qr-code";

const BUTTON_CLASS =
  "rounded-full px-[3.6vmin] py-[1.8vmin] text-[2.6vmin] leading-none font-semibold whitespace-nowrap press";
const PRIMARY_CLASS = "bg-white text-black hover:bg-white/85";
const SECONDARY_CLASS = "bg-white/12 hover:bg-white/25";

export function Pairing({
  url,
  linked,
  count,
  hasDeck,
  hasOtherDecks,
  onAdd,
  onEdit,
  onCopy,
  onSwitch,
}: {
  url: string;
  linked: boolean;
  count: number;
  hasDeck: boolean;
  hasOtherDecks: boolean;
  onAdd: () => void;
  onEdit: () => void;
  onCopy: () => void;
  onSwitch: () => void;
}) {
  const canChoose = !hasDeck && hasOtherDecks;
  return (
    <section
      data-testid="pairing"
      className="absolute inset-0 grid animate-in place-items-center duration-200 ease-out fade-in"
    >
      <div className="flex items-center gap-[6vmin] portrait:flex-col">
        <QrCode value={url} className="size-[44vmin] rounded-[3vmin]" />
        <div className="w-[62vmin] portrait:text-center">
          <p className="mb-[1.6vmin] text-[2.6vmin] font-medium text-white/60">
            This is the screen
          </p>
          <h1 className="text-[6vmin] leading-[1.05] font-semibold tracking-tight">
            {linked ? "Remote connected" : "Scan with your phone"}
          </h1>
          <p className="mt-[2vmin] text-[2.6vmin] leading-snug text-balance text-white/60">
            {!linked
              ? "Your phone becomes the remote."
              : count > 0
                ? `${count} ready. Pick one on the remote.`
                : "Choose a deck or add something, here or on the remote."}
          </p>
          <div
            className="mt-[4vmin] flex gap-[1.6vmin] portrait:justify-center"
            onDoubleClick={(event) => event.stopPropagation()}
          >
            {canChoose && (
              <button
                type="button"
                onClick={onEdit}
                className={cn(BUTTON_CLASS, PRIMARY_CLASS)}
              >
                Choose a deck
              </button>
            )}
            <button
              type="button"
              onClick={onAdd}
              className={cn(
                BUTTON_CLASS,
                canChoose ? SECONDARY_CLASS : PRIMARY_CLASS,
              )}
            >
              {count > 0 ? "Add more" : "Add content"}
            </button>
            {count > 0 && (
              <button
                type="button"
                onClick={onEdit}
                className={cn(BUTTON_CLASS, SECONDARY_CLASS)}
              >
                Edit deck
              </button>
            )}
            <button
              type="button"
              onClick={onCopy}
              className={cn(BUTTON_CLASS, SECONDARY_CLASS)}
            >
              Copy link
            </button>
          </div>
          <button
            type="button"
            onClick={onSwitch}
            onDoubleClick={(event) => event.stopPropagation()}
            className="mt-[3vmin] text-[2.2vmin] text-white/60 underline underline-offset-4 press hover:text-white"
          >
            Use as the remote instead
          </button>
        </div>
      </div>
    </section>
  );
}
