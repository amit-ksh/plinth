// First run: a short setup list on the dashboard, and a tour that points at each part of it.
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import Cancel01Icon from '@hugeicons/core-free-icons/Cancel01Icon';
import CheckmarkCircle02Icon from '@hugeicons/core-free-icons/CheckmarkCircle02Icon';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { productHref, useApp } from './context.ts';
import { Icon, plural } from './ui.tsx';

const TOURED = 'plinth.toured';
const HIDDEN = 'plinth.setup.hidden';

// Browser storage only remembers conveniences; it can be blocked, so every read and write is guarded.
const remembered = (key: string) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const remember = (key: string, on: boolean) => {
  try {
    if (on) localStorage.setItem(key, '1');
    else localStorage.removeItem(key);
  } catch {
    // Not saved; the setup list just shows again next time.
  }
};

interface Step {
  title: string;
  why: string;
  done: boolean;
  action: { label: string; href?: string; onClick?: () => void };
}

export function GettingStarted({ onTour, toured }: { onTour: () => void; toured: boolean }) {
  const { data } = useApp();
  const [hidden, setHidden] = useState(() => remembered(HIDDEN));
  const { sample, checklist, history, settings, guardrails } = data.app;
  const noCost = data.store.variants.filter((v) => v.cost === null).length;
  const worst = data.audit.variants
    .filter((v) => v.state === 'leak')
    .sort((a, b) => b.worst!.cost - b.worst!.net - (a.worst!.cost - a.worst!.net))[0];

  const steps: Step[] = [
    {
      title: 'Take the one-minute tour',
      why: 'See where the answers are: what loses money today, what’s coming, and how to fix it.',
      done: toured,
      action: { label: toured ? 'Take it again' : 'Start the tour', onClick: onTour },
    },
    {
      title: sample ? 'Bring your own store' : 'Your store is in',
      why: sample
        ? 'This is a demo store, so try anything. Link Shopify or import two CSV files when you’re ready.'
        : data.app.shopify ? `Linked to ${data.app.shopify.shop}.` : 'Imported from your files.',
      done: !sample,
      action: { label: sample ? 'Connect a store' : 'Import again', href: '#import' },
    },
    {
      title: noCost ? plural(noCost, { one: 'Add {n} missing cost', other: 'Add {n} missing costs' }) : 'Every product has a cost',
      why: noCost ? 'Without a cost, Plinth can’t tell if a discount takes a product below it.' : 'Every product can be checked.',
      done: !noCost,
      action: { label: noCost ? 'Add costs' : 'Review costs', href: '#costs' },
    },
    {
      title: 'Set a minimum margin',
      why: 'Get warned when a stack leaves too little profit, not only when it goes below cost.',
      done: !!settings.floorBps || !!Object.keys(guardrails.collections).length,
      action: { label: 'Open settings', href: '#settings' },
    },
    {
      title: worst ? 'Fix your biggest leak' : 'No margin leaks to fix',
      why: worst ? `${worst.title} can sell for less than it costs. Plinth shows the smallest change that stops it.` : 'Nothing sells below cost right now.',
      done: !worst || checklist.length > 0 || history.some((h) => h.action !== 'create'),
      action: worst ? { label: 'Fix it', href: productHref(worst.id) } : { label: 'Plan a promotion', href: '#discounts/:new' },
    },
  ];
  const done = steps.filter((s) => s.done).length;
  const next = steps.findIndex((s) => !s.done);

  if (hidden || done === steps.length) return null;

  return (
    <section className="setup" aria-labelledby="setup-title" data-tour="setup">
      <div className="setup-head">
        <div>
          <p className="eyebrow">{sample ? 'Welcome to Plinth' : 'Getting started'}</p>
          <h2 id="setup-title">{done ? `${done} of ${steps.length} done` : 'Set up in five steps'}</h2>
        </div>
        <span className="setup-progress" role="progressbar" aria-label="Setup progress" aria-valuemin={0} aria-valuemax={steps.length} aria-valuenow={done}>
          <span style={{ width: `${(done / steps.length) * 100}%` }} />
        </span>
        <button className="btn ghost round" aria-label="Hide getting started" onClick={() => { remember(HIDDEN, true); setHidden(true); }}>
          <Icon icon={Cancel01Icon} />
        </button>
      </div>
      <ol className="setup-steps">
        {steps.map((s, i) => (
          <li key={s.title} className={s.done ? 'done' : i === next ? 'next' : undefined}>
            <span className="setup-mark" aria-hidden="true">{s.done ? <Icon icon={CheckmarkCircle02Icon} strong /> : i + 1}</span>
            <span className="setup-body">
              <strong>{s.title}</strong>
              <span className="caption muted">{s.why}</span>
            </span>
            {s.action.href ? (
              <a className={`btn${i === next ? ' primary' : ''} with-icon`} href={s.action.href}>
                {s.action.label}
                <Icon icon={ArrowRight01Icon} size={16} />
              </a>
            ) : (
              <button className={`btn${i === next ? ' primary' : ''}`} onClick={s.action.onClick}>{s.action.label}</button>
            )}
            <span className="sr">{s.done ? 'Done' : 'To do'}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

const STOPS: { target: string; title: string; body: string }[] = [
  { target: 'headline', title: 'The answer first', body: 'How many products can sell for less than they cost, today and over the next six weeks, and which discount causes most of it.' },
  { target: 'launch', title: 'Check a promotion before it goes live', body: 'Describe a sale in plain words, like “20% off winter”. Plinth shows every product it would take below cost, before a customer sees it.' },
  { target: 'answers', title: 'Four numbers to watch', body: 'Losing money today, what’s coming up, money lost below cost and money given in discounts. Each one opens the detail behind it.' },
  { target: 'fix-list', title: 'Fix these first', body: 'The biggest losses on a single order, with the discounts that stack to cause them. Fix opens the product with the recommended change.' },
  { target: 'nav-leaks', title: 'Margin leaks', body: 'Every product that can sell below cost, worst first, plus the ones Plinth can’t check yet.' },
  { target: 'nav-calendar', title: 'Usage and schedule', body: 'Which codes are used most, where money was lost, and which promotions start next.' },
];

type Box = { top: number; left: number; width: number; height: number };

/** A spotlight on one part of the page at a time, with a card that explains it. */
export function Tour({ open, onClose }: { open: boolean; onClose: (finished: boolean) => void }) {
  const [index, setIndex] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<{ top: number; left: number } | null>(null);

  // Stops whose part of the page isn't on screen (the sidebar on a phone) are skipped.
  const stops = open ? STOPS.filter((s) => {
    const el = document.querySelector<HTMLElement>(`[data-tour="${s.target}"]`);
    return !!el && el.getClientRects().length > 0;
  }) : [];
  const stop = stops[Math.min(index, stops.length - 1)];

  const finish = useCallback((finished: boolean) => {
    if (finished) remember(TOURED, true);
    setIndex(0);
    onClose(finished);
  }, [onClose]);

  const measure = useCallback(() => {
    if (!stop) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${stop.target}"]`);
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 6;
    setBox({ top: r.top - pad, left: r.left - pad, width: r.width + pad * 2, height: r.height + pad * 2 });
  }, [stop]);

  useEffect(() => {
    if (!open || !stop) return;
    const el = document.querySelector<HTMLElement>(`[data-tour="${stop.target}"]`);
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    el?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' });
    measure();
    const t = setTimeout(measure, still ? 0 : 350);
    addEventListener('resize', measure);
    addEventListener('scroll', measure, true);
    return () => {
      clearTimeout(t);
      removeEventListener('resize', measure);
      removeEventListener('scroll', measure, true);
    };
  }, [open, stop, measure]);

  // The card sits below its target when there's room, above it otherwise; on a phone it docks at the bottom.
  useLayoutEffect(() => {
    if (!box || !card.current) return;
    if (innerWidth < 640) return setPlace(null);
    const h = card.current.offsetHeight;
    const w = card.current.offsetWidth;
    // A narrow target on the left, like a sidebar link, gets the card beside it.
    if (box.width < innerWidth / 3 && box.left + box.width + w + 28 < innerWidth) {
      return setPlace({ top: Math.min(Math.max(16, box.top), innerHeight - h - 16), left: box.left + box.width + 12 });
    }
    const below = box.top + box.height + 12;
    const top = below + h < innerHeight - 16 ? below : Math.max(16, box.top - h - 12);
    const left = Math.min(Math.max(16, box.left), innerWidth - w - 16);
    setPlace({ top, left });
  }, [box, index]);

  useEffect(() => {
    if (!open) return;
    card.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') finish(false);
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(i + 1, stops.length - 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(i - 1, 0));
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [open, stops.length, finish]);

  useEffect(() => {
    card.current?.focus();
  }, [index]);

  if (!open || !stop) return null;
  const last = index >= stops.length - 1;

  return (
    <div className="tour" aria-live="polite">
      <div className="tour-scrim" onClick={() => finish(false)} />
      {box && <div className="tour-spot" style={{ top: box.top, left: box.left, width: box.width, height: box.height }} aria-hidden="true" />}
      <div
        ref={card}
        className={`tour-card${place ? '' : ' docked'}`}
        style={place ? { top: place.top, left: place.left } : undefined}
        role="dialog"
        aria-labelledby="tour-title"
        aria-describedby="tour-body"
        tabIndex={-1}
      >
        <p className="eyebrow">{index + 1} of {stops.length}</p>
        <h2 id="tour-title">{stop.title}</h2>
        <p id="tour-body">{stop.body}</p>
        <div className="tour-actions">
          <button className="btn ghost" onClick={() => finish(false)}>Skip tour</button>
          <span className="tour-nav">
            {index > 0 && <button className="btn" onClick={() => setIndex(index - 1)}>Back</button>}
            <button className="btn primary" onClick={() => (last ? finish(true) : setIndex(index + 1))}>{last ? 'Done' : 'Next'}</button>
          </span>
        </div>
      </div>
    </div>
  );
}

export const useToured = () => {
  const [toured, setToured] = useState(() => remembered(TOURED));
  return [toured, () => setToured(true)] as const;
};
