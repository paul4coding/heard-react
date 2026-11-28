import { useEffect, useRef, useState } from 'react';

// Pieces shared by the Finance and Reports pages: animated numbers, trend lines, comparison badges, cards and a donut.

export const nf = new Intl.NumberFormat('en-US');
export const PALETTE = ['#3340F5', '#0B9F6E', '#E0A21A', '#E0446A', '#18A0D8', '#8A5CF6', '#8A8FB0'];

// Amounts are shown in yuan (the demo currency of Alipay and WeChat Pay).
export const money = (n) => `¥${nf.format(n)}`;

export const compact = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k` : String(Math.round(n)));

// Number that counts up to its target (timer based, so it also finishes in a background tab).
export function useCountUp(target, ms = 900) {
  const [value, setValue] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || target == null) { setValue(target ?? 0); from.current = target ?? 0; return undefined; }
    const start = performance.now();
    const a = from.current;
    const id = setInterval(() => {
      const t = Math.min(1, (performance.now() - start) / ms);
      const e = 1 - (1 - t) ** 3;
      setValue(Math.round(a + (target - a) * e));
      if (t >= 1) { clearInterval(id); from.current = target; }
    }, 30);
    return () => { clearInterval(id); from.current = target; };
  }, [target, ms]);
  return value;
}

// Scale with round steps that divide by four: the grid lines show clean values and the chart uses its height well.
const STEPS = [1, 1.2, 1.6, 2, 2.4, 3.2, 4, 4.8, 6, 8, 10];
export function niceMax(v) {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  return (STEPS.find((s) => v / p <= s) || 10) * p;
}

// Small trend line drawn inside a card.
export function Spark({ values, color }) {
  const W = 120, H = 36, pad = 3;
  const n = values.length;
  if (n < 2) return null;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [pad + (i * (W - 2 * pad)) / (n - 1), H - pad - (v / max) * (H - 2 * pad)]);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  const last = pts[n - 1];
  return (
    <svg className="spark" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
      <path d={`${line} L${last[0]},${H} L${pts[0][0]},${H} Z`} fill={color} opacity=".13" />
      <path className="spark-line" d={line} pathLength="1" stroke={color} />
      <circle className="spark-dot" cx={last[0]} cy={last[1]} r="2.6" fill={color} />
    </svg>
  );
}

// "▲ 18 % vs previous period". `better` tells which direction is good news: 'up' (default), 'down' (e.g. a delay) or 'none'.
export function Delta({ pct, title, better = 'up' }) {
  if (pct == null) return <span className="delta none" title={title}>no earlier data</span>;
  const up = pct >= 0;
  const tone = better === 'none' ? 'flat' : (up === (better === 'up') ? 'up' : 'down');
  return <span className={`delta ${tone}`} title={title}>{up ? '▲' : '▼'} {Math.abs(pct)}% <i>vs previous period</i></span>;
}

export function Kpi({ label, value, prefix = '', suffix = '', tone, hint, spark, color, delta }) {
  const shown = useCountUp(value);
  return (
    <div className={`kpi ${tone}`}>
      <span className="kpi-l">{label}</span>
      <b className="kpi-v">{value == null ? '—' : `${prefix}${nf.format(shown)}${suffix}`}</b>
      {delta}
      <span className="kpi-h">{hint}</span>
      {spark && <Spark values={spark} color={color} />}
    </div>
  );
}

// Donut: each segment draws itself. With `onPick`, a click on a segment or on its legend line keeps only that item.
export function DonutChart({ items, selected, onPick, onClear, unit = 'total', colors = PALETTE, clearLabel = 'Show all', format = nf.format }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(false); const id = setTimeout(() => setReady(true), 60); return () => clearTimeout(id); }, [items]);
  const shown = items.filter((r) => r.v > 0);
  const total = shown.reduce((a, r) => a + r.v, 0);
  const R = 62, C = 2 * Math.PI * R;
  let offset = 0;
  const pickable = (r) => onPick && r.id != null;
  return (
    <div className="donut-box">
      <svg viewBox="0 0 180 180" role="img" aria-label={`Breakdown, ${unit}`}>
        <circle cx="90" cy="90" r={R} className="donut-bg" />
        {shown.map((r, i) => {
          const len = (r.v / total) * C;
          const seg = (
            <circle key={r.name} cx="90" cy="90" r={R} className="donut-seg" stroke={colors[i % colors.length]}
              style={{ transitionDelay: `${i * 120}ms`, cursor: pickable(r) ? 'pointer' : 'default' }}
              strokeDasharray={`${ready ? Math.max(len - 2, 0) : 0} ${C}`} strokeDashoffset={-offset}
              onClick={() => pickable(r) && onPick(r.id)}>
              <title>{`${r.name}: ${format(r.v)}${pickable(r) ? '. Click to filter.' : ''}`}</title>
            </circle>
          );
          offset += len;
          return seg;
        })}
        <text x="90" y="86" textAnchor="middle" className="donut-n">{format(total)}</text>
        <text x="90" y="106" textAnchor="middle" className="donut-l">{unit}</text>
      </svg>
      <ul className="legend">
        {shown.length === 0 && <li className="muted">Nothing yet.</li>}
        {shown.map((r, i) => (
          <li key={r.name}>
            <button type="button" className="legend-btn" disabled={!pickable(r)} onClick={() => onPick(r.id)} aria-label={pickable(r) ? `Show only ${r.name}` : r.name}>
              <i className="dot" style={{ background: colors[i % colors.length] }} /><span>{r.name}</span><b>{format(r.v)}</b><em>{Math.round((r.v / total) * 100)}%</em>
            </button>
          </li>
        ))}
        {selected && onClear && <li><button type="button" className="btn ghost" onClick={onClear}>{clearLabel}</button></li>}
      </ul>
    </div>
  );
}

// Quick periods for the Finance and Reports pages: one click sets the dates and the grouping.
const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export function quickPeriods() {
  const t = new Date();
  return [
    { id: 'month', label: 'This month', dateFrom: isoDay(new Date(t.getFullYear(), t.getMonth(), 1)), dateTo: isoDay(t), granularity: 'week' },
    { id: '3m', label: 'Last 3 months', dateFrom: isoDay(new Date(t.getFullYear(), t.getMonth() - 2, 1)), dateTo: isoDay(t), granularity: 'month' },
    { id: '6m', label: 'Last 6 months', dateFrom: '', dateTo: '', granularity: 'month' },
    { id: 'year', label: 'This year', dateFrom: isoDay(new Date(t.getFullYear(), 0, 1)), dateTo: isoDay(t), granularity: 'month' },
  ];
}

export function PeriodPresets({ dateFrom, dateTo, granularity, onPick }) {
  const list = quickPeriods();
  const active = list.find((p) => p.dateFrom === dateFrom && p.dateTo === dateTo && p.granularity === granularity)?.id;
  return (
    <div className="presets" role="group" aria-label="Quick periods">
      {list.map((p) => (
        <button key={p.id} type="button" className={`preset${active === p.id ? ' on' : ''}`} aria-pressed={active === p.id} onClick={() => onPick(p)}>{p.label}</button>
      ))}
    </div>
  );
}
