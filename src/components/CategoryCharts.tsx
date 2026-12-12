// ── The pictures on a category's insights page ────────────────────────
// Bridge (why the total moved), treemap (where the money went), price trend lines
// (personal inflation) and the restock timeline. Plain HTML/SVG, sized with % so
// they reflow on a phone. Colour carries one job each: status (new / more / less),
// always backed by a sign or a word, never colour alone.
import { useState } from 'react';
import CartoonIcon from './CartoonIcon';
import { itemKind } from '../utils/cartoonKinds';

export interface ChartThing {
  key: string; name: string; status: 'new' | 'back' | 'skipped' | 'up' | 'down' | 'same';
  thisMonth: number; lastMonth: number;
  unit: string; rateNow: number | null; ratePrev: number | null;
  rateByMonth: (number | null)[];
  buyDates: string[]; gapDays: number | null; lastBought: string;
}

const money = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = 86_400_000;

// ── 1. Bridge: last month's total, step by step, to this month's ──────

interface Step { label: string; delta: number; icon?: string; note?: string }

/** The few biggest movers as their own steps, every first-time buy as one step, the rest as "Everything else". */
function bridgeSteps(things: ChartThing[], from: number, to: number): Step[] {
  const fresh = things.filter((t) => t.status === 'new');
  const freshSum = fresh.reduce((s, t) => s + t.thisMonth, 0);
  const movers = things.filter((t) => t.status !== 'new' && t.thisMonth !== t.lastMonth)
    .sort((a, b) => Math.abs(b.thisMonth - b.lastMonth) - Math.abs(a.thisMonth - a.lastMonth)).slice(0, 5);
  const steps: Step[] = [];
  if (freshSum > 0) steps.push({ label: `New (${fresh.length})`, delta: freshSum, icon: 'tag', note: 'first-time buys' });
  movers.forEach((t) => steps.push({
    label: t.name, delta: t.thisMonth - t.lastMonth, icon: itemKind(t.name) ?? undefined,
    note: t.thisMonth === 0 ? 'not bought' : t.lastMonth === 0 ? 'back' : undefined,
  }));
  // Whatever is left (small changes, fees, discounts) so the bars land exactly on the total.
  const rest = Math.round((to - from - steps.reduce((s, x) => s + x.delta, 0)) * 100) / 100;
  if (Math.abs(rest) >= 1) steps.push({ label: 'Everything else', delta: rest });
  return steps;
}

export function Bridge({ things, from, to, fromLabel, toLabel }: { things: ChartThing[]; from: number; to: number; fromLabel: string; toLabel: string }) {
  const steps = bridgeSteps(things, from, to);
  // Each step floats from the running total before it (a) to after it (b).
  const rows = steps.reduce<(Step & { a: number; b: number })[]>((acc, s) => {
    const a = acc.length ? acc[acc.length - 1].b : from;
    return [...acc, { ...s, a, b: a + s.delta }];
  }, []);
  const max = Math.max(from, to, ...rows.map((r) => Math.max(r.a, r.b)), 1);
  const x = (v: number) => `${(Math.max(v, 0) / max) * 100}%`;
  const w = (a: number, b: number) => `${Math.max((Math.abs(b - a) / max) * 100, 0.8)}%`;
  return (
    <div className="ci-bridge" role="img"
      aria-label={`${fromLabel} ${money(from)}, ${rows.map((r) => `${r.label} ${r.delta > 0 ? 'plus' : 'minus'} ${money(Math.abs(r.delta))}`).join(', ')}, ${toLabel} ${money(to)}`}>
      <div className="ci-brow is-total">
        <span className="ci-blabel"><b>{fromLabel}</b></span>
        <span className="ci-btrack"><i className="is-base" style={{ left: 0, width: w(0, from) }} /></span>
        <span className="ci-bval">{money(from)}</span>
      </div>
      {rows.map((r) => (
        <div key={r.label} className="ci-brow" title={`${r.label}: ${r.delta > 0 ? '+' : '−'}${money(Math.abs(r.delta))}${r.note ? ` (${r.note})` : ''}`}>
          <span className="ci-blabel">{r.icon && <CartoonIcon kind={r.icon} size={20} />}<span className="truncate">{r.label}</span></span>
          <span className="ci-btrack">
            <s style={{ left: x(r.a) }} />
            <i className={r.delta > 0 ? 'is-up' : 'is-down'} style={{ left: x(Math.min(r.a, r.b)), width: w(r.a, r.b) }} />
          </span>
          <span className={`ci-bval ${r.delta > 0 ? 'is-up' : 'is-down'}`}>{r.delta > 0 ? '+' : '−'}{money(Math.abs(r.delta))}</span>
        </div>
      ))}
      <div className="ci-brow is-total">
        <span className="ci-blabel"><b>{toLabel}</b></span>
        <span className="ci-btrack"><i className="is-end" style={{ left: 0, width: w(0, to) }} /></span>
        <span className="ci-bval"><b>{money(to)}</b></span>
      </div>
    </div>
  );
}

