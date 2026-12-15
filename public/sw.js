/* Braand service worker — static shell only.
   Private API responses and authenticated pages are NEVER cached: only
   same-origin static assets (brand, fonts, manifest, favicon) and the
   offline fallback for navigations. Push is prepared: a payload is shown
   only if the server ever sends one (PUSH_ENABLED stays OFF by default). */
const CACHE = 'braand-shell-v1';
const SHELL = ['/manifest.webmanifest', '/favicon.svg', '/brand/relais-app-192.png', '/brand/relais-app-512.png', '/brand/apple-touch-icon.png', '/fonts/Manrope.ttf'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (event) => {
  event.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  // API, auth and uploads: network only, never cached (private data).
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return;
  const isStatic = SHELL.includes(url.pathname) || url.pathname.startsWith('/brand/') || url.pathname.startsWith('/fonts/');
  if (isStatic) {
    event.respondWith(caches.match(event.request).then((hit) => hit || fetch(event.request).then((response) => {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(event.request, copy));
      return response;
    })));
    return;
  }
  if (event.request.mode === 'navigate') {
    // Network first; offline, serve the cached shell entry if present.
    event.respondWith(fetch(event.request).catch(() => caches.match('/manifest.webmanifest').then(() => new Response(
      '<!doctype html><html lang="fr"><meta charset="utf-8"><title>Braand — hors ligne</title><body style="font-family:system-ui;padding:2rem"><h1>Vous êtes hors ligne</h1><p>Braand a besoin d’une connexion pour travailler. Réessayez dès que le réseau revient ; vos discussions et fichiers sont conservés sur votre espace.</p></body></html>',
      {headers: {'Content-Type': 'text/html; charset=utf-8'}}))));
  }
});
self.addEventListener('push', (event) => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = {}; }
  const title = typeof payload.title === 'string' && payload.title ? payload.title : 'Braand';
  const body = typeof payload.body === 'string' ? payload.body : '';
  event.waitUntil(self.registration.showNotification(title, {
    body, icon: '/brand/relais-app-192.png', badge: '/brand/relais-app-192.png',
    data: {url: typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/'},
  }));
});
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || '/';
  event.waitUntil(clients.matchAll({type: 'window', includeUncontrolled: true}).then((list) => {
    for (const client of list) { if ('focus' in client) { client.navigate(target); return client.focus(); } }
    return clients.openWindow(target);
  }));
});
