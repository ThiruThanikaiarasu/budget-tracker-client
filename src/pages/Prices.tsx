import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import CartoonIcon, { CartoonTile } from '../components/CartoonIcon';
import { Sticker } from '../components/cartoon';
import useCategoryItemStore, { fetchItemHistory, shortDate, type CategoryItem, type ItemPurchase } from '../store/categoryItemStore';
import useCategoryStore from '../store/categoryStore';
import useUnitGroupStore, { groupOf, withSuffix } from '../store/unitGroupStore';
import { itemKind } from '../utils/cartoonKinds';
import { perUnit } from '../utils/unitPrice';

/** One purchase as a point on the chart: what one kg / litre / piece cost that day. */
interface Buy {
  at: number;
  date: string;
  price: number;
  /** In the unit it was logged in (ml, kg, pcs…); 1 when the item has no quantity. */
  qty: number;
  amount: number;
  merchant?: string;
  /** The price level it counts under (see `level`). */
  level: number;
  tx: string;
}
/** Every purchase at (about) the same price. */
interface Level { price: number; times: number; qty: number; spent: number; last: string }

const CHIPS_SHOWN = 10;
const PURCHASES_SHOWN = 8;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// ₹52.40 and ₹52.10 a kg are the same price to a shopper; under ₹10 the paise matter.
const level = (v: number) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
const price = (v: number) => `₹${(v >= 100 ? Math.round(v) : Math.round(v * 10) / 10).toLocaleString('en-IN')}`;
const money = (v: number) => `₹${Math.round(v).toLocaleString('en-IN')}`;
const qtyText = (v: number) => String(Math.round(v * 100) / 100);
const pct = (now: number, then: number) => Math.round(((now - then) / then) * 100);

// "₹30 / pcs" reads oddly; one piece is a piece.
const ONE: Record<string, string> = { pcs: 'piece' };

/**
 * Purchases → chart points and price levels. With quantities, prices are per the
 * pack you actually buy (₹30 / 250 ml, not ₹120 / l); bought in several sizes,
 * per the biggest one (250 ml and 500 ml → per 500 ml). Quantities stay in the
 * unit you logged them in.
 */
function priceModel(history: ItemPurchase[], baseUnit: string) {
  const measured = history.filter((p) => (p.baseQuantity ?? 0) > 0 && p.amount > 0);
  const byUnit = measured.length > 0;
  const used = byUnit ? measured : history.filter((p) => p.amount > 0);
  const biggest = byUnit ? measured.reduce((m, p) => (p.baseQuantity! > m.baseQuantity! ? p : m)) : undefined;
  // The pack size in the base unit (250 ml → 250), and base units per logged unit (ml → 1, kg → 1000).
  let sizeBase = 1, perLogged = 1, unit = 'buy', size = 'buy';
  if (biggest?.quantity && biggest.unit) {
    sizeBase = biggest.baseQuantity!;
    perLogged = biggest.baseQuantity! / biggest.quantity;
    unit = biggest.unit;
    size = biggest.quantity === 1 ? ONE[unit] ?? unit : `${qtyText(biggest.quantity)} ${unit}`;
  } else if (biggest) {
    // No unit recorded on the line: per kg / litre / piece as before.
    const shown = perUnit(1, baseUnit);
    sizeBase = perLogged = shown.v;
    unit = shown.u;
    size = ONE[unit] ?? unit;
  }
  const buys: Buy[] = used.map((p) => {
    const v = byUnit ? (p.amount / p.baseQuantity!) * sizeBase : p.amount;
    return {
      at: +new Date(p.date), date: p.date, price: v, qty: byUnit ? p.baseQuantity! / perLogged : 1,
      amount: p.amount, merchant: p.merchant?.trim() || undefined, level: level(v), tx: p.transactionId,
    };
  }).sort((a, b) => a.at - b.at);
  const byLevel = new Map<number, Level>();
  for (const b of buys) {
    const l = byLevel.get(b.level) ?? { price: b.level, times: 0, qty: 0, spent: 0, last: b.date };
    l.times += 1; l.qty += b.qty; l.spent += b.amount; l.last = b.date;
    byLevel.set(b.level, l);
  }
  // Highest price first: the table reads top-down like the chart.
  const levels = [...byLevel.values()].sort((a, b) => b.price - a.price);
  return { buys, levels, unit, size, sizeQty: sizeBase / perLogged, byUnit, skipped: history.length - used.length };
}

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * The price over time as a step line (a price holds until the next purchase),
 * one dot per purchase sized by how much was bought, and down the right edge a
 * ladder: one bar per price level, as long as the number of times it was paid.
 * Hovering a bar (or a table row) lights up the purchases at that price.
 */
