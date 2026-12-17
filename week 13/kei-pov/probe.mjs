// Debug helper: load the page headless and print the result of a JS expression at given video times.
//   node probe.mjs "<expression using v>" 5.0,5.08
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import { startServer } from './server.mjs';
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe'].find((p) => fs.existsSync(p));
const [expr, times] = process.argv.slice(2);
const server = await startServer(0);
const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl'], defaultViewport: { width: 1080, height: 1920 } });
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`http://127.0.0.1:${server.address().port}/?render=1`, { waitUntil: 'load' });
await page.waitForFunction('window.__ready === true || window.__error', { timeout: 300000 });
for (const t of times.split(',').map(Number)) {
  const r = await page.evaluate((t, expr) => { window.renderFrame(t); const v = t; const D = window.__dbg; return JSON.stringify(eval(expr)); }, t, expr);
  console.log(t, r);
}
await browser.close(); server.close();
