// Keeps a copy of the app on the phone so it still opens in a field with no signal.
const CACHE = "rocksense-1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) => Promise.all(k.filter((n) => n.startsWith("rocksense-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) {
    return;
  }

  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      const kept = await c.match(e.request);
      if (kept && url.pathname.includes("/vendor/")) {
        return kept;
      } // large files never change within a version

      try {
        const r = await fetch(e.request);
        if (r.ok) {
          c.put(e.request, r.clone());
        }

        return r;
      } catch (err) {
        if (kept) {
          return kept;
        }

        throw err;
      }
    }),
  );
});
