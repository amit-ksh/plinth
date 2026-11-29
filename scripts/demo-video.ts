// Records the demo video: a scripted run of the live app, timed to narration, mixed with ffmpeg.
//   node --experimental-strip-types scripts/demo-video.ts <out-dir> [--env <file with ELEVENLABS_API_KEY=…>] [--voice <voice id>]
// Without a key it records a silent cut, timing each scene from the length of its narration.
// The agent scene shows real MCP tool calls made by this script against the tab's own agent link.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { chromium, type Locator, type Page } from 'playwright-core';

const args = process.argv.slice(2);
const out = resolve(args[0] ?? 'demo-video');
const flag = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const BASE = process.env.PLINTH_URL ?? 'https://plinth.amit-ksh.workers.dev';
mkdirSync(join(out, 'audio'), { recursive: true });

const key = (() => {
  const file = flag('--env');
  if (!file) return process.env.ELEVENLABS_API_KEY;
  const line = readFileSync(file, 'utf8').split(/\r?\n/).find((l) => l.startsWith('ELEVENLABS_API_KEY='));
  return line?.slice('ELEVENLABS_API_KEY='.length).trim();
})();
const VOICE = flag('--voice') ?? process.env.ELEVENLABS_VOICE ?? 'JBFqnCBsd6RMkjVDRZzb';

const SCENES = [
  { id: 'intro', text: 'Every discount in a Shopify store looks fine on its own. Together, they can sell a product below cost. This is Plinth.' },
  { id: 'dashboard', text: 'Plinth checks every stack of discounts that can apply at the same time. On this demo store, thirteen products lose money today, and Friday’s Black Friday sale adds twenty-three more.' },
  { id: 'receipt', text: 'Here is the biggest loss. Three discounts stack, and the ski jacket sells sixty-seven dollars below cost. Plinth shows why each pair can combine, and the exact Relate query behind it.' },
  { id: 'relate', text: 'Relate is the core. Products, collections and discounts load into an embedded Relate graph, and Cypher derives a combines-with edge for every pair that can stack, with the reason on the edge. Every stack is a fully connected group, so a second query grows those cliques from the discounts that reach each product. The same graph runs as WebAssembly in your browser, natively for agents, and on disk.' },
  { id: 'fixes', text: 'Every fix is ranked: what it changes, what it breaks, and how many other products it fixes, with a preview before anything changes.' },
  { id: 'impact', text: 'Creating a discount shows its impact as you type. Twenty-five percent on outerwear, allowed to combine with order codes, already sells eight jackets below cost.' },
  { id: 'usage', text: 'Usage shows which codes are used, and where money was lost.' },
  { id: 'agent', text: 'Your AI agent can use Plinth too. Turn on the link, and one command adds it to Claude Code or Codex. Questions are answered in your open Plinth tab, so costs never leave your browser, and a fix is applied only after you say yes.' },
  { id: 'close', text: 'Connect a real Shopify store, and every change is checked before it reaches Shopify. The math matches a real Shopify checkout on thirteen of thirteen carts. Plinth: check your next sale before your customers do.' },
] as const;

/** Narration for each scene: an ElevenLabs mp3 and its length, or an estimate when there is no key. */
async function narrate(): Promise<Record<string, { file: string | null; seconds: number }>> {
  const result: Record<string, { file: string | null; seconds: number }> = {};
  for (const scene of SCENES) {
    if (!key) {
      result[scene.id] = { file: null, seconds: scene.text.split(/\s+/).length / 2.5 };
      continue;
    }
    const file = join(out, 'audio', `${scene.id}.mp3`);
    if (!existsSync(file)) {
      const res = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': key, 'Content-Type': 'application/json', Accept: 'audio/mpeg' },
        body: JSON.stringify({ text: scene.text, model_id: 'eleven_multilingual_v2', voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0.15 } }),
      });
      if (!res.ok) throw new Error(`ElevenLabs ${res.status}: ${(await res.text()).slice(0, 200)}`);
      writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    }
    const seconds = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file]).toString().trim());
    result[scene.id] = { file, seconds };
  }
  return result;
}

