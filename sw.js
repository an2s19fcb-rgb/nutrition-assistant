const C = 'na-v7';
const FILES = ['./', 'index.html', 'styles.css', 'calc.js', 'smart.js', 'modules.js', 'mealplan.js', 'products.js', 'report.js', 'vendor/jspdf.umd.min.js', 'vendor/html2canvas-pro.min.js', 'vendor/xlsx.mini.min.js', 'i18n.js', 'store.js', 'app.js', 'icon.svg', 'icon-192.png', 'manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(C).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  // network first so updates arrive; cache as offline fallback
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request)));
});
