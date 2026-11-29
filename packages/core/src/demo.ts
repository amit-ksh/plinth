import { SAMPLE_STORE } from './sample.ts';
import type { Discount, StoreInput, Variant } from './types.ts';

// The demo store the app opens with: the test sample's discounts and four featured products, plus named products
// with pictures, sales that ended and sales that are scheduled. Synthetic: no real merchant, product or customer.

const DAY = 86_400_000;

/** Bundled pictures, served next to the app. Each is drawn for the demo, not taken from a real catalogue. */
export const DEMO_IMAGES = [
  'jacket', 'vest', 'boot', 'sneaker', 'sock', 'sweater', 'scarf', 'beanie', 'glove', 'gift', 'mug', 'candle', 'blanket', 'vase', 'cap', 'bag',
  'backpack', 'belt', 'glasses', 'wallet',
] as const;
export type DemoImage = (typeof DEMO_IMAGES)[number];
export const demoImage = (name: DemoImage) => `/demo/${name}.svg`;

type Row = [id: string, title: string, price: number, cost: number | null, image: DemoImage];

const CATALOGUE: Record<string, Row[]> = {
  winter: [
    ['jacket', 'Winter jacket', 10000, 6500, 'jacket'],
    ['down-parka', 'Alpine down parka', 22900, 15900, 'jacket'],
    ['rain-shell', 'Packable rain shell', 12900, 7400, 'jacket'],
    ['quilted-vest', 'Quilted vest', 7900, 4300, 'vest'],
    ['fleece', 'Fleece pullover', 6900, 3300, 'sweater'],
    ['overcoat', 'Wool overcoat', 24900, 14900, 'jacket'],
    ['puffer-vest', 'Recycled puffer vest', 9900, 5600, 'vest'],
    ['ski-shell', 'Ski shell jacket', 27900, 19600, 'jacket'],
    ['field-jacket', 'Waxed field jacket', 18900, 10400, 'jacket'],
    ['liner', 'Thermal liner', 5900, 2500, 'vest'],
  ],
  footwear: [
    ['boots', 'Leather boots', 10000, 6200, 'boot'],
    ['chelsea', 'Chelsea boots', 15900, 10900, 'boot'],
    ['trail', 'Trail runners', 11900, 6900, 'sneaker'],
    ['canvas', 'Canvas sneakers', 6500, 2900, 'sneaker'],
    ['slippers', 'Wool slippers', 4500, 1900, 'sock'],
    ['hiking-socks', 'Hiking socks, 3 pack', 1800, 700, 'sock'],
    ['duck-boots', 'Duck boots', 13900, 8600, 'boot'],
    ['loafers', 'Suede loafers', 12500, 6800, 'sneaker'],
    ['court', 'Court sneakers', 8900, 4100, 'sneaker'],
    ['wool-socks', 'Merino socks', 2400, 900, 'sock'],
  ],
  knitwear: [
    ['merino-crew', 'Merino crew', 8900, 4200, 'sweater'],
    ['cardigan', 'Cable-knit cardigan', 11900, 6100, 'sweater'],
    ['alpaca', 'Alpaca sweater', 14900, 9200, 'sweater'],
    ['cashmere-scarf', 'Cashmere scarf', 9900, 6400, 'scarf'],
    ['ribbed-beanie', 'Ribbed beanie', 2800, 900, 'beanie'],
    ['wool-gloves', 'Wool gloves', 3200, 1300, 'glove'],
    ['turtleneck', 'Lambswool turtleneck', 9900, 5100, 'sweater'],
    ['chunky-scarf', 'Chunky scarf', 4900, 2100, 'scarf'],
    ['mittens', 'Fair Isle mittens', 3600, 1500, 'glove'],
    ['zip-knit', 'Half-zip knit', 10900, 6200, 'sweater'],
  ],
  home: [
    ['gift-box', 'Gift box', 4500, null, 'gift'],
    ['mug', 'Stoneware mug', 2400, 900, 'mug'],
    ['candle', 'Soy candle', 3200, 1100, 'candle'],
    ['linen-throw', 'Linen throw', 8900, 4600, 'blanket'],
    ['vase', 'Ceramic vase', 5400, 2600, 'vase'],
    ['wool-blanket', 'Wool blanket', 12900, 8100, 'blanket'],
    ['mug-set', 'Mug set of 4', 7900, 3600, 'mug'],
    ['taper-candles', 'Taper candles, 6 pack', 2200, 800, 'candle'],
    ['bud-vase', 'Bud vase', 2900, 1200, 'vase'],
    ['holiday-box', 'Holiday gift set', 9500, 5900, 'gift'],
  ],
  accessories: [
    ['wool-cap', 'Wool cap', 3000, 1000, 'cap'],
    ['tote', 'Leather tote', 13900, 7900, 'bag'],
    ['backpack', 'Canvas backpack', 8900, 4500, 'backpack'],
    ['belt', 'Leather belt', 5900, 2400, 'belt'],
    ['sunglasses', 'Polarized sunglasses', 7900, 2600, 'glasses'],
    ['wallet', 'Card wallet', 3900, 1500, 'wallet'],
    ['weekender', 'Weekender bag', 17900, 11200, 'bag'],
    ['daypack', 'Roll-top daypack', 10900, 5800, 'backpack'],
    ['baseball-cap', 'Baseball cap', 2900, 900, 'cap'],
    ['billfold', 'Billfold wallet', 4900, 1900, 'wallet'],
  ],
};

