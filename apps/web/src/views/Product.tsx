import Add01Icon from '@hugeicons/core-free-icons/Add01Icon';
import ArrowDown01Icon from '@hugeicons/core-free-icons/ArrowDown01Icon';
import ArrowRight01Icon from '@hugeicons/core-free-icons/ArrowRight01Icon';
import Copy01Icon from '@hugeicons/core-free-icons/Copy01Icon';
import DiscountTag01Icon from '@hugeicons/core-free-icons/DiscountTag01Icon';
import Tick02Icon from '@hugeicons/core-free-icons/Tick02Icon';
import Link01Icon from '@hugeicons/core-free-icons/Link01Icon';
import Undo02Icon from '@hugeicons/core-free-icons/Undo02Icon';
import ViewIcon from '@hugeicons/core-free-icons/ViewIcon';
import StarIcon from '@hugeicons/core-free-icons/StarIcon';
import Wrench01Icon from '@hugeicons/core-free-icons/Wrench01Icon';
import { Fragment, useEffect, useRef, useState, type FormEvent } from 'react';
import { describeChange, parseMoney, UNKNOWN_TEXT } from '../../../../packages/core/src/format.ts';
import { changeId, type Fix } from '../../../../packages/core/src/fixes.ts';
import type { Explained, ProductDetail } from '../../../../packages/core/src/workspace.ts';
import { editable, useApp } from '../context.ts';
import { call, explainError } from '../engine.ts';
import { Disclosure, Icon, Issues, MoreMenu, Page, plural, Sheet, StateBadge } from '../ui.tsx';

const KIND = { price: '', product: 'product', order: 'order', shipping: 'you pay shipping' } as const;

function Receipt({ explained }: { explained: Explained }) {
  const { money } = useApp();
  const { outcome, lines } = explained;
  const margin = outcome.net - outcome.cost;
  return (
    <>
      {outcome.stack.length > 0 && (
        <p className="stack">
          {lines.slice(1).map(({ label: code }, i) => (
            <Fragment key={code}>
              {i > 0 && <span aria-hidden="true">+</span>}
              <span className="chip">{code}</span>
            </Fragment>
          ))}
        </p>
      )}
      <dl className="receipt">
        {lines.map((line, i) => (
          <div key={i}>
            <dt>{line.kind === 'price' ? line.label : `${line.label}, ${KIND[line.kind]}`}</dt>
            <dd>{money(line.amount)}</dd>
          </div>
        ))}
        <div className="total">
          <dt>You keep</dt>
          <dd>{money(outcome.net)}</dd>
        </div>
        <div>
          <dt>{outcome.qty === 1 ? 'It costs you' : `It costs you, for ${outcome.qty}`}</dt>
          <dd>{money(outcome.cost)}</dd>
        </div>
        <div className={margin < 0 ? 'loss' : 'total'}>
          <dt>{margin < 0 ? 'You lose' : 'You earn'}</dt>
          <dd>{money(Math.abs(margin))}</dd>
        </div>
      </dl>
    </>
  );
}

function sideEffects(fix: Fix): string {
  if (!fix.breaks.length) return 'No profitable combination is affected.';
  return `${plural(fix.breaks.length, {
    one: 'Side effect: {n} profitable combination stops working',
    other: 'Side effect: {n} profitable combinations stop working',
  })}${fix.breaks.length === 1 ? ` (${fix.breaks[0].join(' + ')})` : ''}.`;
}

function FixSteps({ fix }: { fix: Fix }) {
  return (
    <ol className={fix.changes.length > 1 ? 'steps' : 'section'}>
      {fix.changes.map((c, i) => {
        const { title: what, setting } = describeChange(c);
        return (
          <li key={i}>
            <h3>{what}</h3>
            <p className="caption muted">{setting}</p>
          </li>
        );
      })}
    </ol>
  );
}

type FixOrder = 'recommended' | 'reach' | 'fewest';
const FIX_ORDER: Record<FixOrder, string> = {
  recommended: 'Recommended first',
  reach: 'Fixes the most products first',
  fewest: 'Fewest changes first',
};

