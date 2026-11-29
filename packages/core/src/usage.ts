import { netRevenue } from './money.ts';
import type { Discount, StoreInput, Variant } from './types.ts';

// Discount usage over time. The demo store has no orders, so it gets a simulated order log: shoppers pick
// products and the codes they know, the stacking rules decide which codes go together, and each order is priced
// with the same arithmetic as the audit. The numbers are labelled as demo data wherever they appear.

const DAY = 86_400_000;
export const USAGE_HISTORY_DAYS = 180;
export const USAGE_RANGES = [7, 30, 90] as const;

export interface Order {
  day: number;
  product: string;
  qty: number;
  stack: string[];
  /** List price times quantity. */
  list: number;
  net: number;
  cost: number | null;
}

export interface UsageFilter {
  days: number;
  discount?: string | null;
  collection?: string | null;
}

export interface UsageTotals {
  orders: number;
  /** Orders that used at least one discount. */
  discounted: number;
  sales: number;
  /** List price minus what was kept, including shipping paid for free-shipping orders. */
  given: number;
  /** Money lost on orders that sold below cost. */
  lost: number;
  lossOrders: number;
}

export interface UsageDay extends UsageTotals {
  start: number;
}

export interface UsageDiscount {
  id: string;
  title: string;
  uses: number;
  sales: number;
  given: number;
  lost: number;
  lossOrders: number;
}

export interface UsageLoss {
  product: string;
  title: string;
  image?: string;
  stack: string[];
  orders: number;
  lost: number;
}

export interface Usage {
  source: 'demo' | 'none';
  start: number;
  end: number;
  days: UsageDay[];
  totals: UsageTotals;
  /** The same length of time just before, for comparison. */
  previous: UsageTotals;
  discounts: UsageDiscount[];
  losses: UsageLoss[];
}

const midnight = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const shiftDays = (t: number, days: number) => {
  const d = new Date(t);
  d.setDate(d.getDate() + days);
  return d.getTime();
};

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

