// Bump CACHE when the shell files change so old caches are removed on activate.
const CACHE = "lab-helper-2026-12-05-3";
const SHELL = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "src/lab.mjs",
  "vendor/chart.umd.min.js",
  "manifest.webmanifest",
  "icons/icon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "icons/apple-touch-icon.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL.map((path) => new Request(path, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("lab-helper-") && k !== CACHE).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

// Same-origin GETs: answer from the cache and refresh it in the background.
// Cross-origin requests, such as a Google Sheets import, are not intercepted.
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const key = url.origin + url.pathname;

  event.respondWith(
    (async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(key);
      const update = fetch(key, { cache: "no-cache" }).then((res) => {
        if (res.ok) cache.put(key, res.clone());
        return res;
      });
      if (cached) {
        event.waitUntil(update.catch(() => {}));
        return cached;
      }
      try {
        return await update;
      } catch (err) {
        if (req.mode === "navigate") {
          const shell = await cache.match(new URL("index.html", self.registration.scope).href);
          if (shell) return shell;
        }
        throw err;
      }
    })(),
  );
});
