const FRESH_PAGE_MS = 5_000;

export function registerWorker(): void {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  const { serviceWorker } = navigator;
  const isUpdate = serviceWorker.controller !== null;
  let isUntouched = true;
  for (const event of ["pointerdown", "keydown", "drop", "paste"])
    window.addEventListener(event, () => (isUntouched = false), {
      once: true,
      capture: true,
    });
  serviceWorker.addEventListener("controllerchange", () => {
    if (isUpdate && isUntouched && performance.now() < FRESH_PAGE_MS)
      location.reload();
  });
  void serviceWorker.register("/sw.js").catch(() => undefined);
}