function PriceChart({ buys, levels, unit, size, focus, onFocus }: {
  /** `unit`: what quantities are counted in (ml); `size`: what a price is for (250 ml). */
  buys: Buy[]; levels: Level[]; unit: string; size: string; focus: number | null; onFocus: (p: number | null) => void;
}) {
  const [ref, W] = useWidth<HTMLDivElement>();
  const [pick, setPick] = useState<number | null>(null);
  const H = W < 520 ? 250 : 300;
  const ladder = Math.max(78, Math.min(150, Math.round(W * 0.24)));
  const X0 = W < 520 ? 40 : 52;
  const X1 = W - ladder - 14;
  const Y0 = 30, Y1 = H - 30;

  const lo = Math.min(...buys.map((b) => b.price));
  const hi = Math.max(...buys.map((b) => b.price));
  const pad = (hi - lo) * 0.18 || hi * 0.12 || 1;
  const y = (v: number) => Y1 - ((v - (lo - pad)) / (hi - lo + 2 * pad)) * (Y1 - Y0);
  const t0 = buys[0].at, t1 = buys[buys.length - 1].at;
  const x = (t: number) => (t1 === t0 ? (X0 + X1) / 2 : X0 + 12 + ((t - t0) / (t1 - t0)) * (X1 - X0 - 24));

  const last = buys[buys.length - 1];
  const prev = buys.length > 1 ? buys[buys.length - 2] : null;
  const best = Math.min(...levels.map((l) => l.price));
  const maxTimes = Math.max(...levels.map((l) => l.times));
  const maxQty = Math.max(...buys.map((b) => b.qty));

  // Levels close together share the height between them; labels that would collide are skipped.
  const ys = levels.map((l) => y(l.price));
  const gap = ys.slice(1).reduce((m, v, i) => Math.min(m, v - ys[i]), Infinity);
  const barH = Math.max(6, Math.min(20, gap - 3));
  const labelled = new Set(levels.reduce<{ prices: number[]; at: number }>((acc, l) => {
    const yy = y(l.price);
    if (l.price !== last.level && l.price !== best && yy - acc.at < 15) return acc;
    return { prices: [...acc.prices, l.price], at: yy };
  }, { prices: [], at: -Infinity }).prices);

  // Month ticks, at most ~6 of them.
  const ticks: { at: number; label: string }[] = [];
  if (t1 > t0) {
    const d0 = new Date(t0), d1 = new Date(t1);
    const months = (d1.getFullYear() - d0.getFullYear()) * 12 + d1.getMonth() - d0.getMonth();
    const step = Math.max(1, Math.ceil(months / 6));
    for (let i = 1; i <= months; i += step) {
      const d = new Date(d0.getFullYear(), d0.getMonth() + i, 1);
      ticks.push({ at: +d, label: d.getMonth() === 0 ? String(d.getFullYear()) : MONTHS[d.getMonth()] });
    }
  }

  const step = buys.map((b, i) => (i === 0 ? `M${x(b.at)},${y(b.price)}` : `H${x(b.at)}V${y(b.price)}`)).join('');
  const dim = (b: Buy) => focus !== null && b.level !== focus;
  const picked = pick !== null ? buys[pick] : null;
  const tagNow = `now ${price(last.price)}`;
  const tagW = tagNow.length * 7 + 16;
  const tagX = Math.min(Math.max(x(last.at) - tagW / 2, X0), X1 - tagW);

  return (
    <div ref={ref} className="pr-chart" onMouseLeave={() => { setPick(null); onFocus(null); }}>
      {W > 0 && (
        <svg width={W} height={H} role="img" aria-label={`Price per ${size}: ${price(buys[0].price)} at first, ${price(last.price)} now, over ${buys.length} purchases`}>
          {/* Price levels: a faint guide across the plot, the price on the left, the ladder bar on the right. */}
          {levels.map((l) => {
            const yy = y(l.price);
            const on = focus === l.price;
            const tone = l.price === last.level ? 'is-now' : l.price === best ? 'is-best' : '';
            const len = 26 + (ladder - 58) * (l.times / maxTimes);
            return (
              <g key={l.price} className={`pr-level ${tone} ${on ? 'is-on' : ''}`}
                onMouseEnter={() => onFocus(l.price)} onClick={() => onFocus(on ? null : l.price)}>
                <line x1={X0} x2={X1 + 14} y1={yy} y2={yy} className="pr-guide" />
                {labelled.has(l.price) && <text x={X0 - 8} y={yy + 4} textAnchor="end" className="pr-axis">{price(l.price)}</text>}
                <rect x={X1 + 14} y={yy - barH / 2} width={len} height={barH} rx={barH / 2} className="pr-rung" />
                {barH >= 12 && <text x={X1 + 14 + len + 5} y={yy + 4} className="pr-times">×{l.times}</text>}
                {/* A wider invisible band so thin rungs are still easy to hover. */}
                <rect x={X1 + 10} y={yy - Math.max(barH, 12) / 2} width={ladder} height={Math.max(barH, 12)} fill="transparent" />
              </g>
            );
          })}

          {ticks.map((t) => (
            <text key={t.at} x={x(t.at)} y={H - 8} textAnchor="middle" className="pr-axis">{t.label}</text>
          ))}
          <line x1={X0} x2={X1} y1={Y1 + 8} y2={Y1 + 8} className="pr-base" />

          <path d={step} className="pr-step" />
          {/* The latest price holds until the next buy. */}
          <path d={`M${x(last.at)},${y(last.price)}H${X1}`} className="pr-step is-tail" />

          {buys.map((b, i) => {
            const r = 4.5 + 6.5 * Math.sqrt(b.qty / maxQty);
            const isLast = i === buys.length - 1;
            return (
              <circle key={`${b.tx}-${i}`} cx={x(b.at)} cy={y(b.price)} r={r}
                className={`pr-dot ${isLast ? 'is-now' : ''} ${b.level === best ? 'is-best' : ''} ${pick === i ? 'is-picked' : ''} ${dim(b) ? 'is-dim' : ''}`}
                onMouseEnter={() => setPick(i)} onClick={() => setPick(pick === i ? null : i)} />
            );
          })}

          {prev && prev.level !== last.level && (
            <text x={x(prev.at)} y={y(prev.price) + (prev.price > last.price ? -14 : 22)} textAnchor="middle" className="pr-was">was {price(prev.price)}</text>
          )}
          <g className="pr-now-tag" transform={`translate(${tagX},${Math.max(4, y(last.price) - 38)})`}>
            <rect width={tagW} height={22} rx={11} />
            <text x={tagW / 2} y={15} textAnchor="middle">{tagNow}</text>
          </g>
        </svg>
      )}
      {picked && W > 0 && (
        <div className="pr-tip" style={{
          left: Math.min(Math.max(x(picked.at) - 90, 0), W - 180),
          // Above a dot in the lower half, below one in the upper half, so it never hides the dot.
          top: y(picked.price) > H / 2 ? Math.max(y(picked.price) - 96, 0) : y(picked.price) + 16,
        }}>
          <b>{price(picked.price)}{size !== 'buy' && <small> / {size}</small>}</b>
          <span>{shortDate(picked.date)}{picked.merchant ? ` · ${picked.merchant}` : ''}</span>
          <span>{unit !== 'buy' ? `${qtyText(picked.qty)} ${unit} for ` : ''}{money(picked.amount)}</span>
        </div>
      )}
    </div>
  );
}

