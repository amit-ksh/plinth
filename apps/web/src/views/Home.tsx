import Add01Icon from '@hugeicons/core-free-icons/Add01Icon';
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import DiscountTag01Icon from '@hugeicons/core-free-icons/DiscountTag01Icon';
import SquareLock02Icon from '@hugeicons/core-free-icons/SquareLock02Icon';
import Wrench01Icon from '@hugeicons/core-free-icons/Wrench01Icon';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { Discount, VariantAudit } from '../../../../packages/core/src/types.ts';
import type { Calendar, PromotionCheck } from '../../../../packages/core/src/workspace.ts';
import { formatDay, productHref, useApp } from '../context.ts';
import { ChartCard, ColumnChart, RankedBars, SegmentedBar } from '../charts.tsx';
import { DiscountForm, summarize } from '../DiscountForm.tsx';
import { call, explainError } from '../engine.ts';
import { Disclosure, Icon, Issues, plural, Thumb } from '../ui.tsx';
import { change, usageDays, useUsage } from '../usage.tsx';
import { useWriter } from '../writer.ts';
import { GettingStarted, Tour, useToured } from '../Onboarding.tsx';

interface Result {
  discount: Discount;
  matchedScope: boolean;
  check: PromotionCheck;
}

const loss = (v: VariantAudit) => v.worst!.cost - v.worst!.net;
const DAYS = 42;
const RANGE = 30;
const DAY = 86_400_000;

const greeting = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

/** What the next weeks add: the first stretch with more products below cost than today, and what starts then. */
function upcoming(cal: Calendar | null) {
  if (!cal?.segments.length) return null;
  const [today, ...later] = cal.segments;
  const peak = later.reduce<(typeof later)[number] | null>((best, s) => (s.leaks.length > (best?.leaks.length ?? today.leaks.length) ? s : best), null);
  if (!peak) return { today: today.leaks.length, peak: null };
  const starting = peak.active.filter((id) => !today.active.includes(id));
  const names = starting.map((id) => cal.discounts.find((d) => d.id === id)).filter((d) => !!d);
  return { today: today.leaks.length, peak: { count: peak.leaks.length, start: peak.start, discounts: names } };
}

/** A headline answer: one number, what it means, and where to act on it. */
function Answer({ label, value, note, tone, href, action }: { label: string; value: ReactNode; note: ReactNode; tone?: 'leak' | 'thin' | 'clear' | 'unknown'; href: string; action: string }) {
  return (
    <a className={`answer${tone ? ` ${tone}` : ''}`} href={href}>
      <span className="answer-label">
        {tone && <span className={`swatch ${tone}`} aria-hidden="true" />}
        {label}
      </span>
      <span className="answer-value num">{value}</span>
      <span className="answer-note">{note}</span>
      <span className="answer-action">
        {action}
        <Icon icon={ArrowRight01Icon} size={16} />
      </span>
    </a>
  );
}

