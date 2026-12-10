// Boktipset service worker: app-skalet i cache så att appen startar snabbt och utan nät.
// Höj CACHE vid varje ändring av app-skalet och lägg nya filer i SHELL.
const CACHE = 'bt-v6';
const SHELL = ['./', './index.html', './app.css', './app.js', './config.js', './vendor/supabase-2.45.4.js', './manifest.webmanifest', './icons/icon-192.png'];
const FONTS = /^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });

// Nätet först (nya versioner slår igenom direkt), cachen om nätet inte svarar inom 3,5 s.
function netFirst(req) {
  const net = fetch(req).then(r => { if (r.ok) { const c = r.clone(); caches.open(CACHE).then(ca => ca.put(req, c)); } return r; });
  const cached = () => caches.match(req).then(r => r || (req.mode === 'navigate' ? caches.match('./index.html') : undefined));
  const timeout = new Promise(res => setTimeout(res, 3500)).then(cached);
  return Promise.race([net.catch(cached), timeout.then(r => r || net)]).then(r => r || net).catch(() => cached());
}
function cacheFirst(req) {
  return caches.match(req).then(r => r || fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(ca => ca.put(req, c)); return res; }));
}
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (FONTS.test(req.url)) { e.respondWith(cacheFirst(req)); return; }
  if (url.origin === location.origin) e.respondWith(netFirst(req));
});
