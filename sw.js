const CACHE_NAME = "peppa-puzzle-v21";
const ASSETS = [
  "./",
  "index.html",
  "play.css",
  "play.js",
  "mobile.css",
  "mobile.js",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "peppa1.jpg",
  "peppa2.jpg",
  "peppa3.jpg",
  "peppa4.jpg",
  "peppa5.jpg",
  "peppa6.jpg",
  "peppa7.jpg",
  "peppa8.jpg",
  "peppa9.jpg"
];

self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => /^peppa-puzzle-v[0-9]+$/.test(key) && key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;

  const url = new URL(event.request.url);
  if (!url.href.startsWith(self.registration.scope)) return;
  url.search = "";
  if (!ASSETS.some(path => new URL(path, self.registration.scope).href === url.href)) return;

  event.respondWith(
    caches.open(CACHE_NAME)
      .then(cache => cache.match(url.href))
      .then(cached => cached || fetch(event.request))
  );
});
