// Verkko ensin, välimuisti varalla: päivitykset näkyvät heti, ja sivu aukeaa myös ilman verkkoa.
const CACHE = 'pianokoulu-v1';

self.addEventListener('install', (e) => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  // Pianonäytteet tallentaa audio.js omaan välimuistiinsa, joten niitä ei kopioida tänne.
  if (url.pathname.includes('/audio/piano/')) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
