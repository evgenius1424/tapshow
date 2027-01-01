import source from "./awake.webm";

// Browsers without a wake lock keep the display on while a video plays.
export function AwakeVideo() {
  return (
    <video
      src={source}
      data-testid="awake"
      className="absolute inset-0 size-full"
      onPause={(event) =>
        void event.currentTarget.play().catch(() => undefined)
      }
      autoPlay
      loop
      muted
      playsInline
      aria-hidden
    />
  );
}