const base: Omit<Discount, 'id' | 'title' | 'class'> = {
  method: 'code', bps: 0, off: 0, allVariants: false, variants: [], collections: [], minSubtotal: 0,
  combinesWith: [], tags: [], acceptsTags: [], starts: null, ends: null, supported: true,
};

const midnight = (now: number, days: number) => {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + days);
  return d.getTime();
};

/** The next Friday at least two days away, so the countdown is visible on any day. */
function nextFriday(now: number): number {
  const day = new Date(now).getDay();
  const ahead = (5 - day + 7) % 7 || 7;
  return midnight(now, ahead < 2 ? ahead + 7 : ahead);
}

/** How often simulated shoppers use each code. STAFF30 was meant for staff and has been shared online since it started. */
export const DEMO_REACH: Record<string, number> = { STAFF30: 0.4, WELCOME15: 0.3, FREESHIP: 0.6, LOYAL5: 1, BOOT20: 0.25, VIP25: 0.2 };

export function demoStore(now: number = Date.now()): StoreInput {
  const variants: Variant[] = Object.entries(CATALOGUE).flatMap(([collection, rows]) =>
    rows.map(([id, title, price, cost, image]) => ({ id, title, price, cost, collections: [collection], image: demoImage(image) })),
  );
  const friday = nextFriday(now);
  const extra: Discount[] = [
    {
      ...base, id: 'BFCM30', title: 'Black Friday: 30% off everything', class: 'product', method: 'automatic', bps: 3000, allVariants: true,
      combinesWith: ['order', 'shipping'], starts: friday, ends: friday + 4 * DAY,
    },
    {
      ...base, id: 'GIFTS20', title: '20% off gifts', class: 'product', bps: 2000, collections: ['home'],
      combinesWith: ['order', 'shipping'], starts: friday + 14 * DAY, ends: friday + 35 * DAY,
    },
    {
      ...base, id: 'STAFF30', title: 'Staff discount, 30% off', class: 'order', bps: 3000, allVariants: true,
      combinesWith: ['product', 'shipping'], starts: midnight(now, -16), ends: null,
    },
    {
      ...base, id: 'NEWS10', title: '10% off for subscribers', class: 'order', bps: 1000, allVariants: true,
      combinesWith: ['product'], starts: midnight(now, -45), ends: null,
    },
    {
      ...base, id: 'AUTUMN15', title: 'Autumn sale: 15% off outerwear', class: 'product', bps: 1500, collections: ['winter'],
      combinesWith: ['order', 'shipping'], starts: midnight(now, -80), ends: midnight(now, -21),
    },
    {
      ...base, id: 'BACK2SCHOOL', title: '$10 off bags', class: 'product', off: 1000, collections: ['accessories'],
      combinesWith: ['order'], starts: midnight(now, -90), ends: midnight(now, -50),
    },
  ];
  return { ...SAMPLE_STORE, collections: SAMPLE_STORE.collections.map((c) => (c.id === 'winter' ? { ...c, title: 'Outerwear' } : c)), variants, discounts: [...SAMPLE_STORE.discounts, ...extra] };
}
