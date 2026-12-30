// Guarda só a "casca" do app para abrir rápido. Preços e notícias nunca vêm do cache.
const C = 'dt-15', F = ['./', 'estilo.css', 'graficos.lib.js', 'motor.js', 'leitura.js', 'indicacao.js', 'estrategias.js', 'calibragem.json', 'ranking.json', 'adaptativo.json', 'conta.js', 'mercados.js', 'piloto.js', 'profissional.js', 'rapido.js', 'rapido.json', 'profissional.json', 'app.js', 'backtest.json', 'manifest.json', 'icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(F)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== C).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (u.origin !== location.origin || /(noticias|ibov)\.json$/.test(u.pathname) || e.request.method !== 'GET') return;
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(C).then(c => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request)));
});
self.addEventListener('notificationclick', e => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window' }).then(c => c[0] ? c[0].focus() : self.clients.openWindow('./'))); });
