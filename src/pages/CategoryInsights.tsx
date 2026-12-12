import { useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import api from '../api/axios';
import CartoonIcon, { CartoonTile } from '../components/CartoonIcon';
import { Sticker } from '../components/cartoon';
import { categoryKind, itemKind } from '../utils/cartoonKinds';
import { Bridge, Rhythm, Sparkline, Treemap } from '../components/CategoryCharts';
import { perUnit } from '../utils/unitPrice';

type Status = 'new' | 'back' | 'skipped' | 'up' | 'down' | 'same';
interface Thing {
  key: string; name: string; itemId?: string;
  thisMonth: number; lastMonth: number; timesThisMonth: number;
  firstBought: string; lastBought: string; status: Status;
  recurring: boolean; monthsOfLastFour: number; avgPerMonth: number;
  unit: string; rateNow: number | null; ratePrev: number | null; ratePrevDate: string | null;
  rateByMonth: (number | null)[]; baseNow: number; buyDates: string[]; gapDays: number | null;
}
interface Insights {
  month: string;
  category: { _id: string; name: string; icon?: string; type: 'income' | 'expense'; isSavings?: boolean };
  months: { month: string; total: number; yours: number; count: number }[];
  total: number; yours: number; count: number; lastMonthTotal: number; average: number | null; averageOf: number;
  /** This month's basket at today's prices vs the same quantities at each item's previous price. */
  inflation: { change: number; items: number; now: number; then: number } | null;
  things: Thing[];
}

/** First-time chips shown before "+N more". */
const NEW_SHOWN = 6;
const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const label = (key: string, long = false) => {
  const [y, m] = key.split('-').map(Number);
  return long ? `${MONTH_NAMES[m - 1]} ${y}` : MONTH_NAMES[m - 1];
};
const shift = (key: string, by: number) => {
  const [y, m] = key.split('-').map(Number);
  const d = new Date(y, m - 1 + by, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};
const thisMonthKey = () => shift(`${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`, 0);
const money = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const shortDate = (iso: string) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
const pct = (now: number, then: number) => (then > 0 ? Math.round(((now - then) / then) * 100) : null);

/** "▲ 23% vs Nov": up is red for spending (more out), down is green. */
function Delta({ now, then, against }: { now: number; then: number | null; against: string }) {
  if (then === null || then <= 0) return <span className="ci-delta is-flat">No {against} to compare</span>;
  const p = pct(now, then)!;
  const tone = p === 0 ? 'is-flat' : p > 0 ? 'is-up' : 'is-down';
  return (
    <span className={`ci-delta ${tone}`}>
      {p === 0 ? '=' : p > 0 ? '▲' : '▼'} {Math.abs(p)}% vs {against}
      <small>{money(then)}</small>
    </span>
  );
}

function Panel({ title, icon, hint, children }: { title: string; icon: string; hint?: string; children: ReactNode }) {
  return (
    <section className="cartoon-panel ci-panel">
      <div className="ci-panel-head">
        <h2 className="cartoon-section-title flex items-center gap-2"><CartoonIcon kind={icon} size={30} />{title}</h2>
        {hint && <span className="cartoon-pill">{hint}</span>}
      </div>
      {children}
    </section>
  );
}

const thingIcon = (t: Thing, fallback: string) => <CartoonIcon kind={itemKind(t.name) ?? fallback} size={32} />;

/** /categories/:id?month=YYYY-MM: the insights as a page of their own, with a back link and month arrows. */
export default function CategoryInsights() {
  const { id } = useParams();
  const [params, setParams] = useSearchParams();
  const month = /^\d{4}-\d{2}$/.test(params.get('month') ?? '') ? params.get('month')! : thisMonthKey();
  return (
    <CategoryInsightsView id={id!} month={month}
      onMonth={(key) => setParams(key === thisMonthKey() ? {} : { month: key }, { replace: true })} />
  );
}

/**
 * One category, one month, next to the months before it: the trend, why it moved, where the money
 * went, what's new, what repeats, personal price change and restock rhythm. A page of its own
 * (Categories → tap one), or `embedded` inside Analysis, which owns the month.
 */
export function CategoryInsightsView({ id, month, onMonth, embedded }: {
  id: string; month: string; onMonth: (month: string) => void; embedded?: boolean;
}) {
  const [data, setData] = useState<Insights | null>(null);
  // The request (category + month) that failed, so a new month starts clean without resetting state in the effect.
  const [failed, setFailed] = useState<string | null>(null);
  const request = `${id}|${month}`;
  const error = failed === request;
  const [allNew, setAllNew] = useState(false);

  useEffect(() => {
    let live = true;
    api.get(`/categories/${id}/insights`, { params: { month } })
      .then(({ data: d }) => { if (live) setData(d); })
      .catch(() => { if (live) setFailed(`${id}|${month}`); });
    return () => { live = false; };
  }, [id, month]);

  const go = onMonth;
  const atLatest = month >= thisMonthKey();
  const wrap = embedded ? 'ci-embed' : 'cartoon-page ci-page';

  if (error) return <div className={wrap}><p className="cartoon-sub">Couldn't load this category.{!embedded && <> <Link to="/categories" className="underline">Back to categories</Link></>}</p></div>;
  if (!data || data.month !== month || data.category._id !== id) return <div className={wrap}><div className="flex justify-center py-16"><div className="cartoon-spinner" /></div></div>;

  const { category, months, things } = data;
  const kind = categoryKind(category.icon, category.name);
  const prevLabel = label(shift(month, -1));
  const max = Math.max(...months.map((m) => m.total), data.average ?? 0, 1);

  const fresh = things.filter((t) => t.status === 'new');
  const back = things.filter((t) => t.status === 'back');
  const skipped = things.filter((t) => t.status === 'skipped' && !t.recurring);
  const recurring = things.filter((t) => t.recurring).sort((a, b) => b.avgPerMonth - a.avgPerMonth);
  // Items with a price per kg / litre / piece now and before: the inflation list, biggest moves first.
  const prices = things
    .filter((t) => t.rateNow !== null && t.ratePrev !== null)
    .sort((a, b) => Math.abs(pct(b.rateNow!, b.ratePrev!) ?? 0) - Math.abs(pct(a.rateNow!, a.ratePrev!) ?? 0));
  const infl = data.inflation;
  const recurringTotal = recurring.reduce((s, t) => s + t.thisMonth, 0);
  const shared = data.yours > 0 && Math.abs(data.yours - data.total) >= 1;

  return (
    <div className={wrap}>
      {!embedded && <div className="ci-bar">
        <Link to="/categories" className="fv-pill">← Categories</Link>
        <div className="ci-month">
          <button type="button" className="fv-pill" aria-label="Previous month" onClick={() => go(shift(month, -1))}>‹</button>
          <span>{label(month, true)}</span>
          <button type="button" className="fv-pill" aria-label="Next month" disabled={atLatest} onClick={() => go(shift(month, 1))}>›</button>
        </div>
      </div>}

      <section className="cartoon-panel ci-hero">
        <CartoonTile kind={kind} size={72} />
        <div className="min-w-0 flex-1">
          <p className="cartoon-kicker">{category.type === 'income' ? 'Came in' : category.isSavings ? 'Put aside' : 'Spent'} in {label(month, true)}</p>
          <h1 className="ci-name">{category.name}</h1>
          <p className="ci-total">{money(data.total)}</p>
          <p className="cartoon-sub">
            {data.count} {data.count === 1 ? 'entry' : 'entries'}
            {shared && <> · your share {money(data.yours)}</>}
            {recurring.length > 0 && recurringTotal > 0 && <> · {money(recurringTotal)} of it repeats monthly</>}
          </p>
          <div className="ci-deltas">
            <Delta now={data.total} then={data.lastMonthTotal || null} against={prevLabel} />
            {/* Over a single month the average is just last month again. */}
            {data.averageOf > 1 && <Delta now={data.total} then={data.average} against={`${data.averageOf}-month avg`} />}
          </div>
        </div>
      </section>

      <Panel title="Last 6 months" icon="analysis" hint="Tap a month to open it">
        <div className="ci-chart" role="img" aria-label={`Monthly ${category.name}: ${months.map((m) => `${label(m.month)} ${money(m.total)}`).join(', ')}`}>
          {data.average !== null && (
            <div className="ci-plot" aria-hidden>
              <div className="ci-avg" style={{ bottom: `${(data.average / max) * 100}%` }}><span>avg {money(data.average)}</span></div>
            </div>
          )}
          {months.map((m) => (
            <button key={m.month} type="button" className={`ci-col ${m.month === month ? 'is-on' : ''}`} onClick={() => go(m.month)}
              title={`${label(m.month, true)}: ${money(m.total)} · ${m.count} ${m.count === 1 ? 'entry' : 'entries'}`}>
              <span className="ci-val">{m.total > 0 ? money(m.total) : '—'}</span>
              <span className="ci-bar-track"><i style={{ height: `${(m.total / max) * 100}%` }} /></span>
              <span className="ci-mlabel">{label(m.month)}</span>
            </button>
          ))}
        </div>
      </Panel>

      {(data.total > 0 || data.lastMonthTotal > 0) && (
        <Panel title={`Why it changed since ${prevLabel}`} icon="budgets" hint="each bar is one reason">
          <Bridge things={things} from={data.lastMonthTotal} to={data.total} fromLabel={`${prevLabel} total`} toLabel={`${label(month)} total`} />
        </Panel>
      )}

      {data.total > 0 && (
        <Panel title="Where the money went" icon="wallet" hint="bigger tile, more spent">
          <Treemap things={things} total={data.total} />
        </Panel>
      )}

      {(fresh.length > 0 || back.length > 0) && (
        <Panel title="New this month" icon="tag" hint={fresh.length ? `${fresh.length} first-time` : undefined}>
          <div className="ci-chips">
            {(allNew ? fresh : fresh.slice(0, NEW_SHOWN)).map((t) => (
              <span key={t.key} className="ci-chip is-new">{thingIcon(t, kind)}<b>{t.name}</b><small>{money(t.thisMonth)}</small><Sticker tone="sun" tilt={-3}>First time</Sticker></span>
            ))}
            {back.map((t) => (
              <span key={t.key} className="ci-chip">{thingIcon(t, kind)}<b>{t.name}</b><small>{money(t.thisMonth)} · back again</small></span>
            ))}
            {fresh.length > NEW_SHOWN && (
              <button type="button" className="ci-chip is-more" onClick={() => setAllNew((v) => !v)}>
                {allNew ? 'Show less' : `+${fresh.length - NEW_SHOWN} more new`}
              </button>
            )}
          </div>
        </Panel>
      )}

      {recurring.length > 0 && (
        <Panel title="Every month" icon="calendar" hint={`≈ ${money(recurring.reduce((s, t) => s + t.avgPerMonth, 0))} / month`}>
          <div className="ci-list">
            {recurring.map((t) => (
              <div key={t.key} className="ci-row">
                {thingIcon(t, kind)}
                <div className="min-w-0 flex-1">
                  <p className="ci-row-name">{t.name}</p>
                  <p className="cartoon-sub" style={{ fontSize: 12 }}>usually {money(t.avgPerMonth)} · {t.monthsOfLastFour} of the last 4 months</p>
                </div>
                {t.thisMonth > 0
                  ? <span className="ci-tag is-paid">✓ {money(t.thisMonth)}</span>
                  : <span className="ci-tag is-due">{atLatest ? 'Not yet' : 'Skipped'}</span>}
              </div>
            ))}
          </div>
        </Panel>
      )}

      {prices.length > 0 && infl && (
        <Panel title="Your price change" icon="receipt" hint={`${infl.items} item${infl.items === 1 ? '' : 's'} bought before`}>
          <div className="ci-infl">
            <p className={`ci-infl-big ${infl.change > 0 ? 'is-up' : infl.change < 0 ? 'is-down' : ''}`}>
              {infl.change > 0 ? '▲' : infl.change < 0 ? '▼' : '='} {Math.abs(Math.round(infl.change))}%
            </p>
            <p className="cartoon-sub">
              What you bought this month cost <b>{money(infl.now)}</b>. The same quantities at your previous prices would have been <b>{money(infl.then)}</b>
              {infl.change < 0 ? ', so you paid less.' : infl.change > 0 ? ', so prices went up for you.' : '.'}
            </p>
          </div>
          <div className="ci-list">
            {prices.map((t) => {
              const now = perUnit(t.rateNow!, t.unit), then = perUnit(t.ratePrev!, t.unit);
              const p = pct(t.rateNow!, t.ratePrev!) ?? 0;
              return (
                <div key={t.key} className="ci-row">
                  {thingIcon(t, kind)}
                  <div className="min-w-0 flex-1">
                    <p className="ci-row-name">{t.name}</p>
                    <p className="cartoon-sub" style={{ fontSize: 12 }}>
                      {money(then.v)}/{then.u}{t.ratePrevDate && ` on ${shortDate(t.ratePrevDate)}`} → {money(now.v)}/{now.u}
                    </p>
                  </div>
                  <Sparkline values={t.rateByMonth} up={p > 0} />
                  <span className={`ci-delta ${p > 0 ? 'is-up' : p < 0 ? 'is-down' : 'is-flat'}`}>{p > 0 ? '▲' : p < 0 ? '▼' : '='} {Math.abs(p)}%</span>
                </div>
              );
            })}
          </div>
        </Panel>
      )}

      <Panel title="Restock rhythm" icon="calendar" hint={atLatest ? 'what runs out next' : 'each dot is one purchase'}>
        <Rhythm things={things} lastMonth={month} live={atLatest} />
      </Panel>

      {skipped.length > 0 && (
        <Panel title={`Bought in ${prevLabel}, not this month`} icon="other">
          <div className="ci-chips">
            {skipped.map((t) => (
              <span key={t.key} className="ci-chip is-skipped">{thingIcon(t, kind)}<b>{t.name}</b><small>{money(t.lastMonth)} in {prevLabel}</small></span>
            ))}
          </div>
        </Panel>
      )}

      <Panel title="Everything" icon="items" hint={`${things.filter((t) => t.thisMonth > 0).length} things this month`}>
        {things.length === 0 ? <p className="cartoon-sub">Nothing in {category.name} in {label(month, true)} or {prevLabel}.</p> : (
          <div className="ci-table">
            <div className="ci-trow is-head"><span>What</span><span>{label(month)}</span><span>{prevLabel}</span><span>Change</span></div>
            {things.map((t) => {
              const p = pct(t.thisMonth, t.lastMonth);
              return (
                <div key={t.key} className="ci-trow">
                  <span className="ci-tname">{thingIcon(t, kind)}<span className="truncate">{t.name}</span>{t.status === 'new' && <em className="ci-new">NEW</em>}</span>
                  <span>{t.thisMonth ? money(t.thisMonth) : '—'}</span>
                  <span className="is-muted">{t.lastMonth ? money(t.lastMonth) : '—'}</span>
                  <span className={p === null ? 'is-muted' : p > 0 ? 'is-up' : p < 0 ? 'is-down' : 'is-muted'}>
                    {t.status === 'new' ? 'new' : p === null ? '—' : p === 0 ? '=' : `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%`}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </Panel>
    </div>
  );
}
