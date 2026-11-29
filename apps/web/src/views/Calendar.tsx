import Add01Icon from '@hugeicons/core-free-icons/Add01Icon';
import CheckmarkCircle02Icon from '@hugeicons/core-free-icons/CheckmarkCircle02Icon';
import DropletIcon from '@hugeicons/core-free-icons/DropletIcon';
import { useEffect, useState } from 'react';
import { USAGE_RANGES } from '../../../../packages/core/src/usage.ts';
import type { Calendar as CalendarData } from '../../../../packages/core/src/workspace.ts';
import { formatDay, formatStretch, productHref, useApp } from '../context.ts';
import { call, explainError } from '../engine.ts';
import { calendarDays, ChartCard, ColumnChart, RankedBars, StatTile } from '../charts.tsx';
import { Disclosure, Icon, Issues, Page, plural, Thumb } from '../ui.tsx';
import { change, usageDays, useUsage } from '../usage.tsx';

const DAYS = 42;
const DAY = 86_400_000;

/** Day index (0 = today) for a time, clamped to the window. Days are local, so DST shifts are absorbed by rounding. */
const dayOf = (cal: CalendarData, t: number) => Math.min(DAYS, Math.max(0, Math.round((t - cal.start) / DAY)));

function Timeline({ cal }: { cal: CalendarData }) {
  const days = Array.from({ length: DAYS }, (_, i) => {
    const d = new Date(cal.start);
    d.setDate(d.getDate() + i);
    return d;
  });
  const shown = cal.discounts.filter((d) => (d.ends === null || d.ends > cal.start) && (d.starts === null || d.starts < cal.end));

  return (
    // A picture of the list below it, which carries the same facts for assistive technology.
    <div className="timeline-scroll" aria-hidden="true">
      <div className="timeline" style={{ gridTemplateColumns: `minmax(96px, max-content) repeat(${DAYS}, minmax(22px, 1fr))` }}>
        <span className="tl-corner" />
        {days.map((d, i) => (
          <span key={`h${i}`} className={`tl-day${d.getDay() === 1 || i === 0 ? ' week' : ''}`}>
            {i === 0 ? 'Today' : d.getDay() === 1 ? `${d.getDate()} ${d.toLocaleString('en', { month: 'short' })}` : ''}
          </span>
        ))}
        {shown.map((d) => {
          const from = d.starts === null ? 0 : dayOf(cal, d.starts);
          const to = d.ends === null ? DAYS : Math.max(from + 1, dayOf(cal, d.ends));
          return [
            <span key={`l${d.id}`} className="tl-label code">{d.id}</span>,
            <span key={`b${d.id}`} className={`tl-bar ${d.class}${d.supported ? '' : ' unsure'}`} style={{ gridColumn: `${from + 2} / ${to + 2}` }}>
              {d.title}
            </span>,
          ];
        })}
      </div>
    </div>
  );
}

const TABS = [
  ['usage', 'Usage'],
  ['schedule', 'Next six weeks'],
] as const;