function Dashboard({ cal }: { cal: Calendar | null }) {
  const { data, money } = useApp();
  const usage = useUsage({ days: RANGE });
  const { variants, counts } = data.audit;
  const now = Date.now();
  const leaks = variants.filter((v) => v.state === 'leak').sort((a, b) => loss(b) - loss(a));
  const live = data.store.discounts.filter((d) => d.supported && (d.starts === null || d.starts <= now) && (d.ends === null || d.ends > now));
  const scheduled = data.store.discounts.filter((d) => d.starts !== null && d.starts > now && (d.ends === null || d.ends > now));
  const next = upcoming(cal);
  const hasUsage = usage?.source === 'demo';

  const byDiscount = new Map<string, number>();
  for (const v of leaks) for (const id of v.worst!.stack) byDiscount.set(id, (byDiscount.get(id) ?? 0) + 1);

  const thinLabel = data.app.settings.floorBps || Object.keys(data.app.guardrails.collections).length ? 'Below minimum margin' : 'Thin margin';
  const lostChange = usage && change(usage.totals.lost, usage.previous.lost, RANGE, true);
  const givenChange = usage && change(usage.totals.given, usage.previous.given, RANGE, true);

  return (
    <>
      <div className="answers" data-tour="answers">
        <Answer
          label="Losing money today"
          tone={next?.today ? 'leak' : 'clear'}
          value={next ? next.today : '…'}
          note={next?.today ? plural(next.today, { one: 'product can sell below cost with today’s discounts', other: 'products can sell below cost with today’s discounts' }) : 'Every product sells above cost today'}
          href="#audit"
          action={next?.today ? 'See what to fix' : 'See every product'}
        />
        <Answer
          label="Coming up"
          tone={next?.peak ? 'thin' : undefined}
          value={next?.peak ? next.peak.count : scheduled.length}
          note={
            next?.peak
              ? `products below cost from ${formatDay(next.peak.start)}${next.peak.discounts.length ? `, when ${next.peak.discounts.map((d) => d.id).join(' and ')} starts` : ''}`
              : scheduled.length ? plural(scheduled.length, { one: 'scheduled promotion, no new losses', other: 'scheduled promotions, no new losses' }) : 'No promotions scheduled'
          }
          href="#calendar"
          action="Open the calendar"
        />
        {hasUsage ? (
          <>
            <Answer
              label={`Lost below cost, last ${RANGE} days`}
              tone={usage.totals.lost ? 'leak' : 'clear'}
              value={money(usage.totals.lost)}
              note={<>{plural(usage.totals.lossOrders, { one: 'on {n} order', other: 'on {n} orders' })}. <span className={`delta ${lostChange!.tone}`}>{lostChange!.text}</span></>}
              href="#calendar/usage"
              action="See where"
            />
            <Answer
              label={`Given in discounts, last ${RANGE} days`}
              value={money(usage.totals.given)}
              note={<>{Math.round((usage.totals.discounted / Math.max(1, usage.totals.orders)) * 100)}% of {usage.totals.orders} orders used one. <span className={`delta ${givenChange!.tone}`}>{givenChange!.text}</span></>}
              href="#calendar/usage"
              action="See usage"
            />
          </>
        ) : (
          <>
            <Answer
              label="Live discounts"
              value={live.length}
              note={scheduled.length ? `${scheduled.length} more scheduled` : 'None scheduled'}
              href="#discounts"
              action="Manage discounts"
            />
            <Answer
              label="Can’t check"
              tone={counts.unknown ? 'unknown' : undefined}
              value={counts.unknown}
              note={counts.unknown ? 'products need a cost or have discounts Plinth can’t model' : 'Every product checked'}
              href={data.store.variants.some((v) => v.cost === null) ? '#costs' : '#products'}
              action={data.store.variants.some((v) => v.cost === null) ? 'Add missing costs' : 'See products'}
            />
          </>
        )}
      </div>

      <div className="charts">
        {hasUsage && (
          <ChartCard
            wide
            title={`Orders with a discount, last ${RANGE} days`}
            subtitle={`Demo data: simulated orders priced like the audit. ${usage.discounts[0] ? `${usage.discounts[0].id} was used most.` : ''}`}
            action={<a className="link" href="#calendar/usage">Usage details</a>}
          >
            <ColumnChart
              points={usageDays(usage, money)}
              tone="accent"
              unit={{ one: '{n} order with a discount', other: '{n} orders with a discount' }}
              summary={`Orders that used a discount each day for the last ${RANGE} days, ${usage.totals.discounted} in all.`}
            />
          </ChartCard>
        )}

        <ChartCard
          title="Fix these first"
          subtitle="Biggest possible loss on one order, and the discounts that cause it"
          action={leaks.length > 5 ? <a className="link" href="#audit">All {leaks.length}</a> : undefined}
        >
          {leaks.length ? (
            <ul className="fix-list" data-tour="fix-list">
              {leaks.slice(0, 5).map((v) => {
                const image = data.store.variants.find((s) => s.id === v.id)?.image;
                const max = loss(leaks[0]);
                return (
                  <li key={v.id}>
                    <a href={productHref(v.id)}>
                      <Thumb title={v.title} image={image} />
                      <span className="fix-main">
                        <strong>{v.title}</strong>
                        <span className="caption muted code">{v.worst!.stack.join(' + ')}</span>
                      </span>
                      <span className="fix-bar">
                        <span className="ranked-fill leak" style={{ width: `${Math.max(4, (loss(v) / max) * 100)}%` }} />
                        <span className="ranked-value num danger-text">−{money(loss(v))}</span>
                      </span>
                      <span className="btn with-icon"><Icon icon={Wrench01Icon} />Fix</span>
                    </a>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="muted chart-empty">No product sells below cost with the discounts you have.</p>
          )}
        </ChartCard>

        {hasUsage ? (
          <ChartCard title="Most used discounts" subtitle={`Orders in the last ${RANGE} days`} action={<a className="link" href="#calendar/usage">All discounts</a>}>
            <RankedBars
              tone="accent"
              empty="No discount was used."
              rows={usage.discounts.slice(0, 5).map((d) => ({
                id: d.id,
                label: d.id,
                value: d.uses,
                display: plural(d.uses, { one: '{n} order', other: '{n} orders' }),
                detail: d.title,
                href: `#discounts/${encodeURIComponent(d.id)}`,
              }))}
              plainDetail
            />
          </ChartCard>
        ) : (
          <ChartCard title="Discounts behind the losses" subtitle="How many losing products each discount is part of">
            <RankedBars
              tone="accent"
              empty="No discount is part of a losing stack."
              rows={[...byDiscount].sort((a, b) => b[1] - a[1]).slice(0, 5).map(([id, n]) => ({
                id, label: id, value: n, display: plural(n, { one: '{n} product', other: '{n} products' }), href: `#discounts/${encodeURIComponent(id)}`,
              }))}
            />
          </ChartCard>
        )}

        <ChartCard title="Every product at its worst" subtitle={`All ${variants.length} products, with the deepest discount stack each can get`}>
          <SegmentedBar
            unit={{ one: '{n} product', other: '{n} products' }}
            parts={[
              { label: 'Below cost', value: counts.leak, tone: 'leak', href: '#audit' },
              { label: thinLabel, value: counts.thin, tone: 'thin', href: '#products' },
              { label: 'Healthy', value: counts.clear_in_model, tone: 'clear', href: '#products' },
              { label: 'Can’t check', value: counts.unknown, tone: 'unknown', href: '#products' },
            ]}
          />
          {!data.app.settings.floorBps && !Object.keys(data.app.guardrails.collections).length && (
            <p className="caption muted">Set a minimum margin in <a className="link" href="#settings">Settings</a> to see thin margins too.</p>
          )}
        </ChartCard>

        <ChartCard title="Scheduled next" subtitle="Promotions starting in the next six weeks" action={<a className="link" href="#calendar">Calendar</a>}>
          {scheduled.filter((d) => d.starts! < now + DAYS * DAY).length ? (
            <ul className="upcoming">
              {scheduled
                .filter((d) => d.starts! < now + DAYS * DAY)
                .sort((a, b) => a.starts! - b.starts!)
                .slice(0, 4)
                .map((d) => {
                  const losing = byDiscount.get(d.id) ?? 0;
                  return (
                    <li key={d.id}>
                      <a href={`#discounts/${encodeURIComponent(d.id)}`}>
                        <span className="upcoming-main">
                          <span className="code">{d.id}</span>
                          <span className="caption muted">{d.title}</span>
                        </span>
                        <span className="upcoming-end">
                          <span className="caption">{formatDay(d.starts!)}</span>
                          <span className={`caption ${losing ? 'danger-text' : 'muted'}`}>{losing ? plural(losing, { one: 'In {n} loss', other: 'In {n} losses' }) : 'No losses'}</span>
                        </span>
                      </a>
                    </li>
                  );
                })}
            </ul>
          ) : (
            <div className="chart-empty">
              <p className="muted">Nothing scheduled. Plan a sale and see its losses before it starts.</p>
              <a className="btn with-icon" href="#discounts/:new"><Icon icon={Add01Icon} />Plan a promotion</a>
            </div>
          )}
        </ChartCard>

      </div>
    </>
  );
}

export function Home() {
  const { data, money } = useApp();
  const writer = useWriter();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [issues, setIssues] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [cal, setCal] = useState<Calendar | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const [touring, setTouring] = useState(false);
  const [toured, markToured] = useToured();

  useEffect(() => {
    let live = true;
    call('calendar', DAYS).then((c) => live && setCal(c), () => {});
    return () => {
      live = false;
    };
  }, [data]);

  useEffect(() => {
    if (!result) return;
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  const run = async (discount: Discount, matchedScope: boolean) => {
    setIssues([]);
    setBusy(true);
    try {
      setResult({ discount, matchedScope, check: await call('checkPromotion', discount) });
    } catch (e) {
      setResult(null);
      setIssues(explainError(e));
    }
    setBusy(false);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    try {
      const parsed = await call('parsePromotion', text);
      if (parsed.ok) {
        setError('');
        await run(parsed.discount, parsed.matchedScope);
      } else {
        setResult(null);
        setError(parsed.error);
        box.current?.focus();
      }
    } catch (e) {
      setIssues(explainError(e));
    }
  };

  const reset = () => {
    setResult(null);
    setText('');
    box.current?.focus();
  };

  const check = result?.check;
  const { counts, variants } = data.audit;
  const worst = variants.filter((v) => v.state === 'leak').sort((a, b) => loss(b) - loss(a))[0];
  const next = upcoming(cal);
  const added = next?.peak ? next.peak.count - next.today : 0;
  const culprit = (() => {
    const by = new Map<string, number>();
    for (const v of variants) if (v.state === 'leak') for (const id of v.worst!.stack) by.set(id, (by.get(id) ?? 0) + 1);
    return [...by].sort((a, b) => b[1] - a[1])[0];
  })();

  return (
    <div className="home">
      <header className="home-head">
        <div className="home-title" data-tour="headline">
          <p className="eyebrow">
            {greeting()} · {data.app.settings.storeName}
            <span className="meta-dot" aria-hidden="true" />
            {plural(data.store.variants.length, { one: '{n} product', other: '{n} products' })}, {plural(data.store.discounts.length, { one: '{n} discount', other: '{n} discounts' })}
          </p>
          <h1 tabIndex={-1}>
            {counts.leak
              ? plural(counts.leak, { one: '{n} product can sell below cost', other: '{n} products can sell below cost' })
              : 'Every product sells above cost'}
          </h1>
          <p className="home-lead">
            {counts.leak && next
              ? [
                  next.today ? `${next.today} can today.` : 'None can today.',
                  next.peak && added > 0 ? `${next.peak.discounts[0]?.title ?? 'A scheduled promotion'} adds ${added} from ${formatDay(next.peak.start)}.` : '',
                  culprit ? `${culprit[0]} is in ${plural(culprit[1], { one: '{n} of them', other: '{n} of them' })}.` : '',
                ].filter(Boolean).join(' ')
              : counts.leak
                ? 'Checking the next six weeks…'
                : 'No combination of your discounts takes a product below what it costs you.'}
          </p>
        </div>
        <div className="home-actions">
          {worst && (
            <a className="btn primary with-icon" href={productHref(worst.id)}>
              <Icon icon={Wrench01Icon} strong />
              Fix the biggest loss
            </a>
          )}
          <a className={`btn with-icon${worst ? '' : ' primary'}`} href="#discounts/:new">
            <Icon icon={Add01Icon} strong />
            Add discount
          </a>
        </div>
      </header>

      <GettingStarted toured={toured} onTour={() => setTouring(true)} />

      <form className="launch" onSubmit={submit} data-tour="launch">
        <div className="launch-head">
          <h2 className="launch-title">Check a promotion before it goes live</h2>
          <p className="caption muted launch-note"><Icon icon={SquareLock02Icon} size={14} />Checked on this device. Costs never leave it.</p>
        </div>
        <div className="launch-field">
          <Icon icon={DiscountTag01Icon} />
          <label className="sr" htmlFor="promotion">Describe a promotion</label>
          <textarea
            id="promotion"
            name="promotion"
            ref={box}
            value={text}
            rows={1}
            autoComplete="off"
            placeholder={`20% off winter, or free shipping over ${money(5000)}`}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? 'promotion-error' : undefined}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                e.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <button className="btn primary" type="submit" aria-disabled={busy || undefined}>Check promotion</button>
        </div>
        {error && <p className="error" id="promotion-error">{error}</p>}
      </form>

      <Issues issues={issues} />

      {result && check ? (
        <div className="section">
          <section className={`card ${check.leaks.length ? 'leak' : check.newlyUnknown.length ? 'unknown' : 'tinted'}`} aria-labelledby="check-result">
            <h2 id="check-result" tabIndex={-1} ref={heading}>
              {check.leaks.length
                ? plural(check.leaks.length, { one: 'This would sell {n} product below cost', other: 'This would sell {n} products below cost' })
                : check.newlyUnknown.length
                  ? 'Too many discounts would stack to check this fully'
                  : 'Nothing sells below cost with this promotion'}
            </h2>
            <p>{summarize(result.discount, data.store, money)}</p>
            {!result.matchedScope && (
              <p className="caption">No product or collection matched, so this assumes every product. Change it below if that’s wrong.</p>
            )}
            {check.leaks.length > 0 && (
              <ul className="rows">
                {check.leaks.slice(0, 6).map(({ id, title, outcome }) => (
                  <li className="row" key={id}>
                    <span className="body">
                      <strong>{title}</strong>
                      <span className="caption code">{outcome.stack.join(' + ')}</span>
                    </span>
                    <span className="end danger-text num">Loses {money(outcome.cost - outcome.net)}</span>
                  </li>
                ))}
              </ul>
            )}
            {check.leaks.length > 6 && <p className="caption">Showing the 6 biggest losses of {check.leaks.length}.</p>}
            <div className="actions">
              <button className="btn" onClick={reset}>Check another</button>
              <button
                className="btn"
                onClick={async () => {
                  if (await writer.save(result.discount, undefined, 'create', `${result.discount.id} added to ${writer.place}`)) reset();
                }}
              >
                {writer.linked ? 'Create in Shopify' : 'Add to this audit'}
              </button>
            </div>
          </section>
          <Disclosure summary="Change what we understood">
            <DiscountForm
              key={JSON.stringify(result.discount)}
              initial={result.discount}
              submitLabel="Check again"
              onSubmit={(discount) => run(discount, true)}
            />
          </Disclosure>
        </div>
      ) : null}

      <Dashboard cal={cal} />
      <Tour open={touring} onClose={(finished) => { setTouring(false); if (finished) markToured(); }} />
    </div>
  );
}