function random(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const applies = (d: Discount, v: Variant) =>
  d.allVariants || d.variants.includes(v.id) || d.collections.some((c) => v.collections.includes(c));
const liveAt = (d: Discount, t: number) => d.supported && (d.starts === null || d.starts <= t) && (d.ends === null || d.ends > t);

/**
 * A deterministic order log for the last `days` days. `pairs` holds the keys of discount pairs that combine
 * (lower ID first), which is what the graph's COMBINES_WITH edges record.
 */
export function simulateOrders(
  store: StoreInput, pairs: ReadonlySet<string>, shippingCost: number, maxQty: number, now: number,
  { days = USAGE_HISTORY_DAYS, reach: known = {} }: { days?: number; reach?: Record<string, number> } = {},
): Order[] {
  const rand = random(hash(store.variants.map((v) => v.id).join() + store.discounts.map((d) => d.id).join()));
  const combines = (a: string, b: string) => pairs.has(a < b ? `${a}|${b}` : `${b}|${a}`);
  // Cheaper products sell more often, with some products simply more popular.
  const weights = store.variants.map((v) => (0.4 + rand()) / Math.sqrt(Math.max(v.price, 100)));
  const total = weights.reduce((a, b) => a + b, 0);
  const pick = () => {
    let r = rand() * total;
    for (let i = 0; i < weights.length; i++) if ((r -= weights[i]) <= 0) return store.variants[i];
    return store.variants.at(-1)!;
  };
  // How likely a shopper is to know and enter each code, unless the caller says.
  const reach = new Map(store.discounts.map((d) => [d.id, known[d.id] ?? (d.class === 'shipping' ? 0.55 : (d.class === 'order' ? 0.2 : 0.08) + (hash(d.id) % 1000) / 1000 * 0.25)]));

  const orders: Order[] = [];
  const today = midnight(now);
  for (let i = days - 1; i >= 0; i--) {
    const day = shiftDays(today, -i);
    const noon = day + DAY / 2;
    const weekday = new Date(day).getDay();
    const live = store.discounts.filter((d) => liveAt(d, noon));
    const sale = live.some((d) => d.bps >= 2000 && d.class === 'product' && d.allVariants);
    const count = Math.round((26 + 8 * Math.sin(i / 9) + rand() * 10) * (weekday === 0 || weekday === 6 ? 1.3 : 1) * (sale ? 1.6 : 1));
    for (let n = 0; n < count; n++) {
      const v = pick();
      const r = rand();
      const qty = Math.min(maxQty, r < 0.72 ? 1 : r < 0.93 ? 2 : 3);
      const usable = live.filter((d) => applies(d, v));
      const automatic = usable.filter((d) => d.method === 'automatic');
      const codes = usable.filter((d) => d.method === 'code' && rand() < reach.get(d.id)!).sort(() => rand() - 0.5);
      let stack: Discount[] = [];
      for (const d of [...automatic, ...codes]) {
        if (stack.every((s) => combines(s.id, d.id))) stack.push(d);
      }
      let net = netRevenue(stack, v.price, qty, shippingCost);
      if (net === null) {
        // A minimum spend wasn't met: the checkout drops those discounts.
        stack = stack.filter((d) => d.minSubtotal <= v.price * qty);
        net = netRevenue(stack, v.price, qty, shippingCost) ?? v.price * qty;
      }
      orders.push({ day, product: v.id, qty, stack: stack.map((d) => d.id).sort(), list: v.price * qty, net, cost: v.cost === null ? null : v.cost * qty });
    }
  }
  return orders;
}

const empty = (): UsageTotals => ({ orders: 0, discounted: 0, sales: 0, given: 0, lost: 0, lossOrders: 0 });

function add(t: UsageTotals, o: Order): void {
  t.orders++;
  t.sales += o.net;
  if (o.stack.length) {
    t.discounted++;
    t.given += o.list - o.net;
  }
  if (o.cost !== null && o.net < o.cost) {
    t.lost += o.cost - o.net;
    t.lossOrders++;
  }
}

/** Totals, a series by day, discounts by use and the losses, for one window and filter. */
export function summarizeUsage(orders: readonly Order[], store: StoreInput, filter: UsageFilter, now: number): Usage {
  const end = shiftDays(midnight(now), 1);
  const start = shiftDays(end, -filter.days);
  const before = shiftDays(start, -filter.days);
  const variants = new Map(store.variants.map((v) => [v.id, v]));
  const titles = new Map(store.discounts.map((d) => [d.id, d.title]));
  const keep = (o: Order) =>
    (!filter.discount || o.stack.includes(filter.discount)) &&
    (!filter.collection || !!variants.get(o.product)?.collections.includes(filter.collection));

  const days: UsageDay[] = Array.from({ length: filter.days }, (_, i) => ({ start: shiftDays(start, i), ...empty() }));
  const index = new Map(days.map((d, i) => [d.start, i]));
  const totals = empty();
  const previous = empty();
  const byDiscount = new Map<string, UsageDiscount>();
  const losses = new Map<string, UsageLoss>();

  for (const o of orders) {
    if (o.day < before || o.day >= end || !keep(o)) continue;
    if (o.day < start) {
      add(previous, o);
      continue;
    }
    add(totals, o);
    add(days[index.get(o.day)!], o);
    for (const id of o.stack) {
      const row = byDiscount.get(id) ?? { id, title: titles.get(id) ?? id, uses: 0, sales: 0, given: 0, lost: 0, lossOrders: 0 };
      row.uses++;
      row.sales += o.net;
      // A stack's discount is split equally between its codes.
      row.given += Math.round((o.list - o.net) / o.stack.length);
      if (o.cost !== null && o.net < o.cost) {
        row.lost += o.cost - o.net;
        row.lossOrders++;
      }
      byDiscount.set(id, row);
    }
    if (o.cost !== null && o.net < o.cost) {
      const key = `${o.product}:${o.stack.join('+')}`;
      const v = variants.get(o.product);
      const row = losses.get(key) ?? { product: o.product, title: v?.title ?? o.product, ...(v?.image ? { image: v.image } : {}), stack: o.stack, orders: 0, lost: 0 };
      row.orders++;
      row.lost += o.cost - o.net;
      losses.set(key, row);
    }
  }

  return {
    source: 'demo',
    start,
    end,
    days,
    totals,
    previous,
    discounts: [...byDiscount.values()].sort((a, b) => b.uses - a.uses || a.id.localeCompare(b.id)),
    losses: [...losses.values()].sort((a, b) => b.lost - a.lost || b.orders - a.orders),
  };
}
