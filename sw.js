// Hierro sin internet. Los archivos se guardan en IndexedDB y no en Cache Storage,
// porque otra app del mismo dominio puede borrar todas las cachés al actualizarse.
// Si cambias algún archivo distinto de index.html, sube este número:
const VERSION = 2;
const FILES = ['index.html', 'manifest.webmanifest', 'grenze-700.woff2', 'barlow-400.woff2', 'barlow-600.woff2', 'barlow-condensed-700.woff2', 'icon-192.png', 'icon-512.png', 'icon-maskable.png', 'apple-touch-icon.png'];
const BASE = new URL('./', self.location).href;

let dbp;
const db = () => dbp ||= new Promise((ok, no) => {
  const r = indexedDB.open('hierro-app', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('f');
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { dbp = null; no(r.error); };
});
const run = async (mode, f) => {
  const t = (await db()).transaction('f', mode), q = f(t.objectStore('f'));
  return new Promise((ok, no) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); });
};
const read = name => run('readonly', s => s.get(name));
async function pull(name) {
  const r = await fetch(BASE + name, { cache: 'no-cache' });
  if (!r.ok || r.redirected) throw new Error(name + ' ' + r.status);
  const o = { b: await r.arrayBuffer(), t: r.headers.get('content-type') || '' };
  await run('readwrite', s => s.put(o, name));
  return o;
}
const reply = o => new Response(o.b, { headers: { 'content-type': o.t } });

self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(Promise.all(FILES.map(pull))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || !u.href.startsWith(BASE)) return;
  let name = (u.origin + u.pathname).slice(BASE.length);
  if (e.request.mode === 'navigate' && name === '') name = 'index.html';
  if (!FILES.includes(name)) return;
  const saved = read(name).catch(() => null);
  // index.html se actualiza en segundo plano: el cambio se ve la próxima vez que abras la app.
  if (name === 'index.html') e.waitUntil(saved.then(o => o && pull(name)).catch(() => {}));
  e.respondWith(saved.then(o => o ? reply(o) : pull(name).then(reply)).catch(() => fetch(e.request)));
});
