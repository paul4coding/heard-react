import { useCallback, useEffect, useRef, useState } from 'react';
import { fmtWhen, getFinance } from '../api.js';

const nf = new Intl.NumberFormat('en-US');
const METHOD = { ALIPAY: 'Alipay', WECHAT: 'WeChat Pay', BANK: 'Bank transfer', OTHER: 'Other' };
const PALETTE = ['#3340F5', '#0B9F6E', '#E0A21A', '#E0446A', '#18A0D8', '#8A5CF6', '#8A8FB0'];

// Number that counts up to its target (timer based, so it also finishes in a background tab).
function useCountUp(target, ms = 900) {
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

function Kpi({ label, value, suffix = '', tone, hint }) {
  const shown = useCountUp(value);
  return (
    <div className={`kpi ${tone}`}>
      <span className="kpi-l">{label}</span>
      <b className="kpi-v">{value == null ? '—' : `${nf.format(shown)}${suffix}`}</b>
      <span className="kpi-h">{hint}</span>
    </div>
  );
}

function niceMax(v) {
  if (v <= 0) return 100;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
}

// Stacked bars: collected (bottom) + unpaid (top), one column per week or month. Bars grow when the data changes.
function BarChart({ series, animKey }) {
  const [tip, setTip] = useState(null);
  const W = 720, H = 280, L = 54, R = 10, T = 14, B = 40;
  const iw = W - L - R, ih = H - T - B;
  const max = niceMax(Math.max(...series.map((s) => s.collected + s.unpaid), 0));
  const band = iw / Math.max(series.length, 1);
  const bw = Math.min(46, band * 0.58);
  const y = (v) => T + ih - (v / max) * ih;
  const empty = series.every((s) => s.collected + s.unpaid === 0);
  const ticks = [0, 1, 2, 3, 4].map((i) => (max / 4) * i);
  return (
    <div className="chart-wrap" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Collected and unpaid amounts over time">
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" />
            <text x={L - 8} y={y(t) + 4} textAnchor="end" className="axis">{nf.format(Math.round(t))}</text>
          </g>
        ))}
        <g key={animKey}>
          {series.map((s, i) => {
            const x = L + band * i + (band - bw) / 2;
            const hc = (s.collected / max) * ih, hu = (s.unpaid / max) * ih;
            const delay = `${i * 55}ms`;
            return (
              <g key={s.start}>
                {s.unpaid > 0 && <rect className="bar-u grow" style={{ animationDelay: delay }} x={x} y={y(s.collected + s.unpaid)} width={bw} height={hu} rx="4" />}
                {s.collected > 0 && <rect className="bar-c grow" style={{ animationDelay: delay }} x={x} y={y(s.collected)} width={bw} height={hc} rx="4" />}
                <text x={x + bw / 2} y={H - 16} textAnchor="middle" className="axis">{s.label}</text>
                <rect x={L + band * i} y={T} width={band} height={ih} className="hit" tabIndex={0}
                  aria-label={`${s.label}: collected ${s.collected}, unpaid ${s.unpaid}`}
                  onMouseEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)} />
              </g>
            );
          })}
        </g>
      </svg>
      {empty && <p className="chart-empty">No invoices in this period.</p>}
      {tip != null && series[tip] && (
        <div className="tip" style={{ left: `${((L + band * (tip + 0.5)) / W) * 100}%` }} role="status">
          <b>{series[tip].label}</b>
          <span><i className="dot c" />Collected {nf.format(series[tip].collected)}</span>
          <span><i className="dot u" />Unpaid {nf.format(series[tip].unpaid)}</span>
        </div>
      )}
    </div>
  );
}

// Donut by category: each segment draws itself.
function Donut({ rows }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(false); const id = setTimeout(() => setReady(true), 60); return () => clearTimeout(id); }, [rows]);
  const items = rows.map((r) => ({ name: r.category, v: r.collected + r.unpaid + r.review })).filter((r) => r.v > 0);
  const total = items.reduce((a, r) => a + r.v, 0);
  const R = 62, C = 2 * Math.PI * R;
  let offset = 0;
  return (
    <div className="donut-box">
      <svg viewBox="0 0 180 180" role="img" aria-label="Invoices by category">
        <circle cx="90" cy="90" r={R} className="donut-bg" />
        {items.map((r, i) => {
          const len = (r.v / total) * C;
          const seg = (
            <circle key={r.name} cx="90" cy="90" r={R} className="donut-seg" stroke={PALETTE[i % PALETTE.length]}
              strokeDasharray={`${ready ? Math.max(len - 2, 0) : 0} ${C}`} strokeDashoffset={-offset}
              style={{ transitionDelay: `${i * 120}ms` }} />
          );
          offset += len;
          return seg;
        })}
        <text x="90" y="86" textAnchor="middle" className="donut-n">{nf.format(total)}</text>
        <text x="90" y="106" textAnchor="middle" className="donut-l">invoiced</text>
      </svg>
      <ul className="legend">
        {items.length === 0 && <li className="muted">Nothing invoiced yet.</li>}
        {items.map((r, i) => (
          <li key={r.name}><i className="dot" style={{ background: PALETTE[i % PALETTE.length] }} /><span>{r.name}</span><b>{nf.format(r.v)}</b><em>{Math.round((r.v / total) * 100)}%</em></li>
        ))}
      </ul>
    </div>
  );
}

