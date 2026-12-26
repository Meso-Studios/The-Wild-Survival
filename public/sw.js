// Keeps the game on the disk of the Mac, so the Dock app starts fast and works with no net.
// Files with ?h=fingerprint, and Vite's own hashed files, never change: disk first. All else: net first, disk if there is no net.
const STORE = 'tws-files', SHELL = 'tws-shell';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url), base = new URL(self.registration.scope);
  if (r.method !== 'GET' || u.origin !== base.origin || !u.pathname.startsWith(base.pathname) || r.headers.has('range')) return;
  const p = u.pathname.slice(base.pathname.length);
  if (u.searchParams.has('h')) e.respondWith(first(STORE, r));
  else if (p.startsWith('assets/')) e.respondWith(first(SHELL, r));
  else e.respondWith(net(r, r.mode === 'navigate' ? new Request(base.href) : r));
});
async function first(name, r) { const c = await caches.open(name), hit = await c.match(r.url); if (hit) return hit; const a = await fetch(r); if (a.status === 200) { const k = a.clone(); c.put(r.url, k).catch(() => {}); } return a; }
async function net(r, key) { const c = await caches.open(SHELL); try { const a = await fetch(r); if (a.status === 200) { c.put(key, a.clone()).catch(() => {}); if (r.mode === 'navigate') sweep(c, a.clone()); } return a; } catch (x) { const hit = await c.match(key); if (hit) return hit; throw x; } }
// a new page names its new script files: drop script files of older versions, but only after the new main script is stored
async function sweep(c, a) { const t = await a.text(), m = t.match(/assets\/[\w.-]+\.js/); if (!m) return; const main = new URL(m[0], self.registration.scope).href; if (await c.match(main)) return; for (const k of await c.keys()) if (new URL(k.url).pathname.includes('/assets/')) await c.delete(k); }
