// Screenshots of interactive states for design review: node --experimental-strip-types scripts/shots-flow.ts <out-dir>
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from './static-server.ts';

const out = resolve(process.argv[2] ?? 'shots');
mkdirSync(out, { recursive: true });
const { server, url } = await serve(join(import.meta.dirname, '../apps/web/dist'));
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 }, reducedMotion: 'reduce' });
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(`${url}app/?demo`);
await page.locator('main h1').first().waitFor();
const go = async (h: string) => { await page.evaluate((x) => (location.hash = x), h); await page.waitForTimeout(800); };

await go('discounts/:new');
await page.getByRole('button', { name: /^Start from scratch/ }).click();
await page.getByLabel('Code', { exact: true }).fill('WINTER25');
await page.getByLabel('Percentage', { exact: true }).fill('25');
await page.getByLabel('Applies to').selectOption({ label: 'Outerwear' });
await page.getByLabel('Order discounts').check();
await page.getByLabel('Shipping discounts').check();
await page.waitForTimeout(1200);
await page.screenshot({ path: join(out, 'editor-live.png') });

await go(`product/${process.env.PRODUCT ?? 'jacket'}`);
await page.waitForTimeout(800);
await page.screenshot({ path: join(out, 'product.png') });
const all = page.locator('#all-fixes');
if (await all.count()) {
  await all.click();
  await page.waitForTimeout(600);
  await page.screenshot({ path: join(out, 'fix-sheet.png') });
  await page.keyboard.press('Escape');
}
await go('audit');
await page.screenshot({ path: join(out, 'audit.png') });
console.log(errors.length ? errors.join('\n') : 'no errors');
await browser.close();
server.close();
