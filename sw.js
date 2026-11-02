// Service worker do MapTec: funciona sem sinal (telhado, roça) com a última lista baixada.
const VERSAO = 'maptec-v3';
const ARQUIVOS = ['/', '/index.html', '/config.js', '/mapa-brasil.svg', '/icon.svg', '/manifest.webmanifest', '/privacidade.html', '/empresas.json'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const lista = url.pathname.endsWith('/rest/v1/maptec_fabricantes');
  if (url.origin !== location.origin && !lista) return;
  if (url.pathname.startsWith('/admin')) return;
  // Rede primeiro; sem rede, usa o que estiver guardado
  e.respondWith(fetch(req).then(res => {
    if (res.ok) { const copia = res.clone(); caches.open(VERSAO).then(c => c.put(req, copia)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch: !lista }).then(r => r || caches.match('/index.html'))));
});