function Panel({ title, icon, hint, children }: { title: string; icon: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <section className="cartoon-panel ci-panel">
      <div className="ci-panel-head">
        <h2 className="cartoon-section-title flex items-center gap-2"><CartoonIcon kind={icon} size={30} />{title}</h2>
        {hint}
      </div>
      {children}
    </section>
  );
}

/** "▲ 8% vs last buy ₹48": paying more is red, less is green. */
function Delta({ now, then, against }: { now: number; then: number; against: string }) {
  const p = pct(now, then);
  const tone = p === 0 ? 'is-flat' : p > 0 ? 'is-up' : 'is-down';
  return (
    <span className={`ci-delta ${tone}`}>
      {p === 0 ? '=' : p > 0 ? '▲' : '▼'} {Math.abs(p)}% vs {against}<small>{price(then)}</small>
    </span>
  );
}

function PriceView({ item, history, categoryName, baseUnit }: {
  item: CategoryItem; history: ItemPurchase[]; categoryName?: string; baseUnit: string;
}) {
  const { buys, levels, unit, size, sizeQty, byUnit, skipped } = useMemo(() => priceModel(history, baseUnit), [history, baseUnit]);
  const [focus, setFocus] = useState<number | null>(null);
  const [allBuys, setAllBuys] = useState(false);
  const kind = itemKind(item.name) ?? 'items';
  const per = byUnit ? ` / ${size}` : '';

  if (buys.length === 0) {
    return (
      <section className="cartoon-panel pr-empty">
        <CartoonTile kind={kind} size={64} />
        <p className="cartoon-card-title">No purchases of {item.name} yet</p>
        <p className="cartoon-sub">Add it to a bill and its price shows up here.</p>
      </section>
    );
  }

  const last = buys[buys.length - 1];
  const prev = buys.length > 1 ? buys[buys.length - 2] : null;
  const first = buys[0];
  const best = levels.reduce((m, l) => (l.price < m.price ? l : m));
  const totalQty = buys.reduce((s, b) => s + b.qty, 0);
  const spent = buys.reduce((s, b) => s + b.amount, 0);
  // What it usually costs: everything spent over everything bought.
  const usual = byUnit ? (spent / totalQty) * sizeQty : spent / buys.length;
  const mostPaid = levels.reduce((m, l) => (l.times > m.times ? l : m));
  const verdict =
    buys.length < 2 ? null
    : last.level <= best.price ? { text: 'Best price yet!', tone: 'earn' as const }
    : last.price < usual * 0.97 ? { text: 'Good deal', tone: 'earn' as const }
    : last.price > usual * 1.03 ? { text: 'Pricier than usual', tone: 'spend' as const }
    : { text: 'Your usual price', tone: 'sun' as const };

  const newestFirst = [...buys].reverse();
  const listed = allBuys ? newestFirst : newestFirst.slice(0, PURCHASES_SHOWN);

  return (
    <>
      <section className="cartoon-panel ci-hero pr-hero">
        <CartoonTile kind={kind} size={72} />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <p className="ci-name">{item.name}</p>
            {verdict && <Sticker tone={verdict.tone} tilt={-3}>{verdict.text}</Sticker>}
          </div>
          <p className="cartoon-sub">
            {[categoryName, `bought ${buys.length} ${buys.length === 1 ? 'time' : 'times'} since ${shortDate(first.date)}`].filter(Boolean).join(' · ')}
          </p>
          <p className="ci-total">{price(last.price)}<span className="pr-per">{byUnit ? `/ ${size}` : 'last time'}</span></p>
          <p className="cartoon-sub">
            Paid {shortDate(last.date)}{last.merchant ? ` at ${last.merchant}` : ''}
            {byUnit ? ` · ${qtyText(last.qty)} ${unit} for ${money(last.amount)}` : ''}
          </p>
          <div className="ci-deltas">
            {prev && <Delta now={last.price} then={prev.price} against="last buy" />}
            {buys.length > 2 && <Delta now={last.price} then={first.price} against="first buy" />}
            {buys.length > 1 && <Delta now={last.price} then={usual} against="usual" />}
          </div>
        </div>
      </section>

      <Panel title="Price over time" icon="price" hint={<span className="pr-legend"><i className="pr-key-dot" /> one buy · bigger = more <i className="pr-key-rung" /> times paid</span>}>
        <PriceChart key={item._id} buys={buys} levels={levels} unit={unit} size={size} focus={focus} onFocus={setFocus} />
        <p className="pr-note">
          {buys.length === 1
            ? 'Only one purchase so far: buy it again to see the price move.'
            : `You paid ${price(mostPaid.price)}${per} most often (${mostPaid.times} of ${buys.length} buys). Best was ${price(best.price)}${per}, last on ${shortDate(best.last)}.`}
          {skipped > 0 && ` ${skipped} ${skipped === 1 ? 'buy has' : 'buys have'} no quantity, so ${skipped === 1 ? "it isn't" : "they aren't"} on the chart.`}
          {!byUnit && ' Add a quantity when you log it to compare per kg or per piece.'}
        </p>
      </Panel>

      <Panel title="At each price" icon="coins" hint={<span className="cartoon-sub">Tap a row to find it on the chart</span>}>
        <div className="pr-table">
          <div className={`pr-trow is-head ${byUnit ? '' : 'no-qty'}`}>
            <span>Price{per}</span><span>Times</span>{byUnit && <span>Bought</span>}<span>Spent</span><span>Last</span>
          </div>
          {levels.map((l) => (
            <button key={l.price} type="button" className={`pr-trow ${byUnit ? '' : 'no-qty'} ${focus === l.price ? 'is-on' : ''}`}
              onMouseEnter={() => setFocus(l.price)} onMouseLeave={() => setFocus(null)} onClick={() => setFocus(focus === l.price ? null : l.price)}>
              <span className="pr-price">
                {price(l.price)}
                {l.price === last.level && <em className="pr-tag is-now">now</em>}
                {l.price === best.price && levels.length > 1 && <em className="pr-tag is-best">best</em>}
              </span>
              <span className="pr-times-cell"><i style={{ width: `${(l.times / mostPaid.times) * 100}%` }} />{l.times}×</span>
              {byUnit && <span>{qtyText(l.qty)} {unit}</span>}
              <span>{money(l.spent)}</span>
              <span className="is-muted">{shortDate(l.last)}</span>
            </button>
          ))}
          <div className={`pr-trow is-foot ${byUnit ? '' : 'no-qty'}`}>
            <span>All</span><span>{buys.length}×</span>{byUnit && <span>{qtyText(totalQty)} {unit}</span>}<span>{money(spent)}</span><span />
          </div>
        </div>
      </Panel>

      <Panel title="Every purchase" icon="receipt">
        <div className="ci-list">
          {listed.map((b, i) => {
            const before = newestFirst[newestFirst.indexOf(b) + 1];
            const move = before ? pct(b.price, before.price) : null;
            return (
              <div key={`${b.tx}-${i}`} className="ci-row pr-buy">
                <span className="pr-buy-date">{shortDate(b.date)}</span>
                <span className="min-w-0 flex-1">
                  <span className="ci-row-name block">{b.merchant ?? 'No merchant'}</span>
                  <span className="cartoon-sub">{byUnit ? `${qtyText(b.qty)} ${unit} · ` : ''}{money(b.amount)}</span>
                </span>
                <span className="pr-buy-price">
                  <span>{price(b.price)}{per && <small>{per}</small>}</span>
                  {move !== null && move !== 0 && <em className={move > 0 ? 'is-up' : 'is-down'}>{move > 0 ? '▲' : '▼'} {Math.abs(move)}%</em>}
                </span>
              </div>
            );
          })}
        </div>
        {newestFirst.length > PURCHASES_SHOWN && (
          <button type="button" className="cartoon-chip cartoon-chip-dashed self-start" onClick={() => setAllBuys((v) => !v)}>
            {allBuys ? 'Show fewer' : `Show all ${newestFirst.length}`}
          </button>
        )}
      </Panel>
    </>
  );
}

