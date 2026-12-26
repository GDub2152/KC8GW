/* Network-first cache so the site still opens offline. Bump CACHE to force a refresh. */
const CACHE = 'kc8gw-v18-corescope';
const CORE = [
  './', 'index.html', 'netfinder.html', 'weather.html', 'propagation.html', 'liveatc.html', 'adsb.html',
  'dx.html', 'mesh.html', 'corescope.html', 'qrz.html', 'contact.html', 'media.html', 'projects.html', 'shack.html', 'roadmap.html',
  'assets/css/site.css', 'assets/css/corescope.css', 'assets/js/corescope.js', 'assets/js/site.js', 'assets/data/nets.json', 'assets/images/kc8gw-patch.png'
];

self.addEventListener('install', e => e.waitUntil(
  caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting())
));
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())
));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(hit => hit || caches.match('index.html')))
  );
});
