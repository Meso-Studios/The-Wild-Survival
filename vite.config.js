import { defineConfig } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
// name -> [fingerprint, bytes] of every file the game loads by itself. Empty while developing.
const walk = (d, p = '') => readdirSync(join(d, p), { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(d, p + e.name + '/') : [p + e.name]);
const files = () => { let build = false; return { name: 'files', configResolved(c) { build = c.command === 'build'; }, resolveId: i => i === 'virtual:files' ? '\0files' : null, load(i) { if (i !== '\0files') return null; const o = {}; if (build) for (const f of walk('public')) if (/^(animals|geo|music|tex)\//.test(f)) o[f] = [createHash('sha1').update(readFileSync('public/' + f)).digest('hex').slice(0, 8), statSync('public/' + f).size]; return 'export const FILES = ' + JSON.stringify(o); }, generateBundle(_, b) { this.emitFile({ type: 'asset', fileName: 'shell.json', source: JSON.stringify([...Object.keys(b).filter(f => f.startsWith('assets/')), ...walk('public').filter(f => !/^(animals|geo|music|tex)\//.test(f) && !/^(sw\.js|cover\.jpg)$/.test(f))]) }); } }; };
export default defineConfig({ base: './', plugins: [files()], worker: { format: 'es' }, build: { target: 'es2022', chunkSizeWarningLimit: 3000 }, server: { port: 5173, host: '127.0.0.1', fs: { allow: ['/home/claude'] } } });
