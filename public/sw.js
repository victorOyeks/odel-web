// ODeL service worker. B0: keeps a copy of the offline page and shows it when a page cannot load.
// B5: the exam hall (/exam-hall) must open again on a centre computer that lost the internet (a reload or a power cut
// mid-exam): its page and the app's static files are kept as they load and served from here when the network fails.
// The answers themselves live in the page's IndexedDB, not here.
const CACHE = "odel-offline-v1";
const HALL = "odel-hall-v1";
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" })))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE && k !== HALL).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const isHall = (url) => url.pathname === "/exam-hall";
const isStatic = (url) => url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/fonts/") || url.pathname.startsWith("/pwa-icon/");

/** Network first; a good answer is kept; no network → the kept copy (the hall page matches whatever its query). */
function networkThenCache(req, anyQuery) {
  return fetch(req)
    .then((res) => {
      if (res && res.ok) {
        const copy = res.clone();
        caches.open(HALL).then((c) => c.put(req, copy));
      }
      return res;
    })
    .catch(() => caches.open(HALL).then((c) => c.match(req, { ignoreSearch: !!anyQuery })));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === "navigate") {
    if (isHall(url)) {
      event.respondWith(networkThenCache(req, true).then((res) => res || caches.open(CACHE).then((c) => c.match(OFFLINE_URL)).then((r) => r || Response.error())));
      return;
    }
    event.respondWith(fetch(req).catch(() => caches.open(CACHE).then((cache) => cache.match(OFFLINE_URL)).then((res) => res || Response.error())));
    return;
  }
  // Static files (hashed, never change): served from the kept copy when the network fails, so a reloaded hall still runs.
  if (isStatic(url)) event.respondWith(networkThenCache(req, false).then((res) => res || Response.error()));
});
