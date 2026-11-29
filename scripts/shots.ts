// Screenshots of every page of the demo, for design review: node --experimental-strip-types scripts/shots.ts <out-dir> [width]
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from './static-server.ts';

const out = resolve(process.argv[2] ?? 'shots');
const width = Number(process.argv[3] ?? 1440);
mkdirSync(out, { recursive: true });
const { server, url } = await serve(join(import.meta.dirname, '../apps/web/dist'));
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
const page = await browser.newPage({ viewport: { width, height: Number(process.env.H ?? 900) }, reducedMotion: 'reduce' });
const pages = (process.env.PAGES ?? 'home,audit,checklist,discounts,discounts/:new,discounts/BOOT20,calendar,history,products,import,settings,agent,product/boots').split(',');
await page.goto(`${url}app/?demo`);
await page.locator('main h1').first().waitFor();
for (const p of pages) {
  await page.evaluate((h) => (location.hash = h), p);
  await page.waitForTimeout(900);
  await page.screenshot({ path: join(out, `${p.replace(/[/:]/g, '_')}.png`), fullPage: true });
}
await page.goto(url);
await page.waitForTimeout(1500);
await page.screenshot({ path: join(out, 'landing.png'), fullPage: false });
await browser.close();
server.close();
console.log('saved to', out);