const voice = await narrate();
console.log('narration', Object.fromEntries(Object.entries(voice).map(([k, v]) => [k, v.seconds.toFixed(1)])));

const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
const context = await browser.newContext({
  viewport: { width: 1600, height: 900 },
  deviceScaleFactor: 1,
  permissions: ['clipboard-read', 'clipboard-write'],
});
const page: Page = await context.newPage();
// Frames from the browser's screencast, each with its time, assembled by ffmpeg afterwards.
mkdirSync(join(out, 'frames'), { recursive: true });
const frames: { file: string; at: number }[] = [];
const cdp = await context.newCDPSession(page);
cdp.on('Page.screencastFrame', async ({ data, sessionId, metadata }) => {
  const file = join(out, 'frames', `${String(frames.length).padStart(6, '0')}.jpg`);
  writeFileSync(file, Buffer.from(data, 'base64'));
  // Arrival time, on the same clock as the scene starts.
  frames.push({ file, at: Date.now() });
  void metadata;
  await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {});
});
await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 92, maxWidth: 1600, maxHeight: 900, everyNthFrame: 1 });
const t0 = Date.now();
const starts: Record<string, number> = {};

/** A visible pointer, since the recording has none. */
async function cursor() {
  await page.evaluate(() => {
    if (document.getElementById('demo-cursor')) return;
    const el = document.createElement('div');
    el.id = 'demo-cursor';
    el.style.cssText = 'position:fixed;left:800px;top:450px;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;background:rgba(16,38,30,.85);box-shadow:0 0 0 4px rgba(207,227,214,.9);z-index:2147483647;pointer-events:none;transition:left .45s cubic-bezier(.3,.7,.2,1),top .45s cubic-bezier(.3,.7,.2,1),transform .15s';
    document.body.appendChild(el);
  });
}
async function point(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const box = (await target.boundingBox())!;
  await cursor();
  await page.evaluate(({ x, y }) => {
    const el = document.getElementById('demo-cursor')!;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await page.waitForTimeout(520);
}
async function click(target: Locator) {
  await point(target);
  await page.evaluate(() => { document.getElementById('demo-cursor')!.style.transform = 'scale(.7)'; });
  await target.click();
  await page.waitForTimeout(150);
  await page.evaluate(() => { const el = document.getElementById('demo-cursor'); if (el) el.style.transform = ''; });
}
async function smoothScroll(selector: string, y: number) {
  await page.evaluate(({ selector, y }) => document.querySelector(selector)?.scrollTo({ top: y, behavior: 'smooth' }), { selector, y });
  await page.waitForTimeout(900);
}
async function go(hash: string) {
  await page.evaluate((h) => (location.hash = h), hash);
  await page.waitForTimeout(700);
  await cursor();
}

/** Runs a scene's actions, then holds until its narration has finished. */
async function scene(id: (typeof SCENES)[number]['id'], work: () => Promise<void>) {
  starts[id] = (Date.now() - t0) / 1000;
  const until = Date.now() + voice[id].seconds * 1000 + 500;
  await work();
  const left = until - Date.now();
  if (left > 0) await page.waitForTimeout(left);
  else console.warn(`scene ${id} ran ${(-left / 1000).toFixed(1)}s past its narration`);
}

// A terminal panel for the agent scene, filled with the real tool calls and answers.
async function terminal(lines: string[]) {
  await page.evaluate((lines) => {
    let el = document.getElementById('demo-term');
    if (!el) {
      el = document.createElement('div');
      el.id = 'demo-term';
      el.style.cssText = 'position:fixed;right:32px;bottom:32px;width:760px;max-height:520px;overflow:hidden;padding:22px 26px;border-radius:14px;background:#0f1a16;color:#d8e8df;font:15px/1.55 Consolas,monospace;box-shadow:0 30px 80px -20px rgba(0,0,0,.6);z-index:2147483646;white-space:pre-wrap';
      document.body.appendChild(el);
    }
    el.textContent = lines.join('\n');
  }, lines);
}

// The run.
await page.goto(BASE);
await page.waitForTimeout(400);

await scene('intro', async () => {
  await page.waitForTimeout(2500);
  await cursor();
  await point(page.getByRole('link', { name: /Try|Open the app|demo/i }).first());
});

await scene('dashboard', async () => {
  await page.goto(`${BASE}/app/?demo`);
  await page.locator('main h1').first().waitFor();
  await page.locator('.setup button[aria-label="Hide getting started"]').click().catch(() => {});
  await cursor();
  await page.waitForTimeout(1200);
  await point(page.locator('main h1').first());
  await point(page.locator('.answer').first());
  await point(page.locator('.answer').nth(1));
  await smoothScroll('.main-panel', 420);
});

await scene('receipt', async () => {
  await smoothScroll('.main-panel', 0);
  await click(page.getByRole('link', { name: 'Fix the biggest loss' }));
  await page.locator('.receipt').waitFor();
  await page.waitForTimeout(1500);
  await point(page.locator('.receipt'));
  await click(page.getByText('Why can these be used together?'));
  await page.waitForTimeout(900);
  await click(page.getByText('Show the Relate query'));
  await page.locator('details[open] pre').last().scrollIntoViewIfNeeded();
  await page.waitForTimeout(1200);
});

await scene('relate', async () => {
  // The architecture animation, played in the same tab so the recording is one take.
  await page.goto(pathToFileURL(resolve(import.meta.dirname, '../docs/architecture/architecture.html')).href);
  await page.evaluate(() => document.fonts.ready);
});

await scene('fixes', async () => {
  await page.goto(`${BASE}/app/?demo#product/merino-crew`);
  await page.locator('main h1').first().waitFor();
  await cursor();
  await page.locator('#all-fixes').waitFor();
  await page.locator('.fix-card').scrollIntoViewIfNeeded();
  await click(page.locator('#all-fixes'));
  await page.waitForTimeout(1000);
  await click(page.locator('dialog.sheet .fix-option summary').nth(1));
  await page.waitForTimeout(1200);
  await click(page.locator('dialog.sheet .fix-option').nth(1).getByRole('button', { name: 'Preview' }));
  await page.waitForTimeout(1500);
});

await scene('impact', async () => {
  await go('discounts/:new');
  await click(page.getByRole('button', { name: /^Start from scratch/ }));
  const code = page.getByLabel('Code', { exact: true });
  await click(code);
  await code.pressSequentially('WINTER25', { delay: 40 });
  const pct = page.getByLabel('Percentage', { exact: true });
  await click(pct);
  await pct.pressSequentially('25', { delay: 60 });
  await point(page.getByLabel('Applies to'));
  await page.getByLabel('Applies to').selectOption({ label: 'Outerwear' });
  await click(page.getByLabel('Order discounts'));
  await page.waitForTimeout(800);
  await point(page.locator('.impact'));
});

await scene('usage', async () => {
  await go('calendar/usage');
  await page.waitForTimeout(800);
  await click(page.getByRole('button', { name: 'Last 30 days' }).or(page.getByRole('button', { name: '30 days' })).first()).catch(() => {});
  await smoothScroll('.main-panel', 520);
  await page.waitForTimeout(800);
});

await scene('agent', async () => {
  await go('agent');
  await smoothScroll('.main-panel', 0);
  await click(page.getByRole('button', { name: 'Turn on' }));
  await page.getByText('On. Keep this tab open').waitFor({ timeout: 20000 });
  const command = (await page.getByLabel('Command for Claude Code').textContent())!.trim();
  await point(page.getByRole('button', { name: 'Copy' }).first());
  const url = command.split(' ').pop()!;
  const shown = command.replace(/\/api\/mcp\/\S+$/, '/api/mcp/<your-link>');
  const lines = ['$ ' + shown, '✓ Added HTTP MCP server plinth', '', '> What sells below cost, and what should I fix first?', ''];
  await terminal(lines);
  const client = new Client({ name: 'demo', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url)));
  const call = async (name: string, a: Record<string, unknown>) => JSON.parse(((await client.callTool({ name, arguments: a })).content as { text: string }[])[0].text);
  const audit = await call('audit_store', { limit: 3 });
  lines.push(`  plinth · audit_store → ${audit.counts.leak} products can sell below cost`);
  for (const l of audit.leaks) lines.push(`    ${l.title}: loses ${l.loses} (${l.stack.join(' + ')})`);
  await terminal(lines);
  await page.waitForTimeout(1800);
  const ex = await call('explain_leak', { product: audit.leaks[0].id });
  const fix = ex.fixes[0];
  lines.push('', `  plinth · explain_leak → recommended: ${fix.changes[0].title}`, `    also fixes ${fix.closes.length - 1} other products, breaks ${fix.profitableStacksBroken}`, '', '> Yes, apply it.', '');
  await terminal(lines);
  await page.waitForTimeout(1800);
  const applied = await call('apply_fix', { product: audit.leaks[0].id, fixId: fix.fixId, confirmed: true });
  lines.push(`  plinth · apply_fix → ${audit.leaks[0].title} is now ${applied.stateAfter === 'clear_in_model' ? 'above cost' : applied.stateAfter}`);
  await terminal(lines);
  await client.close();
  await page.waitForTimeout(1500);
});

await scene('close', async () => {
  await page.evaluate(() => document.getElementById('demo-term')?.remove());
  await page.getByRole('button', { name: 'Turn off' }).click().catch(() => {});
  await go('import');
  await point(page.getByRole('button', { name: /Connect Shopify/ }));
  await page.waitForTimeout(1500);
  await go('home');
  await page.waitForTimeout(1500);
});
// A short hold after the last line, so the video doesn't cut off the final word.
await page.waitForTimeout(1800);

const total = (Date.now() - t0) / 1000;
await cdp.send('Page.stopScreencast').catch(() => {});
await context.close();
await browser.close();

// Frames to a constant-rate video: each frame lasts until the next one, the first from the start of the run.
const list = join(out, 'frames.txt');
const first = frames[0].at;
const offset = (first - t0) / 1000;
const lines = frames.map((f, i) => {
  const next = i + 1 < frames.length ? frames[i + 1].at : t0 + total * 1000;
  const start = i === 0 ? t0 : f.at;
  return `file '${f.file.replace(/\\/g, '/')}'\nduration ${Math.max(0.001, (next - start) / 1000).toFixed(3)}`;
});
writeFileSync(list, `${lines.join('\n')}\nfile '${frames[frames.length - 1].file.replace(/\\/g, '/')}'\n`);
const raw = join(out, 'raw.mp4');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', 'fps=30,scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-pix_fmt', 'yuv420p', raw]);
console.log(`frames ${frames.length}, first at +${offset.toFixed(2)}s`);

// Mix: the video plus each narration clip at its scene's start.
const video = join(out, 'plinth-demo.mp4');
const clips = SCENES.filter((s) => voice[s.id].file);
const inputs = ['-i', raw, ...clips.flatMap((s) => ['-i', voice[s.id].file!])];
const filter = clips.length
  ? clips.map((s, i) => `[${i + 1}:a]adelay=${Math.round((starts[s.id] + 0.25) * 1000)}:all=1[a${i}]`).join(';') + `;${clips.map((_, i) => `[a${i}]`).join('')}amix=inputs=${clips.length}:normalize=0,loudnorm=I=-16:TP=-1.5:LRA=11,apad[aout]`
  : '';
execFileSync('ffmpeg', ['-y', '-v', 'error', ...inputs,
  ...(clips.length ? ['-filter_complex', filter, '-map', '0:v', '-map', '[aout]', '-c:a', 'aac', '-b:a', '160k', '-shortest'] : ['-an']),
  '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-t', String(total.toFixed(2)), video]);
writeFileSync(join(out, 'scenes.json'), JSON.stringify({ starts, total, voice: VOICE }, null, 2));
console.log(`saved ${video} (${total.toFixed(1)}s)`);
