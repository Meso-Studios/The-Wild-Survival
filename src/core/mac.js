// The Mac desktop side: full screen, the Dock app, and the copy kept on disk. Everything still runs in the browser.
import { FILES, url } from './load.js';
import { isMac, isTouch } from './quality.js';
export const mac = !isTouch() && isMac();
const MB = 1048576, STORE = 'tws-files', B = import.meta.env.BASE_URL;
export const inApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const safari = () => /^((?!chrome|chromium|crios|edg|firefox).)*safari/i.test(navigator.userAgent);
let ask = null, onAsk = null; addEventListener('beforeinstallprompt', e => { if (!mac) return; e.preventDefault(); ask = e; onAsk?.(); }); addEventListener('appinstalled', () => { ask = null; onAsk?.(); });
export const app = {
  get can() { return !!ask; }, set watch(f) { onAsk = f; },
  async install() { if (!ask) return false; const e = ask; ask = null; e.prompt(); const r = await e.userChoice; return r.outcome === 'accepted'; },
};
// ---- full screen ----
const D = document, el = D.documentElement;
export const isFull = () => !!(D.fullscreenElement || D.webkitFullscreenElement);
export async function full(on = !isFull()) {
  try { if (on) { await (el.requestFullscreen ? el.requestFullscreen({ navigationUI: 'hide' }) : el.webkitRequestFullscreen?.()); await navigator.keyboard?.lock?.(['Escape']); } // Esc then opens the pause page and does not drop full screen
    else { navigator.keyboard?.unlock?.(); await (D.exitFullscreen ? D.exitFullscreen() : D.webkitExitFullscreen?.()); } } catch {}
  return isFull();
}
// ---- the copy on disk ----
const total = Object.values(FILES).reduce((a, f) => a + f[1], 0);
export const disk = {
  size: Math.round(total / MB), ok: 'caches' in globalThis && total > 0,
  async have() { if (!this.ok) return 0; const c = await caches.open(STORE), k = new Set((await c.keys()).map(r => new URL(r.url).pathname + new URL(r.url).search)); let n = 0; for (const f in FILES) if (k.has(new URL(url(f), location.href).pathname + '?h=' + FILES[f][0])) n += FILES[f][1]; return n / total; },
  // one file after the other, so the game keeps its speed while this runs
  async keep(on) { if (!this.ok || this.run) return; this.run = true; try { await navigator.storage?.persist?.(); const sh = await caches.open('tws-shell'); for (const f of [...await (await fetch(B + 'shell.json')).json(), '']) { const u = new URL(B + f, location.href).href; if (!f || !await sh.match(u)) await sh.add(u); } const c = await caches.open(STORE); let n = 0; for (const f in FILES) { const u = url(f); if (!await c.match(u)) await c.add(u); n += FILES[f][1]; on?.(n / total); } } finally { this.run = false; } },
  async drop() { if (this.ok) await caches.delete(STORE); },
};
// The worker answers from the disk copy first; old versions of files are swept out after a start that went well.
export async function serve() { if (!mac || !import.meta.env.PROD || !('serviceWorker' in navigator)) return; try { await navigator.serviceWorker.register(B + 'sw.js', { scope: B, updateViaCache: 'none' }); const c = await caches.open(STORE), good = new Set(Object.keys(FILES).map(f => FILES[f][0])); for (const r of await c.keys()) { const h = new URL(r.url).searchParams.get('h'); if (h && !good.has(h)) await c.delete(r); } if (inApp()) setTimeout(() => disk.keep().catch(() => {}), 40000); } catch (e) { console.info('no offline copy', e); } }
