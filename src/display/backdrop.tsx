import { useEffect, useRef } from "react";

const TINY_PX = 12;
const SOFT_PX = 320;

export function Backdrop({ url }: { url: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const image = new Image();
    image.src = url;
    image
      .decode()
      .then(() => {
        if (!cancelled && ref.current) paint(ref.current, image);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [url]);

  return (
    <canvas
      ref={ref}
      width={SOFT_PX}
      height={SOFT_PX}
      className="absolute inset-0 size-full scale-125 object-cover opacity-45"
    />
  );
}

function paint(canvas: HTMLCanvasElement, image: HTMLImageElement): void {
  const context = canvas.getContext("2d");
  if (!context) return;
  const ratio = image.naturalWidth / image.naturalHeight || 1;
  canvas.width = SOFT_PX;
  canvas.height = Math.max(1, Math.round(SOFT_PX / ratio));
  context.imageSmoothingQuality = "high";
  context.drawImage(shrink(image, ratio), 0, 0, canvas.width, canvas.height);
}

function shrink(image: HTMLImageElement, ratio: number): HTMLCanvasElement {
  let source: CanvasImageSource = image;
  let step = document.createElement("canvas");
  for (let width = TINY_PX * 8; width >= TINY_PX; width /= 2.83) {
    step = document.createElement("canvas");
    step.width = Math.round(width);
    step.height = Math.max(1, Math.round(width / ratio));
    const context = step.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, step.width, step.height);
    source = step;
  }
  return step;
}
