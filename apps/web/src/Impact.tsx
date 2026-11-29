// The live panel beside the discount form: as the form changes, which discounts this one stacks with and the lowest
// price each product can then sell at. Every check runs in a scratch graph; nothing is saved.
import { useEffect, useState } from 'react';
import type { Discount } from '../../../packages/core/src/types.ts';
import type { Affected, PromotionCheck } from '../../../packages/core/src/workspace.ts';
import { productHref, useApp } from './context.ts';
import { call, explainError } from './engine.ts';
import { plural, Thumb } from './ui.tsx';

const CLASS = { product: 'product', order: 'order', shipping: 'shipping' } as const;
const ROWS = 6;
// A draft can be checked before it has a code.
const PLACEHOLDER = 'NEW-DISCOUNT';

function PriceRow({ a }: { a: Affected }) {
  const { money } = useApp();
  const unit = Math.round(a.outcome.net / a.outcome.qty);
  const margin = a.cost === null ? null : Math.round((a.outcome.net - a.outcome.cost) / a.outcome.qty);
  return (
    <li>
      <a className="impact-row" href={productHref(a.id)}>
        <Thumb title={a.title} image={a.image} />
        <span className="fix-main">
          <strong>{a.title}</strong>
          <span className="caption muted code">{a.outcome.stack.map((id) => (id === PLACEHOLDER ? 'this discount' : id)).join(' + ')}</span>
        </span>
        <span className="impact-price">
          <s className="num">{money(a.price)}</s>
          <strong className={`num ${a.state}`}>{money(unit)}</strong>
          <span className={`caption ${a.state === 'leak' ? 'danger-text' : 'muted'}`}>
            {margin === null ? 'No cost' : margin < 0 ? `Loses ${money(-margin)}` : `Keeps ${money(margin)}`}
          </span>
        </span>
      </a>
    </li>
  );
}

export function Impact({ draft, originalId }: { draft: Discount | null; originalId?: string }) {
  const { data } = useApp();
  const [check, setCheck] = useState<PromotionCheck | null>(null);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  const key = JSON.stringify(draft);

  useEffect(() => {
    if (!draft) {
      setCheck(null);
      return;
    }
    let live = true;
    setBusy(true);
    const timer = setTimeout(() => {
      const named = { ...draft, id: draft.id || PLACEHOLDER, title: draft.title || draft.id || PLACEHOLDER };
      call('checkDiscount', named, originalId).then(
        (c) => {
          if (!live) return;
          setCheck(c);
          setProblem('');
          setBusy(false);
        },
        (e) => {
          if (!live) return;
          setProblem(explainError(e).join('. '));
          setBusy(false);
        },
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, data, originalId]);

  const affected = check?.affected ?? [];
  const leaks = affected.filter((a) => a.state === 'leak').length;
  const thin = affected.filter((a) => a.state === 'thin').length;
  const shown = all ? affected : affected.slice(0, ROWS);

  return (
    <aside className="impact" aria-labelledby="impact-title" aria-busy={busy || undefined}>
      <div className="impact-head">
        <h2 id="impact-title"><span className="live-dot" aria-hidden="true" />Live impact</h2>
        <span className="caption muted">Updates as you type</span>
      </div>

      {!draft ? (
        <p className="muted">Fill in the amount to see which products it reaches and what they would sell for.</p>
      ) : problem ? (
        <p className="error">{problem}</p>
      ) : !check ? (
        <p className="muted" role="status">Checking…</p>
      ) : (
        <>
          <div className={`impact-verdict${leaks ? ' leak' : thin ? ' thin' : ''}`} role="status">
            <strong>
              {leaks
                ? plural(leaks, { one: 'Sells {n} product below cost', other: 'Sells {n} products below cost' })
                : thin
                  ? plural(thin, { one: 'Takes {n} product below its minimum margin', other: 'Takes {n} products below their minimum margin' })
                  : affected.length ? 'Every product stays above cost' : 'Reaches no product yet'}
            </strong>
            <span className="caption">
              {plural(affected.length, { one: 'Applies to {n} product', other: 'Applies to {n} products' })}
              {check.blocked ? '. Your guardrails will block this save.' : ''}
            </span>
          </div>

          <section aria-labelledby="impact-stacks">
            <h3 id="impact-stacks">Can be used together with</h3>
            {check.stacksWith.length ? (
              <ul className="stack-chips">
                {check.stacksWith.map((d) => (
                  <li key={d.id} className="stack-chip" title={d.title}>
                    <span className={`class-dot ${d.class}`} aria-hidden="true" />
                    <span className="code">{d.id}</span>
                    <span className="muted">{CLASS[d.class]}, {plural(d.products, { one: 'on {n} product', other: 'on {n} products' })}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="caption muted">Nothing. It’s used on its own, so it can’t stack into a deeper discount.</p>
            )}
          </section>

          {affected.length > 0 && (
            <section aria-labelledby="impact-prices">
              <h3 id="impact-prices">Lowest price, with everything it stacks with</h3>
              <ul className="impact-rows">
                {shown.map((a) => <PriceRow a={a} key={a.id} />)}
              </ul>
              {affected.length > ROWS && (
                <button className="btn ghost" onClick={() => setAll(!all)}>
                  {all ? 'Show fewer' : `Show all ${affected.length}`}
                </button>
              )}
            </section>
          )}
        </>
      )}
    </aside>
  );
}
