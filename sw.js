const V = "ak-tracker-v27";
const FILES = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png", "./icons/maskable-512.png", "./lib/html2canvas.min.js", "./lib/jspdf.umd.min.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  if (new URL(r.url).hostname.endsWith(".supabase.co")) return; // بيانات قاعدة البيانات ما تتخزنش أبدًا
  if (/\/(customer|cashier|owner|admin|tv)\.html$|\/lib\/(db|games)\.js$/.test(new URL(r.url).pathname)) return;
  if (/\/pager(\/|$)/.test(new URL(r.url).pathname)) return; // موقع AK PAGER
  if (r.mode === "navigate") {
    e.respondWith(fetch(r).then(res => { const c = res.clone(); caches.open(V).then(x => x.put("./index.html", c)); return res; }).catch(() => caches.match("./index.html")));
    return;
  }
  e.respondWith(caches.match(r).then(m => m || fetch(r).then(res => { const c = res.clone(); caches.open(V).then(x => x.put(r, c)); return res; })));
});
