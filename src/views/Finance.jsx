import { useCallback, useEffect, useState } from 'react';
import { downloadFinanceCsv, fmtWhen, getFinance, remindPayment } from '../api.js';
import { Delta, DonutChart, Kpi, PeriodPresets, compact, money, niceMax, nf } from '../components/charts.jsx';
import Icon from '../components/Icon.jsx';

const METHOD = { ALIPAY: 'Alipay', WECHAT: 'WeChat Pay', BANK: 'Bank transfer', OTHER: 'Other' };
const DAY = 24 * 3600 * 1000;

// Stacked bars (collected + unpaid) and, over them, the running total of what was collected (right-hand scale).
// Click a bar to zoom into that month or week. Everything draws itself when the data changes.
function BarChart({ series, animKey, onZoom }) {
  const [tip, setTip] = useState(null);
  const W = 760, H = 300, L = 54, R = 50, T = 16, B = 40;
  const iw = W - L - R, ih = H - T - B;
  const max = niceMax(Math.max(...series.map((s) => s.collected + s.unpaid), 0));
  const cumulative = series.reduce((acc, s) => [...acc, (acc[acc.length - 1] || 0) + s.collected], []);
  const cumMax = niceMax(cumulative[cumulative.length - 1] || 0);
  const band = iw / Math.max(series.length, 1);
  const bw = Math.min(46, band * 0.56);
  const y = (v) => T + ih - (v / max) * ih;
  const yc = (v) => T + ih - (v / cumMax) * ih;
  const cx = (i) => L + band * i + band / 2;
  const empty = series.every((s) => s.collected + s.unpaid === 0);
  const line = cumulative.map((v, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)},${yc(v).toFixed(1)}`).join(' ');
  const lastI = series.length - 1;
  return (
    <div className="chart-wrap" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Collected and unpaid amounts over time, with the running total">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y((max / 4) * i)} y2={y((max / 4) * i)} className="grid" />
            <text x={L - 8} y={y((max / 4) * i) + 4} textAnchor="end" className="axis">{compact((max / 4) * i)}</text>
            <text x={W - R + 8} y={y((max / 4) * i) + 4} className="axis cum">{compact((cumMax / 4) * i)}</text>
          </g>
        ))}
        <g key={animKey}>
          {series.map((s, i) => {
            const x = cx(i) - bw / 2;
            const delay = `${i * 55}ms`;
            return (
              <g key={s.start} className={tip === i ? 'col on' : 'col'}>
                {s.unpaid > 0 && <rect className="bar-u grow" style={{ animationDelay: delay }} x={x} y={y(s.collected + s.unpaid)} width={bw} height={(s.unpaid / max) * ih} rx="4" />}
                {s.collected > 0 && <rect className="bar-c grow" style={{ animationDelay: delay }} x={x} y={y(s.collected)} width={bw} height={(s.collected / max) * ih} rx="4" />}
              </g>
            );
          })}
          {cumulative[lastI] > 0 && (
            <>
              <path className="cum-line" d={line} pathLength="1" />
              {cumulative.map((v, i) => <circle key={i} className="cum-pt" cx={cx(i)} cy={yc(v)} r={i === lastI ? 4.5 : 2.6} />)}
              <circle className="cum-pulse" cx={cx(lastI)} cy={yc(cumulative[lastI])} r="4.5" />
            </>
          )}
        </g>
        {series.map((s, i) => (
          <g key={`h${s.start}`}>
            <text x={cx(i)} y={H - 16} textAnchor="middle" className="axis">{s.label}</text>
            <rect x={L + band * i} y={T} width={band} height={ih} className="hit" tabIndex={0} role="button"
              aria-label={`${s.label}: collected ${s.collected}, unpaid ${s.unpaid}. Press Enter to zoom in.`}
              onMouseEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}
              onClick={() => onZoom(s)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onZoom(s); } }} />
          </g>
        ))}
      </svg>
      {empty && <p className="chart-empty">No invoices in this period.</p>}
      {tip != null && series[tip] && (
        <div className="tip" style={{ left: `${(cx(tip) / W) * 100}%` }} role="status">
          <b>{series[tip].label}</b>
          <span><i className="dot c" />Collected {money(series[tip].collected)}</span>
          <span><i className="dot u" />Unpaid {money(series[tip].unpaid)}</span>
          <span><i className="dot t" />Running total {money(cumulative[tip])}</span>
          <em>Click to zoom in</em>
        </div>
      )}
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
          <div className="t"><b>{METHOD[r.method] || r.method}</b><span>{money(r.amount)} · {r.count} payment{r.count > 1 ? 's' : ''}</span></div>
          <div className="b"><i style={{ width: ready ? `${(r.amount / max) * 100}%` : '0%' }} /></div>
        </div>
      ))}
    </div>
  );
}

// Validated invoices that are still unpaid, the oldest first, with a one-click reminder (at most one a day per invoice).
function Chase({ rows, total, onRemind, busy }) {
  if (!rows.length) return <p className="muted">Nothing to chase: every validated invoice is paid.</p>;
  return (
    <>
      <div className="tablewrap">
        <table>
          <thead><tr><th>Student</th><th>Invoice</th><th style={{ textAlign: 'right' }}>Amount</th><th>Waiting</th><th>Reminder</th></tr></thead>
          <tbody>
            {rows.map((r) => {
              const recent = r.last_reminder_at && Date.now() - new Date(`${r.last_reminder_at}Z`).getTime() < DAY;
              const tone = r.days_waiting >= 14 ? 'bad' : r.days_waiting >= 7 ? 'warn' : 'ok';
              return (
                <tr key={r.designation_id}>
                  <td>{r.student}</td>
                  <td><span className="ref">{r.invoice_number}</span><span className="ttl">{r.reference}</span></td>
                  <td style={{ textAlign: 'right' }}><b>{money(r.amount)}</b></td>
                  <td><span className={`wait ${tone}`}>{r.days_waiting === 0 ? 'today' : `${r.days_waiting} day${r.days_waiting > 1 ? 's' : ''}`}</span></td>
                  <td>
                    {recent
                      ? <span className="muted">Reminded {fmtWhen(r.last_reminder_at)}</span>
                      : <button className="btn" disabled={busy === r.designation_id} onClick={() => onRemind(r)}>{busy === r.designation_id ? 'Sending…' : 'Send reminder'}</button>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {total > rows.length && <p className="hint" style={{ marginBottom: 0 }}>Showing the {rows.length} oldest of {total} unpaid invoices.</p>}
    </>
  );
}

export default function Finance({ onError, onNotify }) {
  const [granularity, setGranularity] = useState('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [reminding, setReminding] = useState(null);
  const [csvBusy, setCsvBusy] = useState(false);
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
  // Zoom: a month becomes its weeks, a week becomes that single week.
  const zoom = (bucket) => { setDateFrom(bucket.start); setDateTo(bucket.end); if (granularity === 'month') setGranularity('week'); };

  const exportCsv = async () => {
    setCsvBusy(true);
    try {
      await downloadFinanceCsv({ granularity, dateFrom: data.date_from, dateTo: data.date_to, categoryId });
    } catch (e) {
      onError(e);
    } finally {
      setCsvBusy(false);
    }
  };

  const remind = async (row) => {
    setReminding(row.designation_id);
    try {
      await remindPayment(row.designation_id);
      onNotify?.(`Reminder sent to ${row.student}`);
      await load();
    } catch (e) {
      onError(e);
    } finally {
      setReminding(null);
    }
  };

  const s = data?.series || [];
  const rate = s.map((b) => (b.collected + b.unpaid ? Math.round((100 * b.collected) / (b.collected + b.unpaid)) : 0));
  const prev = data?.previous;

  return (
    <div className="finance">
      <section className="panel pad fin-filters">
        <div className="fin-presets"><PeriodPresets dateFrom={dateFrom} dateTo={dateTo} granularity={granularity}
          onPick={(p) => { setDateFrom(p.dateFrom); setDateTo(p.dateTo); setGranularity(p.granularity); }} /></div>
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
        <button className="btn" disabled={!data || csvBusy} onClick={exportCsv}><Icon name="upload" />{csvBusy ? 'Preparing…' : 'Download CSV'}</button>
        {filtered && <button className="btn ghost" onClick={reset}>Clear filters</button>}
        {err && <p className="error" role="alert" style={{ margin: 0, flexBasis: '100%' }}>{err}</p>}
      </section>

      {!data ? (
        <div className="panel empty"><b>Loading…</b></div>
      ) : (
        <div className={busy ? 'fin-body busy' : 'fin-body'}>
          <p className="fin-period">Period: <b>{data.date_from}</b> to <b>{data.date_to}</b> ({data.period_days} days)
            {' '}· compared with <b>{prev.from}</b> to <b>{prev.to}</b></p>
          <div className="kpis">
            <Kpi label="Collected" value={data.collected} prefix="¥" tone="ok" color="#0B9F6E" spark={s.map((b) => b.collected)}
              delta={<Delta pct={data.deltas.collected_pct} title={`Previous period: ${money(prev.collected)} from ${prev.paid_count} payment(s)`} />}
              hint={`${data.paid_count} payment${data.paid_count === 1 ? '' : 's'} in the period`} />
            <Kpi label="Still unpaid" value={data.unpaid} prefix="¥" tone="warn" color="#E0A21A" spark={s.map((b) => b.unpaid)}
              hint={`${data.unpaid_count} validated invoice${data.unpaid_count === 1 ? '' : 's'}, all periods`} />
            <Kpi label="Waiting for validation" value={data.to_validate} prefix="¥" tone="info" color="#18A0D8" spark={s.map((b) => b.review)}
              hint={`${data.to_validate_count} proposed, not validated yet`} />
            <Kpi label="Collection rate" value={data.collection_rate} suffix="%" tone="brand" color="#3340F5" spark={rate}
              hint={data.average_invoice != null ? `Average invoice ${money(data.average_invoice)}` : 'No invoice yet'} />
          </div>

          <section className="panel pad">
            <div className="fin-head">
              <h3>{granularity === 'week' ? 'Weekly' : 'Monthly'} money in</h3>
              <div className="key"><span><i className="dot c" />Collected</span><span><i className="dot u" />Unpaid</span><span><i className="dot t" />Running total (right scale)</span></div>
            </div>
            <BarChart series={s} animKey={animKey} onZoom={zoom} />
            <p className="hint" style={{ marginBottom: 0 }}>Click a bar to zoom in. Collected counts on the day of payment, unpaid on the day the invoice was validated. Amounts are in yuan (¥), the demo currency.</p>
          </section>

          <div className="two">
            <section className="panel pad"><h3>By category</h3>
              <DonutChart unit="invoiced" format={money} clearLabel="Show all categories" selected={categoryId}
                items={data.by_category.map((r) => ({ id: r.category_id, name: r.category, v: r.collected + r.unpaid + r.review }))}
                onPick={(id) => setCategoryId(String(id))} onClear={() => setCategoryId('')} /></section>
            <section className="panel pad"><h3>Payment methods</h3><Methods rows={data.by_method} /></section>
          </div>

          <section className="panel pad">
            <div className="fin-head"><h3>Unpaid invoices to chase</h3>
              {data.to_chase_total > 0 && <span className="muted">{data.to_chase_total} waiting · {money(data.unpaid)} in total</span>}</div>
            <Chase rows={data.to_chase} total={data.to_chase_total} onRemind={remind} busy={reminding} />
          </section>

          <section className="panel pad">
            <h3>Latest payments</h3>
            {data.recent.length === 0 ? <p className="muted">No payment in this selection.</p> : (
              <div className="tablewrap">
                <table>
                  <thead><tr><th>Receipt</th><th>Student</th><th>Category</th><th>Method</th><th>Paid</th><th style={{ textAlign: 'right' }}>Amount</th></tr></thead>
                  <tbody>
                    {data.recent.map((r) => (
                      <tr key={r.receipt}><td><span className="ref">{r.receipt}</span><span className="ttl">{r.reference}</span></td><td>{r.student}</td><td className="muted">{r.category}</td>
                        <td>{METHOD[r.method] || r.method}</td><td className="muted">{fmtWhen(r.paid_at)}</td><td style={{ textAlign: 'right' }}><b>{money(r.amount)}</b></td></tr>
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
