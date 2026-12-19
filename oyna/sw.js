// Akvaria çevrimdışı önbellek (kapsam: /oyna/). Sürüm değişince eski önbellek silinir.
const V = "akvaria-oyna-v10";
// Resim ve ses dosyaları ana oyunla ortak önbellekte (içerik özetiyle adlandırılır, değişmez)
const A = "akvaria-assets";
const CORE = ["./", "./manifest.webmanifest", "../oyun.html"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => (k.indexOf("akvaria-oyna-") === 0 || k.indexOf("akvaria-lite-") === 0) && k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return;
  const u = new URL(r.url);
  if (u.origin !== self.location.origin) return;
  if (u.pathname.includes("/deneme/")) return;
  if (u.pathname.includes("/a/")) {
    e.respondWith(caches.open(A).then(c => c.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok) c.put(r, res.clone()); return res; }))));
    return;
  }
  // Sayfalar (Lite kabuğu ve içine yüklenen ana sayfa): önce ağ, ağ yoksa önbellek
  // (kayıt anahtarında sorgu kısmı atılır: her açılışta yeni bir kopya birikmesin)
  if (r.mode === "navigate" || u.pathname.endsWith("/") || u.pathname.endsWith(".html")) {
    const key = r.mode === "navigate" ? "./" : u.origin + u.pathname;
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(key, cp)); } return res; }).catch(() => caches.match(key, { ignoreSearch: true })));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok || res.type === "opaque") { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
});
