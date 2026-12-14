// Kök adres artık oyunun tanıtım sitesi; eski oyun önbelleği kapatıldı.
// Oyun /oyna/ (kendi önbelleğiyle), davetli klasik sürüm /klasik/ adresinde.
// Bu dosya, daha önce kök adreste oyunu açmış cihazlarda eski önbelleği siler ve kendini kaldırır.
// Resim önbelleğine (akvaria-assets) ve /oyna/ önbelleğine dokunulmaz.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => /^akvaria-v\d+$/.test(k)).map(k => caches.delete(k))))
    .then(() => self.registration.unregister())
    .then(() => self.clients.matchAll({ type: "window" }))
    .then(cs => cs.forEach(c => { try { c.navigate(c.url); } catch (e) {} })));
});