// ── 2. Treemap: this month's spend, one tile per thing ────────────────

interface Rect { x: number; y: number; w: number; h: number }
interface Tile<T> extends Rect { item: T }

/** Squarified treemap (Bruls et al.): rows laid along the short side, kept close to square. */
function squarify<T extends { value: number }>(items: T[], box: Rect): Tile<T>[] {
  const out: Tile<T>[] = [];
  const total = items.reduce((s, i) => s + i.value, 0);
  if (!total) return out;
  const scale = (box.w * box.h) / total;
  const queue = items.map((item) => ({ item, area: item.value * scale }));
  let rect = { ...box };
  const worst = (row: { area: number }[], side: number) => {
    const s = row.reduce((a, r) => a + r.area, 0);
    const mx = Math.max(...row.map((r) => r.area)), mn = Math.min(...row.map((r) => r.area));
    return Math.max((side * side * mx) / (s * s), (s * s) / (side * side * mn));
  };
  while (queue.length) {
    const side = Math.min(rect.w, rect.h);
    const row = [queue.shift()!];
    while (queue.length && worst([...row, queue[0]], side) <= worst(row, side)) row.push(queue.shift()!);
    const rowArea = row.reduce((a, r) => a + r.area, 0);
    const thick = rowArea / side;
    let off = 0;
    for (const r of row) {
      const len = r.area / thick;
      out.push(rect.w >= rect.h
        ? { item: r.item, x: rect.x, y: rect.y + off, w: thick, h: len }
        : { item: r.item, x: rect.x + off, y: rect.y, w: len, h: thick });
      off += len;
    }
    rect = rect.w >= rect.h
      ? { x: rect.x + thick, y: rect.y, w: rect.w - thick, h: rect.h }
      : { x: rect.x, y: rect.y + thick, w: rect.w, h: rect.h - thick };
  }
  return out;
}

const TILE_MAX = 11;
const TONE: Record<string, string> = { new: 'is-new', back: 'is-new', up: 'is-up', down: 'is-down' };
const TONE_WORD: Record<string, string> = { new: 'first time', back: 'back again', up: 'more than last month', down: 'less than last month' };