/** /prices?item=<id>: what one item cost each time you bought it. */
export default function Prices() {
  const [params, setParams] = useSearchParams();
  const { items, loaded, fetchItems, stats, fetchStats } = useCategoryItemStore();
  const { categories, fetchCategories } = useCategoryStore();
  const { groups, loaded: unitsLoaded, fetchGroups } = useUnitGroupStore();
  useEffect(() => { if (!loaded) fetchItems(); }, [loaded, fetchItems]);
  // Stats say which items were bought; until they arrive there's nothing to pick from.
  const [statsReady, setStatsReady] = useState(false);
  useEffect(() => { fetchStats().finally(() => setStatsReady(true)); }, [fetchStats]);
  useEffect(() => { if (categories.length === 0) fetchCategories(); }, [categories.length, fetchCategories]);
  useEffect(() => { if (!unitsLoaded) fetchGroups(); }, [unitsLoaded, fetchGroups]);

  const [find, setFind] = useState('');
  // Bought items, most bought first; the default is the most bought one that was bought more than once.
  const bought = items.filter((i) => stats[i._id]?.count).sort((a, b) => stats[b._id].count - stats[a._id].count);
  const item = items.find((i) => i._id === params.get('item'))
    ?? bought.find((i) => stats[i._id].count > 1) ?? bought[0];

  const [hist, setHist] = useState<{ id: string; list: ItemPurchase[] } | null>(null);
  const itemId = item?._id;
  useEffect(() => {
    if (!itemId) return;
    let live = true;
    fetchItemHistory(itemId)
      .then((list) => { if (live) setHist({ id: itemId, list }); })
      .catch(() => { if (live) setHist({ id: itemId, list: [] }); });
    return () => { live = false; };
  }, [itemId]);
  const history = item && hist?.id === item._id ? hist.list : null;

  const group = item ? groupOf(item, groups) : undefined;
  const baseUnit = group ? withSuffix(group.units, item?.countSuffix).find((u) => u.factor === 1)?.name ?? '' : '';
  const categoryName = (i: CategoryItem) => categories.find((c) => c._id === i.categoryId)?.name;

  const q = find.trim().toLowerCase();
  const chips = q ? bought.filter((i) => i.name.toLowerCase().includes(q)).slice(0, 24) : bought.slice(0, CHIPS_SHOWN);
  const choose = (id: string) => { setParams({ item: id }, { replace: true }); setFind(''); };

  return (
    <div className="cartoon-page ci-page pr-page">
      <div className="cartoon-head">
        <div>
          <h1 className="cartoon-title">Prices</h1>
          <p className="cartoon-sub">What you paid for each thing, every time you bought it.</p>
        </div>
      </div>

      <div className="pr-pick">
        <label className="cartoon-search">
          <CartoonIcon kind="items" size={26} />
          <input value={find} onChange={(e) => setFind(e.target.value)} placeholder="Find an item… tomato, milk, rice" aria-label="Find an item" />
          {find && <button type="button" onClick={() => setFind('')} aria-label="Clear search" className="cartoon-search-clear">×</button>}
        </label>
        <div className="cartoon-chips">
          {chips.map((i) => (
            <button key={i._id} type="button" className={`cartoon-chip ${i._id === item?._id ? 'is-on' : ''}`} onClick={() => choose(i._id)} aria-pressed={i._id === item?._id}>
              <CartoonIcon kind={itemKind(i.name) ?? 'items'} size={22} />{i.name}<small className="pr-chip-count">×{stats[i._id].count}</small>
            </button>
          ))}
          {q && chips.length === 0 && <p className="cartoon-sub">No bought item matches “{find.trim()}”.</p>}
        </div>
      </div>

      {!loaded || !statsReady ? (
        <p className="cartoon-sub">Loading…</p>
      ) : !item ? (
        <section className="cartoon-panel pr-empty">
          <CartoonTile kind="price" size={64} />
          <p className="cartoon-card-title">No item prices yet</p>
          <p className="cartoon-sub">Break a bill into items (Tomato · 1 kg · ₹40) and each item's price lands here.</p>
        </section>
      ) : history === null ? (
        <p className="cartoon-sub">Loading {item.name}…</p>
      ) : (
        <PriceView key={item._id} item={item} history={history} categoryName={categoryName(item)} baseUnit={baseUnit} />
      )}
    </div>
  );
}
