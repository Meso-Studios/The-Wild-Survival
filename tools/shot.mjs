// node tools/shot.mjs <url> <out> [w] [h] [waitExpr] [evalExpr]
import puppeteer from 'puppeteer-core';
const [,, url, out, w = 1200, h = 700, wait = 'window.READY', ev] = process.argv;
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', headless: true, args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--window-size=' + w + ',' + h] });
const p = await b.newPage(); await p.setViewport({ width: +w, height: +h }); const errs = [];
p.on('console', m => { if (['error', 'warn'].includes(m.type()) || m.text().startsWith('LOG')) errs.push(m.type() + ': ' + m.text().slice(0, 1500)); }); p.on('pageerror', e => errs.push('PAGEERR ' + (e.stack || e.message).slice(0, 1200)));
await p.goto(url); try { await p.waitForFunction(wait, { timeout: 170000, polling: 200 }); } catch (e) { errs.push('WAIT ' + e.message); }
if (ev) console.log(JSON.stringify(await p.evaluate(ev)));
await p.screenshot({ path: out }); console.log(errs.slice(0, 25).join('\n')); const inf = await p.evaluate('window.INFO'); if (inf) console.log(inf); await b.close();