function Methods({ rows }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(false); const id = setTimeout(() => setReady(true), 60); return () => clearTimeout(id); }, [rows]);
  const max = Math.max(...rows.map((r) => r.amount), 1);
  if (!rows.length) return <p className="muted">No payment yet.</p>;
  return (
    <div className="bars">
      {rows.map((r) => (
        <div className="bar" key={r.method}>
          <div className="t"><b>{METHOD[r.method] || r.method}</b><span>{nf.format(r.amount)} · {r.count} payment{r.count > 1 ? 's' : ''}</span></div>
          <div className="b"><i style={{ width: ready ? `${(r.amount / max) * 100}%` : '0%' }} /></div>
        </div>
      ))}
    </div>
  );
}

export default function Finance({ onError }) {
  const [granularity, setGranularity] = useState('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [animKey, setAnimKey] = useState(0);

  const load = useCallback(async () => {
    if (dateFrom && dateTo && dateFrom > dateTo) return setErr('The start date must be before the end date.');
    setErr('');
    setBusy(true);
    try {
      setData(await getFinance({ granularity, dateFrom, dateTo, categoryId }));
      setAnimKey((k) => k + 1);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }, [granularity, dateFrom, dateTo, categoryId, onError]);

  useEffect(() => { load(); }, [load]);

  const filtered = dateFrom || dateTo || categoryId;
  const reset = () => { setDateFrom(''); setDateTo(''); setCategoryId(''); };

  return (
    <div className="finance">
      <section className="panel pad fin-filters">
        <div className="field"><span className="l" id="fin-g">Group by</span>
          <div className="seg" role="group" aria-labelledby="fin-g">
            {[['week', 'Weeks'], ['month', 'Months']].map(([k, t]) => (
              <button key={k} type="button" className={granularity === k ? 'on' : ''} aria-pressed={granularity === k} onClick={() => setGranularity(k)}>{t}</button>
            ))}
          </div>
        </div>
        <label className="field"><span className="l">From</span>
          <input className="input" type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} /></label>
        <label className="field"><span className="l">To</span>
          <input className="input" type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} /></label>
        <label className="field"><span className="l">Category</span>
          <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">All categories</option>
            {(data?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></label>
        {filtered && <button className="btn ghost" onClick={reset}>Clear filters</button>}
        {err && <p className="error" role="alert" style={{ margin: 0, flexBasis: '100%' }}>{err}</p>}
      </section>

      {!data ? (
        <div className="panel empty"><b>Loading…</b></div>
      ) : (
        <div className={busy ? 'fin-body busy' : 'fin-body'}>
          <div className="kpis">
            <Kpi label="Collected" value={data.collected} tone="ok" hint={`${data.paid_count} payment${data.paid_count === 1 ? '' : 's'} received`} />
            <Kpi label="Still unpaid" value={data.unpaid} tone="warn" hint={`${data.unpaid_count} validated invoice${data.unpaid_count === 1 ? '' : 's'} waiting`} />
            <Kpi label="Waiting for validation" value={data.to_validate} tone="info" hint={`${data.to_validate_count} proposed, not validated yet`} />
            <Kpi label="Collection rate" value={data.collection_rate} suffix="%" tone="brand"
              hint={data.average_invoice != null ? `Average invoice ${nf.format(data.average_invoice)}` : 'No invoice yet'} />
          </div>

          <section className="panel pad">
            <div className="fin-head">
              <h3>{granularity === 'week' ? 'Weekly' : 'Monthly'} money in</h3>
              <div className="key"><span><i className="dot c" />Collected</span><span><i className="dot u" />Unpaid</span></div>
            </div>
            <BarChart series={data.series} animKey={animKey} />
            <p className="hint" style={{ marginBottom: 0 }}>Collected counts on the day of payment, unpaid on the day the invoice was validated. Amounts are in demo currency units.</p>
          </section>

          <div className="two">
            <section className="panel pad"><h3>By category</h3><Donut rows={data.by_category} /></section>
            <section className="panel pad"><h3>Payment methods</h3><Methods rows={data.by_method} /></section>
          </div>

          <section className="panel pad">
            <h3>Latest payments</h3>
            {data.recent.length === 0 ? <p className="muted">No payment in this selection.</p> : (
              <div className="tablewrap">
                <table>
                  <thead><tr><th>Receipt</th><th>Student</th><th>Category</th><th>Method</th><th>Paid</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
                  <tbody>
                    {data.recent.map((r) => (
                      <tr key={r.receipt}><td><span className="ref">{r.receipt}</span><span className="ttl">{r.reference}</span></td><td>{r.student}</td><td className="muted">{r.category}</td>
                        <td>{METHOD[r.method] || r.method}</td><td className="muted">{fmtWhen(r.paid_at)}</td><td style={{ textAlign: 'right' }}><b>{nf.format(r.amount)}</b></td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
