import wasmUrl from '@relate/relate-wasm/relate_bg.wasm?url';
import { createSlots } from '../../../packages/core/src/slots.ts';
import type { Driver } from '../../../packages/core/src/types.ts';
import { InputError } from '../../../packages/core/src/validate.ts';
import { DEMO_REACH, demoStore } from '../../../packages/core/src/demo.ts';
import { openWasm } from '../../../packages/core/src/wasm.ts';
import { Workspace, type Persistence, type Saved } from '../../../packages/core/src/workspace.ts';
import { METHODS, type Method, type Reply, type Request } from './protocol.ts';

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const open = (uri?: string) => openWasm({ wasm: new URL(wasmUrl, self.location.href), uri });

async function connect(params: URLSearchParams): Promise<Persistence> {
  const scratch = await open();
  const inMemory = async (saved: Saved) => createSlots([await open(), await open()], scratch, saved);

  if (params.has('demo')) return inMemory('memory');
  if (!navigator.storage?.getDirectory) return inMemory('unavailable');

  // On a reload the previous worker can hold the lock for a moment.
  let first: Driver | undefined;
  for (let attempt = 0; ; attempt++) {
    try {
      // Kept between attempts: this worker would otherwise block itself.
      first ??= await open('opfs://audit-a');
      const second = await open('opfs://audit-b');
      return createSlots([first, second], scratch, 'device');
    } catch (error) {
      const locked = /locked/i.test(String(error));
      if (!locked) return inMemory('unavailable');
      if (attempt >= 6) return inMemory('locked');
      await wait(250);
    }
  }
}

// The page sends its query string first: a worker's own location is its script, not the page.
let start!: (search: string) => void;
const ready = new Promise<string>((resolve) => (start = resolve)).then(async (search) => {
  const params = new URLSearchParams(search);
  const persistence = await connect(params);
  // `?seed=test` starts from the small test store the end-to-end checks are written against.
  return params.get('seed') === 'test' ? new Workspace(persistence) : new Workspace(persistence, Date.now, demoStore, DEMO_REACH);
});
// Reported on the first call instead of as an unhandled rejection.
ready.catch(() => {});

self.onmessage = async ({ data }: MessageEvent<Request | { init: string }>) => {
  if ('init' in data) {
    start(data.init);
    return;
  }
  let reply: Reply;
  try {
    if (!METHODS.includes(data.method)) throw new Error(`Unknown method ${data.method}`);
    const workspace = await ready;
    const run = workspace[data.method as Method] as (...args: unknown[]) => unknown;
    reply = { id: data.id, ok: true, value: run.apply(workspace, data.args) };
  } catch (error) {
    reply = {
      id: data.id,
      ok: false,
      issues: error instanceof InputError ? error.issues : null,
      message: error instanceof Error ? error.message : String(error),
    };
  }
  self.postMessage(reply);
};
