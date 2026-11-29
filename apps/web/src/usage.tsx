// Discount use over time, for the dashboard and the Calendar's Usage tab.
import { useEffect, useState } from 'react';
import type { Usage, UsageFilter } from '../../../packages/core/src/usage.ts';
import type { ColumnPoint } from './charts.tsx';
import { formatDay, useApp } from './context.ts';
import { call } from './engine.ts';
import { plural } from './ui.tsx';

export function useUsage(filter: UsageFilter): Usage | null {
  const { data } = useApp();
  const [usage, setUsage] = useState<Usage | null>(null);
  const key = JSON.stringify(filter);
  useEffect(() => {
    let live = true;
    call('usage', filter).then((u) => live && setUsage(u), () => live && setUsage(null));
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, key]);
  return usage;
}

/** One column per day: orders that used a discount, with the money lost that day in the tooltip. */
export function usageDays(usage: Usage, money: (minor: number) => string): ColumnPoint[] {
  const long = usage.days.length > 31;
  // The first day gets a label only when the first Monday's label is far enough away not to collide with it.
  const firstMonday = usage.days.findIndex((d) => new Date(d.start).getDay() === 1);
  const labelFirst = firstMonday === -1 || firstMonday >= 3;
  return usage.days.map((d, i) => {
    const date = new Date(d.start);
    const monday = date.getDay() === 1;
    return {
      key: String(d.start),
      label: formatDay(d.start),
      tick: long ? (date.getDate() === 1 ? date.toLocaleString('en', { month: 'short' }) : '') : (i === 0 && labelFirst) || monday ? `${date.getDate()} ${date.toLocaleString('en', { month: 'short' })}` : '',
      value: d.discounted,
      detail: d.lost ? `${money(d.lost)} lost on ${plural(d.lossOrders, { one: '{n} order', other: '{n} orders' })}` : `${money(d.given)} given`,
    };
  });
}

/** “Up 12% on the previous 30 days”, and whether that change is good news. */
export function change(now: number, before: number, days: number, moreIsBad = false): { text: string; tone: 'good' | 'bad' | 'flat' } {
  if (!before) return { text: now ? `New in the last ${days} days` : 'No change', tone: 'flat' };
  const pct = Math.round(((now - before) / before) * 100);
  if (pct === 0) return { text: `Same as the previous ${days} days`, tone: 'flat' };
  const up = pct > 0;
  return { text: `${up ? 'Up' : 'Down'} ${Math.abs(pct)}% on the previous ${days} days`, tone: up === moreIsBad ? 'bad' : 'good' };
}
