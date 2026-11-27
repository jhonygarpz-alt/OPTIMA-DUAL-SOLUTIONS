// Service worker for the "Reporte de fallas" PWA. Its only job is making
// the app installable and keeping its few static assets (icons, manifest)
// available offline — it deliberately does NOT cache the page itself or
// any Supabase request. This project has already had real incidents from
// a client stuck on stale cached content, so navigations and API calls
// always go to the network; only a handful of files that never change
// get the offline cache.
var CACHE = "reporte-fallas-static-v1";
var STATIC_ASSETS = ["icon-192.png", "icon-512.png", "icon-180.png", "manifest.json"];

self.addEventListener("install", function (event) {
  event.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(STATIC_ASSETS); }));
  self.skipWaiting();
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    })
  );
  self.clients.claim();
});

self.addEventListener("fetch", function (event) {
  var url = new URL(event.request.url);

  // Never intercept Supabase calls (data, auth, storage uploads) — those
  // must always hit the real network.
  if (url.hostname.indexOf("supabase.co") !== -1) return;

  if (event.request.mode === "navigate") {
    event.respondWith(fetch(event.request).catch(function () { return caches.match("index.html"); }));
    return;
  }

  var isStatic = STATIC_ASSETS.some(function (a) { return url.pathname.indexOf(a) !== -1; });
  if (isStatic) {
    event.respondWith(caches.match(event.request).then(function (cached) { return cached || fetch(event.request); }));
  }
});
