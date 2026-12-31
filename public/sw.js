const VERSION = "__VERSION__";
const ASSETS = ["__ASSETS__"];
const CACHE = `tapshow-${VERSION}`;
const KEPT_VERSIONS = 2;

self.addEventListener("install", (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(dropOldVersions().then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== location.origin) return;
  if (request.mode === "navigate") event.respondWith(loadPage(request));
  else if (url.pathname.startsWith("/assets/"))
    event.respondWith(loadAsset(request));
});

async function precache() {
  const cache = await caches.open(CACHE);
  await Promise.all([
    cache.add(new Request("/", { cache: "reload" })),
    ...ASSETS.map(async (path) => {
      const known = await caches.match(path, { ignoreVary: true });
      if (known) await cache.put(path, known);
      else await cache.add(path);
    }),
  ]);
}

async function dropOldVersions() {
  const names = (await caches.keys()).filter((name) => name !== CACHE);
  const old = names.slice(0, Math.max(0, names.length - KEPT_VERSIONS + 1));
  await Promise.all(old.map((name) => caches.delete(name)));
}

async function loadPage(request) {
  const cache = await caches.open(CACHE);
  return (await cache.match("/", { ignoreVary: true })) ?? fetch(request);
}

async function loadAsset(request) {
  return (await caches.match(request, { ignoreVary: true })) ?? fetch(request);
}
