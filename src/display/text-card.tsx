import { useEffect, useEffectEvent, useLayoutEffect, useRef } from "react";

const MIN_FONT_PX = 24;
const FONT_LIMIT_MS = 300;

export function TextCard({ text, ready }: { text: string; ready: () => void }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLParagraphElement>(null);

  useLayoutEffect(() => {
    const frame = frameRef.current;
    const label = textRef.current;
    if (!frame || !label) return;
    const resize = () => fit(frame, label);
    const observer = new ResizeObserver(resize);
    observer.observe(frame);
    resize();
    return () => observer.disconnect();
  }, [text]);

  const reveal = useEffectEvent(() => {
    if (frameRef.current && textRef.current)
      fit(frameRef.current, textRef.current);
    ready();
  });

  useEffect(() => {
    let cancelled = false;
    void loadFont(text).then(() => !cancelled && reveal());
    return () => {
      cancelled = true;
    };
  }, [text]);

  return (
    <div className="absolute inset-0 bg-[#0d0d12] p-[7vmin]">
      <div
        ref={frameRef}
        className="grid size-full place-items-center overflow-hidden"
      >
        <p
          ref={textRef}
          className="max-w-full text-center leading-[1.14] font-semibold tracking-[-0.03em] text-balance"
        >
          {text}
        </p>
      </div>
    </div>
  );
}

async function loadFont(text: string): Promise<void> {
  const font = '600 1em "Onest Variable"';
  if (document.fonts.check(font, text)) return;
  await Promise.race([
    document.fonts.load(font, text).catch(() => undefined),
    new Promise((resolve) => setTimeout(resolve, FONT_LIMIT_MS)),
  ]);
}

function fit(frame: HTMLElement, label: HTMLElement): void {
  let low = MIN_FONT_PX;
  let high = Math.max(MIN_FONT_PX, Math.floor(frame.clientHeight * 0.36));
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    label.style.fontSize = `${middle}px`;
    const fits =
      label.scrollWidth <= frame.clientWidth &&
      label.offsetHeight <= frame.clientHeight;
    if (fits) low = middle;
    else high = middle - 1;
  }
  label.style.fontSize = `${low}px`;
}