/** Every way to fix this product as a list of actions; each one opens to show what it changes and its side effects. */
function FixOptions({ fixes, id, product, current, order, onPreview }: { fixes: Fix[]; id: string; product: string; current?: string; order: FixOrder; onPreview: (id: string) => void }) {
  const { data, change } = useApp();
  const others = (f: Fix) => f.closes.filter((closed) => closed !== id).length;
  const rank = (f: Fix) => fixes.indexOf(f);
  const sorted = fixes.slice().sort((a, b) =>
    (order === 'reach' ? others(b) - others(a) : order === 'fewest' ? a.changes.length - b.changes.length : 0) || rank(a) - rank(b));
  return (
    <ul className="fix-options">
      {sorted.map((f) => {
        const i = rank(f);
        const listed = data.app.checklist.some((item) => !item.done && item.id === changeId(f.changes));
        const more = others(f);
        return (
          <li key={f.id}>
            <details className={`fix-option${i === 0 ? ' recommended' : ''}`}>
              <summary>
                <span className="fix-option-mark" aria-hidden="true">{i === 0 ? <Icon icon={StarIcon} size={15} strong /> : i + 1}</span>
                <span className="fix-option-main">
                  <strong>
                    {describeChange(f.changes[0]).title}
                    {f.changes.length > 1 ? plural(f.changes.length - 1, { one: ' and {n} more change', other: ' and {n} more changes' }) : ''}
                  </strong>
                  <span className="fix-option-tags">
                    {i === 0 && <span className="badge accent">Recommended</span>}
                    {f.id === current && <span className="badge">Previewing</span>}
                    {listed && <span className="badge">On your checklist</span>}
                    <span className={`caption ${f.breaks.length ? 'muted' : 'good-text'}`}>
                      {f.breaks.length ? plural(f.breaks.length, { one: 'Breaks {n} profitable combination', other: 'Breaks {n} profitable combinations' }) : 'No side effects'}
                    </span>
                    {more > 0 && <span className="caption good-text">{plural(more, { one: 'Also fixes {n} product', other: 'Also fixes {n} products' })}</span>}
                  </span>
                </span>
                <Icon icon={ArrowDown01Icon} strong />
              </summary>
              <div className="fix-option-body">
                <p className="caption muted">What it changes, and where:</p>
                <FixSteps fix={f} />
                <ul className="fix-facts caption">
                  <li className={f.breaks.length ? 'muted' : 'good-text'}>{sideEffects(f)}</li>
                  {f.breaks.length > 1 && <li className="muted">{f.breaks.slice(0, 4).map((b) => b.join(' + ')).join(', ')}{f.breaks.length > 4 ? ', …' : ''}</li>}
                  {more > 0 && <li className="good-text">{plural(more, { one: 'Also fixes {n} other product.', other: 'Also fixes {n} other products.' })}</li>}
                </ul>
                <div className="actions">
                  <button className="btn with-icon" onClick={() => onPreview(f.id)}><Icon icon={ViewIcon} />Preview</button>
                  {listed ? (
                    <a className="btn" href="#checklist">View checklist</a>
                  ) : (
                    <button className={`btn with-icon${i === 0 ? ' primary' : ''}`} onClick={() => change(() => call('addToChecklist', f.changes, product), 'Fix added to your checklist')}>
                      <Icon icon={Add01Icon} strong />
                      Add to checklist
                    </button>
                  )}
                </div>
              </div>
            </details>
          </li>
        );
      })}
    </ul>
  );
}

function CostForm({ id, cost, open }: { id: string; cost: number | null; open: boolean }) {
  const { change } = useApp();
  const [value, setValue] = useState(cost === null ? '' : editable(cost));
  const [error, setError] = useState('');
  const input = useRef<HTMLInputElement>(null);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const parsed = parseMoney(value);
    if (parsed === null) {
      setError('Enter what one item costs you, like 24.50');
      input.current?.focus();
      return;
    }
    setError('');
    void change(() => call('setCost', id, parsed), 'Cost saved and audit updated');
  };

  const form = (
    <form className="section" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="cost">Cost per item</label>
        <input id="cost" name="cost" ref={input} inputMode="decimal" autoComplete="off" placeholder="24.50" value={value} onChange={(e) => setValue(e.target.value)} aria-invalid={!!error || undefined} aria-describedby={error ? 'cost-error' : undefined} />
        {error && <p className="error" id="cost-error">{error}</p>}
      </div>
      <div className="actions">
        <button className={open ? 'btn primary' : 'btn'} type="submit">Save cost</button>
      </div>
    </form>
  );
  return open ? <div className="card">{form}</div> : <Disclosure summary="Change the cost">{form}</Disclosure>;
}

