// Renders the Plinth mark to a 1024px PNG for `npm run icons -w @app/desktop`.
import { chromium } from 'playwright-core';
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="1024" height="1024"><rect width="32" height="32" rx="7" fill="#02251a"/><g transform="translate(6 6)" fill="#f8eee5"><path d="M6 2h5.5a4.25 4.25 0 0 1 0 8.5H9V12H6Z M9 4.75v3h2.5a1.5 1.5 0 0 0 0-3Z" fill-rule="evenodd"/><rect x="4.25" y="13" width="11.5" height="2.25" rx=".9"/><rect x="2.25" y="16" width="15.5" height="2.25" rx=".9"/></g></svg>`;
const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
const page = await browser.newPage({ viewport: { width: 1024, height: 1024 } });
await page.setContent(`<html><body style="margin:0;background:transparent">${svg}</body></html>`);
await page.locator('svg').screenshot({ path: new URL('./icon.png', import.meta.url).pathname.replace(/^\/([A-Z]:)/, '$1'), omitBackground: true });
await browser.close();
