// Guarda la app en el iPhone para que abra sin internet. Los datos no pasan por aquí: están en localStorage.
const VERSION = '9806163c3c7e';   // la pone publicar.mjs: al cambiar, se descarga todo junto y se reemplaza lo anterior
const FILES = ['./', 'app.js', 'buzon.js', 'calc.js', 'demo.js', 'estilo.css', 'icono-180.png', 'icono-512.png', 'manifest.webmanifest'];
const NAME = `partner-${VERSION}`;

self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME)
  .then((cache) => cache.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((names) => Promise.all(names.filter((n) => n.startsWith('partner-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;   // el buzón va directo a la red
  e.respondWith(caches.open(NAME).then((cache) => cache.match(e.request, { ignoreSearch: true })).then((hit) => hit || fetch(e.request)));
});
