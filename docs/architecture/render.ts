// Renders architecture.html to docs/architecture.gif and an MP4 for the demo video, frame by frame.
//   node --experimental-strip-types docs/architecture/render.ts <work-dir>
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const work = resolve(process.argv[2] ?? 'architecture-frames');
const frames = join(work, 'frames');
rmSync(frames, { recursive: true, force: true });
mkdirSync(frames, { recursive: true });
const FPS = 30;
const SECONDS = 15;

const browser = await chromium.launch({ channel: process.platform === 'win32' ? 'msedge' : 'chrome' });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
await page.goto(pathToFileURL(join(import.meta.dirname, 'architecture.html')).href);
await page.evaluate(() => document.fonts.ready);
await page.evaluate(() => document.getAnimations().forEach((a) => a.pause()));
for (let i = 0; i < FPS * SECONDS; i++) {
  await page.evaluate((ms) => document.getAnimations().forEach((a) => (a.currentTime = ms)), (i * 1000) / FPS);
  await page.screenshot({ path: join(frames, `${String(i).padStart(4, '0')}.png`) });
}
await browser.close();

const input = ['-y', '-v', 'error', '-framerate', String(FPS), '-i', join(frames, '%04d.png')];
const mp4 = join(work, 'architecture.mp4');
execFileSync('ffmpeg', [...input, '-vf', 'scale=1920:1080:flags=lanczos', '-c:v', 'libx264', '-crf', '16', '-pix_fmt', 'yuv420p', mp4]);
const gif = resolve(import.meta.dirname, '../architecture.gif');
execFileSync('ffmpeg', [...input, '-vf', 'fps=10,scale=1200:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=sierra2_4a:diff_mode=rectangle', '-loop', '0', gif]);
console.log('saved', gif, 'and', mp4);