/** What happened with each discount: orders, money given and money lost, filtered by time, discount and collection. */
function UsageTab() {
  const { data, money } = useApp();
  const [days, setDays] = useState<number>(30);
  const [discount, setDiscount] = useState('');
  const [collection, setCollection] = useState('');
  const usage = useUsage({ days, discount: discount || null, collection: collection || null });

  if (usage?.source === 'none') {
    return (
      <div className="card">
        <h2>Usage needs order history</h2>
        <p>
          Plinth shows how often each discount is used, what it gives away and where orders sold below cost once it can read orders.
          The demo store has a simulated order history, so you can see how this page works.
        </p>
        <div className="actions">
          <a className="btn" href="?demo#calendar/usage">Open the demo</a>
        </div>
      </div>
    );
  }
  if (!usage) return <p className="muted" role="status">Adding up orders…</p>;

  const { totals, previous } = usage;
  const share = (n: number) => `${Math.round((n / Math.max(1, totals.orders)) * 100)}%`;
  const lostChange = change(totals.lost, previous.lost, days, true);
  const usedChange = change(totals.discounted, previous.discounted, days);
  const givenChange = change(totals.given, previous.given, days, true);
  const avgGiven = totals.discounted ? Math.round(totals.given / totals.discounted) : 0;
  const filtered = discount || collection;

  return (
    <>
      <div className="usage-filters">
        <div className="filters" role="group" aria-label="Time">
          {USAGE_RANGES.map((n) => (
            <button key={n} className="filter" aria-pressed={days === n} onClick={() => setDays(n)}>Last {n} days</button>
          ))}
        </div>
        <span className="usage-selects">
          <label className="sr" htmlFor="usage-discount">Discount</label>
          <select id="usage-discount" value={discount} onChange={(e) => setDiscount(e.target.value)}>
            <option value="">All discounts</option>
            {data.store.discounts.map((d) => <option key={d.id} value={d.id}>{d.id}</option>)}
          </select>
          <label className="sr" htmlFor="usage-collection">Collection</label>
          <select id="usage-collection" value={collection} onChange={(e) => setCollection(e.target.value)}>
            <option value="">All collections</option>
            {data.store.collections.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}
          </select>
          {filtered && <button className="btn ghost" onClick={() => { setDiscount(''); setCollection(''); }}>Clear filters</button>}
        </span>
      </div>
      <p className="caption muted demo-note">Demo data: a simulated order history, each order priced with the same rules as the audit.</p>

      <div className="stats">
        <StatTile label="Orders with a discount" value={totals.discounted} note={<>{share(totals.discounted)} of {totals.orders} orders. <span className={`delta ${usedChange.tone}`}>{usedChange.text}</span></>} />
        <StatTile label="Given in discounts" value={money(totals.given)} note={<>{money(avgGiven)} per order. <span className={`delta ${givenChange.tone}`}>{givenChange.text}</span></>} />
        <StatTile label="Lost below cost" tone={totals.lost ? 'leak' : 'clear'} value={money(totals.lost)} note={<>{plural(totals.lossOrders, { one: '{n} order.', other: '{n} orders.' })} <span className={`delta ${lostChange.tone}`}>{lostChange.text}</span></>} />
        <StatTile label="Sales with discounts" value={money(totals.sales)} note={`Kept after every discount, last ${days} days`} />
      </div>

      <ChartCard title="Orders with a discount, day by day" subtitle="Hover, or focus the chart and use the arrow keys, to see what was given and lost each day">
        <ColumnChart
          points={usageDays(usage, money)}
          tone="accent"
          unit={{ one: '{n} order with a discount', other: '{n} orders with a discount' }}
          summary={`Orders that used a discount each day for the last ${days} days, ${totals.discounted} in all.`}
        />
      </ChartCard>

      <div className="charts">
        <ChartCard title="Most used" subtitle="Orders that used each discount">
          <RankedBars
            tone="accent"
            empty="No discount was used with these filters."
            rows={usage.discounts.slice(0, 6).map((d) => ({
              id: d.id, label: d.id, value: d.uses, display: String(d.uses), detail: d.title, href: `#discounts/${encodeURIComponent(d.id)}`,
            }))}
            plainDetail
          />
        </ChartCard>
        <ChartCard title="Where you lost money" subtitle="Orders that sold below cost, by product and the discounts used">
          {usage.losses.length ? (
            <ul className="loss-list">
              {usage.losses.slice(0, 6).map((l) => (
                <li key={`${l.product}:${l.stack.join('+')}`}>
                  <a href={productHref(l.product)}>
                    <Thumb title={l.title} image={l.image} />
                    <span className="fix-main">
                      <strong>{l.title}</strong>
                      <span className="caption muted code">{l.stack.join(' + ')}</span>
                    </span>
                    <span className="loss-end">
                      <span className="danger-text num">−{money(l.lost)}</span>
                      <span className="caption muted">{plural(l.orders, { one: '{n} order', other: '{n} orders' })}</span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted chart-empty">No order sold below cost with these filters.</p>
          )}
        </ChartCard>
      </div>

      <section className="section" aria-labelledby="usage-table">
        <h2 id="usage-table">Every discount used</h2>
        {usage.discounts.length ? (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th scope="col">Discount</th>
                  <th scope="col" className="num">Orders</th>
                  <th scope="col" className="num hide-narrow">Sales</th>
                  <th scope="col" className="num">Given</th>
                  <th scope="col" className="num">Lost below cost</th>
                </tr>
              </thead>
              <tbody>
                {usage.discounts.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <a className="cell-link" href={`#discounts/${encodeURIComponent(d.id)}`}>
                        <span className="cell-main">
                          <strong className="code">{d.id}</strong>
                          <span className="caption muted">{d.title}</span>
                        </span>
                      </a>
                    </td>
                    <td className="num">{d.uses}</td>
                    <td className="num hide-narrow">{money(d.sales)}</td>
                    <td className="num">{money(d.given)}</td>
                    <td className={`num${d.lost ? ' danger-text' : ''}`}>{d.lost ? `${money(d.lost)} on ${plural(d.lossOrders, { one: '{n} order', other: '{n} orders' })}` : <span className="muted">None</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="card"><p className="muted">No discount was used with these filters.</p></div>
        )}
      </section>
    </>
  );
}

export function Calendar({ tab }: { tab?: string }) {
  const current = tab === 'schedule' ? 'schedule' : 'usage';
  return (
    <Page
      title="Calendar"
      wide
      lead={current === 'usage' ? 'How your discounts were used, what they gave away and where orders sold below cost.' : 'The next six weeks: what’s live each day, and what sells below cost while it is.'}
      action={
        <a className="btn primary with-icon" href="#discounts/:new">
          <Icon icon={Add01Icon} strong />
          Plan a promotion
        </a>
      }
    >
      <nav className="tabs" aria-label="Calendar views">
        {TABS.map(([key, label]) => (
          <a key={key} href={`#calendar/${key}`} aria-current={current === key ? 'page' : undefined}>{label}</a>
        ))}
      </nav>
      {current === 'usage' ? <UsageTab /> : <Schedule />}
    </Page>
  );
}

function Schedule() {
  const { data, money } = useApp();
  const [cal, setCal] = useState<CalendarData | null>(null);
  const [issues, setIssues] = useState<string[]>([]);

  useEffect(() => {
    let live = true;
    call('calendar', DAYS).then(
      (c) => live && setCal(c),
      (e) => live && setIssues(explainError(e)),
    );
    return () => {
      live = false;
    };
  }, [data]);

  const leakDays = cal
    ? cal.segments.filter((s) => s.leaks.length).reduce((n, s) => n + Math.round((s.end - s.start) / DAY), 0)
    : 0;

  return (
    <>
      <Issues issues={issues} />
      {!cal ? (
        <p className="muted" role="status">Checking each day…</p>
      ) : (
        <>
          <p className={`calendar-summary${leakDays ? ' leak' : ''}`} role="status">
            <Icon icon={leakDays ? DropletIcon : CheckmarkCircle02Icon} />
            {leakDays
              ? `Products sell below cost on ${plural(leakDays, { one: '{n} day', other: '{n} days' })} of the next ${DAYS}.`
              : `Nothing sells below cost on any day of the next ${DAYS}.`}
          </p>
          <ChartCard title="Products below cost, day by day" subtitle="Each column is one day, with the discounts live that day">
            <ColumnChart
              points={calendarDays(cal, DAYS, formatDay)}
              tone="leak"
              unit={{ one: '{n} product below cost', other: '{n} products below cost' }}
              summary={leakDays ? `Products selling below cost each day for the next ${DAYS} days, on ${leakDays} of them.` : `No product sells below cost on any of the next ${DAYS} days.`}
            />
          </ChartCard>
          {cal.discounts.length > 0 && (
            <ChartCard title="When each discount runs" subtitle="Bars show the days a discount is live">
              <Timeline cal={cal} />
            </ChartCard>
          )}
          <div className="section">
            <h2>Day by day</h2>
            <ul className="stretches">
              {cal.segments.map((s) => (
                <li key={s.start} className={`stretch${s.leaks.length ? ' leak' : ''}`}>
                  <div className="stretch-head">
                    <strong>{formatStretch(s.start, s.end)}</strong>
                    <span className={s.leaks.length ? 'danger-text' : 'muted'}>
                      {s.leaks.length ? plural(s.leaks.length, { one: '{n} product below cost', other: '{n} products below cost' }) : 'Nothing below cost'}
                    </span>
                  </div>
                  <p className="caption muted">
                    {s.active.length ? <>Live: <span className="code">{s.active.join(', ')}</span></> : 'No discounts live'}
                  </p>
                  {s.leaks.length > 0 && (
                    <Disclosure summary={plural(s.leaks.length, { one: 'See the product', other: 'See the {n} products' })}>
                      <ul className="rows">
                        {s.leaks.slice(0, 10).map((l) => (
                          <li key={l.id}>
                            <a className="row" href={productHref(l.id)}>
                              <span className="body">
                                <strong>{l.title}</strong>
                                <span className="caption code">{l.stack.join(' + ')}</span>
                              </span>
                              <span className="end danger-text num">Loses {money(l.loss)}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </Disclosure>
                  )}
                </li>
              ))}
            </ul>
            {cal.truncated && <p className="caption">Discounts change too often to check every day after {formatDay(cal.segments.at(-1)!.end)}.</p>}
          </div>
        </>
      )}
    </>
  );
}