export function Product({ id }: { id: string }) {
  const { data, change, money, notify } = useApp();
  const [order, setOrder] = useState<FixOrder>('recommended');
  const [detail, setDetail] = useState<ProductDetail | null>(null);
  const [issues, setIssues] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string | null>(null);
  const [previewing, setPreviewing] = useState(false);
  const [sheet, setSheet] = useState(false);
  const refocus = useRef(false);

  useEffect(() => {
    let current = true;
    call('product', id, previewing && chosen ? chosen : undefined).then(
      (next) => {
        if (!current) return;
        setIssues([]);
        setDetail(next);
      },
      (error) => {
        if (!current) return;
        if (previewing) {
          setPreviewing(false);
          setChosen(null);
        } else setIssues(explainError(error));
      },
    );
    return () => {
      current = false;
    };
  }, [id, data, previewing, chosen]);

  const row = data.audit.variants.find((v) => v.id === id);

  useEffect(() => {
    if (detail && refocus.current) {
      refocus.current = false;
      document.getElementById('preview-toggle')?.focus();
    }
  }, [detail]);

  if (!row) {
    return (
      <Page title="Product not found" lead="It may have been replaced by an import." back={{ href: '#audit', label: 'Margin leaks' }}>
        <div className="actions"><a className="btn primary" href="#products">See all products</a></div>
      </Page>
    );
  }

  const { state, worst } = row;
  // No discount setting can fix a price that is already under the cost.
  const pricedBelowCost = row.cost !== null && row.price < row.cost;
  const loss = worst ? worst.cost - worst.net : 0;
  const stacked = worst?.stack.length ?? 0;

  const title = state === 'leak' ? `${row.title} loses ${money(loss)}` : row.title;
  let lead: string;
  if (state === 'leak') {
    lead = stacked && !pricedBelowCost
      ? plural(stacked, {
          one: `{n} discount is enough to bring it below the ${money(worst!.cost / worst!.qty)} it costs you.`,
          other: `{n} discounts can be used together, and then it sells below the ${money(worst!.cost / worst!.qty)} it costs you.`,
        })
      : 'Its price is lower than its cost, even with no discount. Discounts make the loss bigger.';
  } else if (state === 'unknown') lead = row.unknown.map((u) => UNKNOWN_TEXT[u]).join(' ');
  else if (state === 'thin') lead = 'It stays above cost, but below the margin you set.';
  else lead = 'No discount stack in the modeled rules sells it below cost.';

  const fixes = detail?.fixes ?? [];
  const fix: Fix | undefined = fixes.find((f) => f.id === chosen) ?? fixes[0];
  const preview = previewing && detail?.preview?.fix.id === fix?.id ? detail?.preview : null;
  const shown = preview ? preview.worst : detail?.worst;
  const listed = fix && data.app.checklist.some((item) => !item.done && item.id === changeId(fix.changes));

  const togglePreview = () => {
    refocus.current = true;
    if (!preview && fix) setChosen(fix.id);
    setPreviewing(!preview);
  };

  return (
    <Page title={title} lead={lead} back={{ href: '#audit', label: 'Margin leaks' }}>
      <Issues issues={issues} />

      {shown && (
        <section className={`card${preview ? ' tinted' : ''}`} aria-labelledby="receipt-title" aria-live="polite">
          <div className="card-head">
            <h2 id="receipt-title">{preview ? 'After the fix, at worst' : state === 'leak' ? 'How the money goes' : 'The worst case'}</h2>
            {preview ? <span className="badge">Preview, nothing changed</span> : <StateBadge state={state} />}
          </div>
          <Receipt explained={shown} />
        </section>
      )}

      {state === 'leak' && !fix && !issues.length && (
        <section className="card" aria-labelledby="fix-title" aria-busy={!detail}>
          <h2 id={detail ? 'fix-title' : undefined}>{detail ? 'How to fix it' : 'Finding the smallest fix…'}</h2>
          {detail && (
            <>
              <p>
                {pricedBelowCost
                  ? `Raise the price above ${money(row.cost!)}, or correct the cost if it’s wrong. No discount setting can fix this.`
                  : 'No single setting closes this. Review the discounts in the stack above.'}
              </p>
              <div className="actions"><a className="btn" href="#discounts">Review discounts</a></div>
            </>
          )}
        </section>
      )}

      {state === 'leak' && fix && (
        <section className="card fix-card" aria-labelledby="fix-title">
          <div className="card-head">
            <h2 id="fix-title">How to fix it</h2>
            <span className="card-head-end">
              {fix.id === fixes[0]?.id ? <span className="badge accent"><Icon icon={StarIcon} size={14} strong />Recommended</span> : <span className="badge">Option {fixes.indexOf(fix) + 1}</span>}
              <MoreMenu label="More fix options">
                <button
                  onClick={async () => {
                    const steps = fix.changes.map((c, i) => {
                      const d = describeChange(c);
                      return `${i + 1}. ${d.title} (${d.setting})`;
                    });
                    try {
                      await navigator.clipboard.writeText([`Fix for ${row.title}:`, ...steps].join('\n'));
                      notify('Steps copied');
                    } catch {
                      notify('Couldn’t copy the steps');
                    }
                  }}
                >
                  <Icon icon={Copy01Icon} />Copy the steps
                </button>
                {(worst?.stack ?? []).map((code) => (
                  <a key={code} href={`#discounts/${encodeURIComponent(code)}`}><Icon icon={DiscountTag01Icon} />Open {code}</a>
                ))}
                {row.cost !== null && <a href="#costs"><Icon icon={Wrench01Icon} />Correct the cost</a>}
              </MoreMenu>
            </span>
          </div>
          <FixSteps fix={fix} />
          <p className="muted">{sideEffects(fix)}</p>
          <div className="actions">
            <button id="preview-toggle" className={`btn with-icon${preview ? '' : ' primary'}`} onClick={togglePreview}>
              <Icon icon={preview ? Undo02Icon : ViewIcon} strong />
              {preview ? 'End preview' : 'Preview fix'}
            </button>
            {listed ? (
              <a className={`btn${preview ? ' primary' : ''}`} href="#checklist">View checklist</a>
            ) : (
              <button
                className={`btn with-icon${preview ? ' primary' : ''}`}
                onClick={() => change(() => call('addToChecklist', fix.changes, row.title), 'Fix added to your checklist')}
              >
                <Icon icon={Add01Icon} strong />
                Add to checklist
              </button>
            )}
          </div>
          {fixes.length > 1 && (
            <button id="all-fixes" className="fix-more" onClick={() => setSheet(true)}>
              <Icon icon={Wrench01Icon} size={20} />
              <span className="fix-more-main">
                <strong>{plural(fixes.length - 1, { one: 'See {n} other way to fix it', other: 'See {n} other ways to fix it' })}</strong>
                <span className="caption muted">Compare what each one changes and its side effects</span>
              </span>
              <Icon icon={ArrowRight01Icon} />
            </button>
          )}
          <Sheet
            open={sheet}
            onClose={() => setSheet(false)}
            title={`Ways to fix ${row.title}`}
            description={`${plural(fixes.length, { one: '{n} action', other: '{n} actions' })}, ${FIX_ORDER[order].toLowerCase()}. Open one to see what it changes.`}
            actions={
              <MoreMenu label="Sort and more">
                {(Object.keys(FIX_ORDER) as FixOrder[]).map((key) => (
                  <button key={key} role="menuitemradio" aria-checked={order === key} onClick={() => setOrder(key)}>
                    <span className="menu-check">{order === key && <Icon icon={Tick02Icon} />}</span>
                    {FIX_ORDER[key]}
                  </button>
                ))}
                <a href="#discounts" onClick={() => setSheet(false)}><Icon icon={DiscountTag01Icon} />Review all discounts</a>
              </MoreMenu>
            }
          >
            <FixOptions
              fixes={fixes}
              id={id}
              order={order}
              product={row.title}
              current={preview ? fix.id : undefined}
              onPreview={(fixId) => {
                setSheet(false);
                refocus.current = true;
                setChosen(fixId);
                setPreviewing(true);
              }}
            />
          </Sheet>
        </section>
      )}

      {state === 'unknown' && row.unknown.includes('missing_cost') && <CostForm id={id} cost={null} open />}
      {state === 'unknown' && !row.unknown.includes('missing_cost') && (
        <div className="actions"><a className="btn primary" href="#discounts">Review discounts</a></div>
      )}

      <div className="section">
        {!!detail?.worst?.pairs.length && (
          <Disclosure summary="Why can these be used together?">
            <ul className="facts">
              {detail.worst.pairs.map((pair) => (
                <li key={pair.key}>
                  <span className="stack">
                    <span className="chip">{pair.left}</span>
                    <Icon icon={Link01Icon} size={15} />
                    <span className="chip">{pair.right}</span>
                  </span>
                  <span className="caption muted">{pair.rule}</span>
                </li>
              ))}
            </ul>
            <p className="caption muted">A stack works only when every pair in it combines.</p>
            <details>
              <summary className="caption">Show the Relate query</summary>
              <pre>{detail.query}</pre>
            </details>
          </Disclosure>
        )}
        {row.cost !== null && <CostForm id={id} cost={row.cost} open={false} key={row.cost} />}
      </div>
    </Page>
  );
}