export function Treemap({ things, total }: { things: ChartThing[]; total: number }) {
  const bought = things.filter((t) => t.thisMonth > 0);
  const shown = bought.slice(0, TILE_MAX);
  const otherSum = bought.slice(TILE_MAX).reduce((s, t) => s + t.thisMonth, 0);
  const items = [
    ...shown.map((t) => ({ value: t.thisMonth, t })),
    ...(otherSum > 0 ? [{ value: otherSum, t: null as ChartThing | null, n: bought.length - TILE_MAX }] : []),
  ];
  // Laid out in a 100 × H box, then placed with percentages; taller on a phone so tiles stay readable.
  const H = typeof window !== 'undefined' && window.innerWidth <= 600 ? 90 : 56;
  const tiles = squarify(items, { x: 0, y: 0, w: 100, h: H });
  return (
    <>
      <div className="ci-tree" style={{ aspectRatio: `100 / ${H}` }} role="img" aria-label={items.map((i) => `${i.t?.name ?? 'Other'} ${money(i.value)}`).join(', ')}>
        {tiles.map(({ item, x, y, w, h }) => {
          const t = item.t;
          const share = Math.round((item.value / total) * 100);
          // Labels only where they fit (in layout units: the box is 100 wide).
          const big = w > 16 && h > 18, mid = w > 9 && h > 7;
          return (
            <div key={t?.key ?? 'other'} className={`ci-tile ${t ? TONE[t.status] ?? '' : 'is-other'}`}
              style={{ left: `${x}%`, top: `${(y / H) * 100}%`, width: `${w}%`, height: `${(h / H) * 100}%` }}
              title={`${t?.name ?? `Other (${(item as { n?: number }).n} things)`}: ${money(item.value)} · ${share}%${t && TONE_WORD[t.status] ? ` · ${TONE_WORD[t.status]}` : ''}`}>
              <div className="ci-tile-in">
                {big && t && <CartoonIcon kind={itemKind(t.name) ?? 'items'} size={28} />}
                {mid && <b className="truncate">{t?.name ?? 'Other'}</b>}
                {mid && <small>{money(item.value)}{big && ` · ${share}%`}</small>}
                {mid && t && (t.status === 'new' || t.status === 'up' || t.status === 'down') && (
                  <em>{t.status === 'new' ? 'NEW' : t.status === 'up' ? '▲' : '▼'}</em>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <div className="ci-legend">
        <span><i className="is-new" /> new / back</span>
        <span><i className="is-up" /> ▲ more than last month</span>
        <span><i className="is-down" /> ▼ less</span>
        <span><i /> about the same</span>
      </div>
    </>
  );
}

// ── 4. Price trend line per item ──────────────────────────────────────

export function Sparkline({ values, up }: { values: (number | null)[]; up: boolean }) {
  const W = 104, H = 30, P = 4;
  const pts = values.map((v, i) => (v === null ? null : { i, v }));
  const real = pts.filter((p): p is { i: number; v: number } => !!p);
  if (real.length === 0) return null;
  const lo = Math.min(...real.map((p) => p.v)), hi = Math.max(...real.map((p) => p.v));
  // Spread over the months that have a price, so two points still read as a line.
  const i0 = real[0].i, i1 = real[real.length - 1].i;
  const X = (i: number) => (i1 === i0 ? W / 2 : P + ((i - i0) / (i1 - i0)) * (W - 2 * P));
  const Y = (v: number) => (hi === lo ? H / 2 : H - P - ((v - lo) / (hi - lo)) * (H - 2 * P));
  const last = real[real.length - 1];
  return (
    <svg className="ci-spark" viewBox={`0 0 ${W} ${H}`} width={W} height={H} aria-hidden>
      <line x1={P} x2={W - P} y1={H - 1} y2={H - 1} className="ci-spark-base" />
      {real.length > 1 && <polyline points={real.map((p) => `${X(p.i)},${Y(p.v)}`).join(' ')} className="ci-spark-line" />}
      {real.slice(0, -1).map((p) => <circle key={p.i} cx={X(p.i)} cy={Y(p.v)} r={2.5} className="ci-spark-dot" />)}
      <circle cx={X(last.i)} cy={Y(last.v)} r={4.5} className={`ci-spark-end ${up ? 'is-up' : 'is-down'}`} />
    </svg>
  );
}

// ── 5. Restock timeline ───────────────────────────────────────────────

/** Every purchase as a dot across the six months shown, how often it's bought, and whether it's due. */
const RHYTHM_MONTHS = 3;
const RHYTHM_ROWS = 6;

export function Rhythm({ things, lastMonth, live }: {
  things: ChartThing[]; lastMonth: string;
  /** Viewing the current month: "due" is about today. */
  live: boolean;
}) {
  const [showAll, setShowAll] = useState(false);
  // "Now" is fixed when the panel mounts, so rendering stays pure.
  const [today] = useState(() => Date.now());
  const [y1, m1] = lastMonth.split('-').map(Number);
  // The last three months: recent enough that the dots of a weekly buy don't pile up.
  const y0 = new Date(y1, m1 - RHYTHM_MONTHS, 1).getFullYear(), m0 = new Date(y1, m1 - RHYTHM_MONTHS, 1).getMonth() + 1;
  const start = +new Date(y0, m0 - 1, 1);
  const end = live ? today : +new Date(y1, m1, 1);
  const span = Math.max(end - start, DAY);
  const pos = (d: string | number) => `${Math.min(Math.max(((+new Date(d) - start) / span) * 100, 0), 100)}%`;
  const ticks = Array.from({ length: RHYTHM_MONTHS }, (_, i) => new Date(y0, m0 - 1 + i, 1));
  const rows = things
    .filter((t) => t.buyDates.filter((d) => +new Date(d) >= start).length >= 2)
    .map((t) => {
      const since = Math.floor((today - +new Date(t.lastBought)) / DAY);
      const next = t.gapDays === null ? null : Math.round(t.gapDays - since);
      return { t, since, next };
    })
    // Items with a pattern first (soonest due on top), then the ones bought only a couple of times.
    .sort((a, b) => (a.next ?? 999) - (b.next ?? 999));
  if (rows.length === 0) return <p className="cartoon-sub">Nothing bought more than once in the last three months yet.</p>;
  const shown = showAll ? rows : rows.slice(0, RHYTHM_ROWS);
  return (
    <div className="ci-rhythm">
      <div className="ci-rrow is-axis" aria-hidden>
        <span />
        <span className="ci-rtrack">{ticks.map((d) => <em key={+d} style={{ left: pos(+d) }}>{MONTHS[d.getMonth()]}</em>)}</span>
        <span />
      </div>
      {shown.map(({ t, next }) => (
        <div key={t.key} className="ci-rrow">
          <span className="ci-rname"><CartoonIcon kind={itemKind(t.name) ?? 'items'} size={22} /><span className="truncate">{t.name}</span></span>
          <span className="ci-rtrack" title={t.buyDates.map((d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })).join(', ')}>
            {ticks.map((d) => <s key={+d} style={{ left: pos(+d) }} />)}
            {t.buyDates.filter((d) => +new Date(d) >= start).map((d, i) => <i key={i} style={{ left: pos(d) }} />)}
          </span>
          <span className="ci-rnote">
            {t.gapDays === null ? <small>{t.buyDates.length}× so far</small> : (
              <>
                <small>every ~{Math.round(t.gapDays)}d</small>
                {live && next !== null && (next <= 0
                  ? <b className="ci-tag is-due-now">Due now</b>
                  : next <= 3 ? <b className="ci-tag is-soon">in {next}d</b> : null)}
              </>
            )}
          </span>
        </div>
      ))}
      {rows.length > RHYTHM_ROWS && (
        <button type="button" className="ci-chip is-more ci-rmore" onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'Show less' : `+${rows.length - RHYTHM_ROWS} more`}
        </button>
      )}
    </div>
  );
}
