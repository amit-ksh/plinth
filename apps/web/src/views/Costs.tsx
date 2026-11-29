import { useMemo, useState, type FormEvent } from 'react';
import { parseMoney } from '../../../../packages/core/src/format.ts';
import { editable, productHref, useApp } from '../context.ts';
import { call } from '../engine.ts';
import { Filters, Page, plural, Thumb } from '../ui.tsx';

/** Costs for many products at once: the step that turns “Can’t check” into an answer. */
export function Costs() {
  const { data, change, money } = useApp();
  const variants = data.store.variants;
  const missing = variants.filter((v) => v.cost === null);
  const [show, setShow] = useState<'missing' | 'all'>(missing.length ? 'missing' : 'all');
  // Only what the merchant typed; untouched rows keep their saved cost.
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [percent, setPercent] = useState('50');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const names = useMemo(() => new Map(data.store.collections.map((c) => [c.id, c.title])), [data.store.collections]);

  const rows = (show === 'missing' ? variants.filter((v) => v.cost === null || v.id in typed) : variants)
    .slice()
    .sort((a, b) => Number(a.cost !== null) - Number(b.cost !== null) || a.title.localeCompare(b.title, 'en', { numeric: true }));
  const value = (id: string, cost: number | null) => typed[id] ?? (cost === null ? '' : editable(cost));
  const edits = Object.entries(typed).filter(([id, text]) => {
    const saved = variants.find((v) => v.id === id)!.cost;
    return text.trim() !== (saved === null ? '' : editable(saved));
  });

  const fill = () => {
    const pct = Number(percent);
    if (!Number.isFinite(pct) || pct <= 0 || pct >= 100) return;
    const next = { ...typed };
    for (const v of rows) if (v.cost === null && !next[v.id]?.trim()) next[v.id] = editable(Math.round((v.price * pct) / 100));
    setTyped(next);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const bad: Record<string, string> = {};
    const costs = edits.map(([id, text]) => {
      const cost = text.trim() === '' ? null : parseMoney(text);
      if (cost === null && text.trim() !== '') bad[id] = 'Enter an amount, like 24.50';
      return { id, cost };
    });
    setErrors(bad);
    if (Object.keys(bad).length) {
      document.getElementById(`cost-${Object.keys(bad)[0]}`)?.focus();
      return;
    }
    const filled = costs.filter((c) => c.cost !== null).length;
    if (await change(() => call('setCosts', costs), plural(filled || costs.length, { one: '{n} cost saved and the audit updated', other: '{n} costs saved and the audit updated' }))) setTyped({});
  };

  return (
    <Page
      title={missing.length ? plural(missing.length, { one: '{n} product needs a cost', other: '{n} products need a cost' }) : 'Every product has a cost'}
      lead="Plinth can only tell a discount takes a product below cost when it knows the cost. Enter what one item costs you."
      back={{ href: '#home', label: 'Dashboard' }}
      wide
    >
      <form className="section" onSubmit={submit} noValidate>
        <div className="costs-tools">
          <Filters
            label="Show products"
            value={show}
            onChange={setShow}
            options={[
              { key: 'missing', label: 'Missing a cost', count: missing.length },
              { key: 'all', label: 'All products', count: variants.length },
            ]}
          />
          {missing.length > 0 && (
            <div className="costs-fill">
              <label htmlFor="fill-percent">Fill empty costs with</label>
              <span className="suffix-field">
                <input id="fill-percent" inputMode="numeric" autoComplete="off" value={percent} onChange={(e) => setPercent(e.target.value)} />
                <span aria-hidden="true">%</span>
              </span>
              <span className="caption muted">of price</span>
              <button className="btn" type="button" onClick={fill}>Fill</button>
            </div>
          )}
        </div>
        {data.app.shopify && <p className="caption muted">Saved in Plinth for the audit. Shopify keeps its own cost per item on each product.</p>}

        {rows.length ? (
          <div className="table-wrap">
            <table className="table costs-table">
              <thead>
                <tr>
                  <th scope="col">Product</th>
                  <th scope="col" className="hide-narrow">Collection</th>
                  <th scope="col" className="num">Price</th>
                  <th scope="col">Cost per item</th>
                  <th scope="col" className="num hide-phone">Margin</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => {
                  const text = value(v.id, v.cost);
                  const cost = text.trim() ? parseMoney(text) : null;
                  const margin = cost !== null && v.price > 0 ? Math.round(((v.price - cost) / v.price) * 100) : null;
                  return (
                    <tr key={v.id}>
                      <td>
                        <a className="product-cell" href={productHref(v.id)}>
                          <Thumb title={v.title} image={v.image} />
                          <strong>{v.title}</strong>
                        </a>
                      </td>
                      <td className="hide-narrow muted">{v.collections.map((c) => names.get(c) ?? c).join(', ')}</td>
                      <td className="num">{money(v.price)}</td>
                      <td>
                        <label className="sr" htmlFor={`cost-${v.id}`}>Cost per item for {v.title}</label>
                        <input
                          id={`cost-${v.id}`}
                          className="cost-input"
                          inputMode="decimal"
                          autoComplete="off"
                          placeholder="No cost"
                          value={text}
                          onChange={(e) => setTyped({ ...typed, [v.id]: e.target.value })}
                          aria-invalid={!!errors[v.id] || undefined}
                          aria-describedby={errors[v.id] ? `cost-${v.id}-error` : undefined}
                        />
                        {errors[v.id] && <p className="error" id={`cost-${v.id}-error`}>{errors[v.id]}</p>}
                      </td>
                      <td className={`num hide-phone${margin !== null && margin < 0 ? ' danger-text' : ''}`}>{margin === null ? <span className="muted">–</span> : `${margin}%`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="muted">Every product has a cost. Switch to All products to change one.</p>
        )}

        <div className="actions costs-actions">
          <button className="btn primary" type="submit" aria-disabled={!edits.length || undefined} disabled={!edits.length}>
            {edits.length ? plural(edits.length, { one: 'Save {n} cost', other: 'Save {n} costs' }) : 'Save costs'}
          </button>
          {edits.length > 0 && <button className="btn ghost" type="button" onClick={() => { setTyped({}); setErrors({}); }}>Discard</button>}
        </div>
      </form>
    </Page>
  );
}
