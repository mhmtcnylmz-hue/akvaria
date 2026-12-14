// Eski /lite/ adresinin önbelleği kapatıldı: oyun artık /oyna/ adresinde (kendi önbelleğiyle).
// Bu dosya, daha önce /lite/'ı açmış cihazlarda eski önbelleği siler ve kendini kaldırır.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k.indexOf("akvaria-lite-") === 0).map(k => caches.delete(k))))
    .then(() => self.registration.unregister())
    .then(() => self.clients.matchAll({ type: "window" }))
    .then(cs => cs.forEach(c => { try { c.navigate(c.url); } catch (e) {} })));
});
