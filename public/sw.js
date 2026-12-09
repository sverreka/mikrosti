// økad service worker: makes the site installable and usable offline.
// Pages and scripts: network first (so updates show up right away), cached copy when offline.
// Fonts, icons and the login library: cached after the first visit. Supabase requests are never cached.
const CACHE = 'okad-v29';
const SHELL = ['./', './index.html', './privacy.html', './common/style.css', './common/auth.js','./common/gate.js', './common/theme.css', './icon.svg', './icon-192.png', './manifest.webmanifest',
  './se213/', './se213/index.html', './se213/questions-2.js', './se213/questions-3.js', './se213/questions-4.js', './se213/questions-5.js',
  './se213/gen-2.js', './se213/gen-3.js', './se213/gen-4.js', './se213/written-qs.js',
  './org126/', './org126/index.html', './org126/questions.js',
  './be209/', './be209/index.html', './be209/content.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.hostname.endsWith('supabase.co')) return;
  if (req.mode === 'navigate' || (url.origin === location.origin && /\.(html|js|css|webmanifest)$/.test(url.pathname))) {
    e.respondWith(fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); return res; })
      .catch(() => caches.match(req).then(r => r || caches.match('./index.html'))));
    return;
  }
  const cacheable = url.origin === location.origin || /fonts\.(googleapis|gstatic)\.com$/.test(url.hostname) || url.hostname === 'cdn.jsdelivr.net';
  if (!cacheable) return;
  e.respondWith(caches.match(req).then(hit => {
    const net = fetch(req).then(res => { if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); } return res; }).catch(() => hit);
    return hit || net;
  }));
});
