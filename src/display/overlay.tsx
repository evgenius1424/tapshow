import { QrCode } from "../lib/qr-code";

export function Overlay({ url, linked }: { url: string; linked: boolean }) {
  return (
    <aside className="absolute bottom-6 left-6 flex items-center gap-4 rounded-2xl screen-chrome bg-black/70 p-3 pr-6 backdrop-blur-xl">
      <QrCode value={url} className="size-24 rounded-lg" />
      <div>
        <p className="text-xl font-semibold">Screen</p>
        <p className="mt-1 text-sm text-white/60">
          {linked ? "Remote connected" : "Waiting for a remote"}
        </p>
      </div>
    </aside>
  );
}
