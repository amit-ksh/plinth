// Prints the demo store's audit, usage and a draft's reach: node --experimental-strip-types scripts/demo-check.ts
import { DEMO_REACH, demoStore } from '../packages/core/src/demo.ts';
import { openNative } from '../packages/core/src/native.ts';
import { createSlots } from '../packages/core/src/slots.ts';
import { Workspace } from '../packages/core/src/workspace.ts';

const ws = new Workspace(createSlots([await openNative(':memory:'), await openNative(':memory:')], await openNative(':memory:'), 'memory'), Date.now, demoStore, DEMO_REACH);
const snap = ws.snapshot();
console.log('counts', snap.audit.counts);
for (const v of snap.audit.variants.filter((v) => v.state === 'leak')) console.log(' leak', v.title, v.worst!.stack.join('+'), (v.worst!.cost - v.worst!.net) / 100);
const t0 = performance.now();
const u = ws.usage({ days: 30 });
console.log('usage ms', Math.round(performance.now() - t0), u.totals, 'prev', u.previous);
console.log('top', u.discounts.slice(0, 6).map((d) => `${d.id}:${d.uses} lost ${d.lost / 100}`).join(', '));
console.log('losses', u.losses.slice(0, 6).map((l) => `${l.title} ${l.stack.join('+')} x${l.orders} $${l.lost / 100}`).join(' | '));
const cal = ws.calendar(42);
console.log('calendar segments', cal.segments.map((s) => `${new Date(s.start).toDateString()} ${s.leaks.length}`).join(' | '));
const c = ws.checkDiscount({ ...snap.store.discounts[0], starts: null, ends: null, id: 'TRY15', title: 'try', bps: 1500, collections: ['footwear'], combinesWith: ['order', 'shipping'] });
console.log('reach', c.affected.length, c.affected.slice(0, 3).map((a) => `${a.title} ${a.state} ${a.outcome.stack.join('+')}`), c.stacksWith);
for (const v of snap.audit.variants.filter((v) => v.state === 'leak')) console.log('fixes', v.id, ws.product(v.id).fixes.length);
process.exit(0);
