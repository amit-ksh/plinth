// Screenshots of every screen of the demo, in the order a merchant meets them, for the page tour and the video.
//   npm run build -w @app/web && node --experimental-strip-types scripts/tour-shots.ts <out-dir>
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, type Page } from 'playwright-core';
import { serve } from './static-server.ts';

const out = resolve(process.argv[2] ?? 'tour');
mkdirSync(out, { recursive: true });
const { server, url } = await serve(join(import.meta.dirname, '../apps/web/dist'));
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
const page: Page = await browser.newPage({ viewport: { width: 1360, height: 860 }, reducedMotion: 'reduce' });
const snap = (name: string) => page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 78 });
const go = async (hash: string) => {
  await page.evaluate((h) => (location.hash = h), hash);
  await page.waitForTimeout(900);
};

await page.goto(url);
await page.waitForTimeout(1500);
await snap('01-landing');

await page.goto(`${url}app/?demo`);
await page.locator('main h1').first().waitFor();
await page.waitForTimeout(1200);
await snap('02-dashboard');
await go('audit');
await snap('03-at-risk');
await go('product/merino-crew');
await snap('04-product');
await page.locator('#all-fixes').click();
await page.waitForTimeout(500);
await snap('05-fix-sheet');
await page.keyboard.press('Escape');
await page.getByRole('button', { name: 'Add to checklist' }).first().click();
await page.waitForTimeout(500);
await go('checklist');
await snap('06-checklist');
await go('discounts');
await snap('07-discounts');
await go('discounts/:new');
await snap('08-templates');
await page.getByRole('button', { name: /^Start from scratch/ }).click();
await page.getByLabel('Code', { exact: true }).fill('WINTER25');
await page.getByLabel('Percentage', { exact: true }).fill('25');
await page.getByLabel('Applies to').selectOption({ label: 'Outerwear' });
await page.getByLabel('Order discounts').check();
await page.getByLabel('Shipping discounts').check();
await page.waitForTimeout(1200);
await snap('09-live-impact');
await go('calendar/usage');
await page.waitForTimeout(600);
await snap('10-usage');
await go('calendar/schedule');
await snap('11-schedule');
await go('discounts/FLASH10');
await page.getByRole('button', { name: 'End now' }).click();
await page.waitForTimeout(600);
await go('history');
await snap('12-history');
await go('products');
await snap('13-products');
await go('import');
await snap('14-import');
await go('settings');
await snap('15-settings');
await go('agent');
await snap('16-agent');

await browser.close();
server.close();
console.log('saved to', out);
