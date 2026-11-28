import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icon.jsx';
import { Strip } from '../components/Lists.jsx';
import { Delta, DonutChart, Kpi, PeriodPresets, compact, niceMax, nf } from '../components/charts.jsx';
import { STAGES, STATUSES } from '../data.js';
import { downloadReportCsv, fmtWhen, getReport, getReportTrends } from '../api.js';

const STATUS_COLORS = ['#8A8FB0', '#18A0D8', '#E0A21A', '#0B9F6E', '#3340F5'];
const LODGED = '#3340F5';
const RESOLVED = '#0B9F6E';
const OPEN = '#E0A21A';

// Lodged and resolved complaints per week or month (bars), with the number still open at the end of each one (line, right scale).
// Click a bar to zoom into that month or week.
function FlowChart({ series, animKey, onZoom }) {
  const [tip, setTip] = useState(null);
  const W = 760, H = 300, L = 46, R = 50, T = 16, B = 40;
  const iw = W - L - R, ih = H - T - B;
  const max = niceMax(Math.max(...series.map((s) => Math.max(s.created, s.resolved)), 0));
  const openMax = niceMax(Math.max(...series.map((s) => s.open_end), 0));
  const band = iw / Math.max(series.length, 1);
  const bw = Math.min(22, band * 0.3);
  const y = (v) => T + ih - (v / max) * ih;
  const yo = (v) => T + ih - (v / openMax) * ih;
  const cx = (i) => L + band * i + band / 2;
  const empty = series.every((s) => s.created + s.resolved === 0);
  const line = series.map((s, i) => `${i ? 'L' : 'M'}${cx(i).toFixed(1)},${yo(s.open_end).toFixed(1)}`).join(' ');
  const lastI = series.length - 1;
  return (
    <div className="chart-wrap" onMouseLeave={() => setTip(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label="Complaints lodged and resolved over time, with the number still open">
        {[0, 1, 2, 3, 4].map((i) => (
          <g key={i}>
            <line x1={L} x2={W - R} y1={y((max / 4) * i)} y2={y((max / 4) * i)} className="grid" />
            <text x={L - 8} y={y((max / 4) * i) + 4} textAnchor="end" className="axis">{compact((max / 4) * i)}</text>
            <text x={W - R + 8} y={y((max / 4) * i) + 4} className="axis open">{compact((openMax / 4) * i)}</text>
          </g>
        ))}
        <g key={animKey}>
          {series.map((s, i) => {
            const delay = `${i * 55}ms`;
            return (
              <g key={s.start} className={tip === i ? 'col on' : 'col'}>
                {s.created > 0 && <rect className="bar-l grow" style={{ animationDelay: delay }} x={cx(i) - bw - 2} y={y(s.created)} width={bw} height={(s.created / max) * ih} rx="3" />}
                {s.resolved > 0 && <rect className="bar-c grow" style={{ animationDelay: delay }} x={cx(i) + 2} y={y(s.resolved)} width={bw} height={(s.resolved / max) * ih} rx="3" />}
              </g>
            );
          })}
          <path className="open-line" d={line} pathLength="1" />
          {series.map((s, i) => <circle key={s.start} className="open-pt" cx={cx(i)} cy={yo(s.open_end)} r={i === lastI ? 4.5 : 2.6} />)}
          <circle className="open-pulse" cx={cx(lastI)} cy={yo(series[lastI]?.open_end ?? 0)} r="4.5" />
        </g>
        {series.map((s, i) => (
          <g key={`h${s.start}`}>
            <text x={cx(i)} y={H - 16} textAnchor="middle" className="axis">{s.label}</text>
            <rect x={L + band * i} y={T} width={band} height={ih} className="hit" tabIndex={0} role="button"
              aria-label={`${s.label}: ${s.created} lodged, ${s.resolved} resolved, ${s.open_end} still open. Press Enter to zoom in.`}
              onMouseEnter={() => setTip(i)} onFocus={() => setTip(i)} onBlur={() => setTip(null)}
              onClick={() => onZoom(s)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onZoom(s); } }} />
          </g>
        ))}
      </svg>
      {empty && <p className="chart-empty">No complaint in this period.</p>}
      {tip != null && series[tip] && (
        <div className="tip" style={{ left: `${(cx(tip) / W) * 100}%` }} role="status">
          <b>{series[tip].label}</b>
          <span><i className="dot" style={{ background: LODGED }} />Lodged {series[tip].created}</span>
          <span><i className="dot" style={{ background: RESOLVED }} />Resolved {series[tip].resolved}</span>
          <span><i className="dot" style={{ background: OPEN }} />Still open at the end {series[tip].open_end}</span>
          {series[tip].avg_hours != null && <span>Average resolution {series[tip].avg_hours} h</span>}
          <em>Click to zoom in</em>
        </div>
      )}
    </div>
  );
}

// Complaints by stage, as bars that grow when the data arrives.
function StatusBars({ byStatus, total }) {
  const [ready, setReady] = useState(false);
  useEffect(() => { setReady(false); const id = setTimeout(() => setReady(true), 60); return () => clearTimeout(id); }, [byStatus]);
  const max = Math.max(...STATUSES.map((s) => byStatus[s] ?? 0), 1);
  if (!total) return <p className="muted">No complaint in this period.</p>;
  return (
    <div className="bars">
      {STATUSES.map((s, i) => {
        const n = byStatus[s] ?? 0;
        return (
          <div className="bar" key={s}>
            <div className="t"><b>{STAGES[i]}</b><span>{n} of {total} · {Math.round((n / total) * 100)}%</span></div>
            <div className="b"><i style={{ width: ready ? `${(n / max) * 100}%` : '0%', background: STATUS_COLORS[i] }} /></div>
          </div>
        );
      })}
    </div>
  );
}

// Administrator: the whole university, one category if wanted. Coordinator: only their own department (decided by the server).
export default function Reports({ role, onError }) {
  const [granularity, setGranularity] = useState('month');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [trends, setTrends] = useState(null);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [csvBusy, setCsvBusy] = useState(false);
  const [err, setErr] = useState('');
  const [animKey, setAnimKey] = useState(0);
  const admin = role === 'admin';

  const load = useCallback(async () => {
    if (dateFrom && dateTo && dateFrom > dateTo) return setErr('The start date must be before the end date.');
    setErr('');
    setBusy(true);
    try {
      const category = admin ? categoryId : '';
      const t = await getReportTrends(role, { granularity, dateFrom, dateTo, categoryId: category });
      // the figures below use the very period of the chart, so every block of the page talks about the same complaints
      const r = await getReport(role, { dateFrom: t.date_from, dateTo: t.date_to, categoryId: category });
      setTrends(t);
      setReport(r);
      setAnimKey((k) => k + 1);
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }, [role, admin, granularity, dateFrom, dateTo, categoryId, onError]);

  useEffect(() => { load(); }, [load]);

  const filtered = dateFrom || dateTo || categoryId;
  const reset = () => { setDateFrom(''); setDateTo(''); setCategoryId(''); };
  const zoom = (b) => { setDateFrom(b.start); setDateTo(b.end); if (granularity === 'month') setGranularity('week'); };

  const csv = async () => {
    setCsvBusy(true);
    try {
      await downloadReportCsv(role, { dateFrom: trends.date_from, dateTo: trends.date_to, categoryId: admin ? categoryId : '' });
    } catch (e) {
      onError(e);
    } finally {
      setCsvBusy(false);
    }
  };

  const s = trends?.series || [];
  const prev = trends?.previous;
  const answered = report ? report.satisfied + report.not_satisfied : 0;
  const satisfaction = answered ? Math.round((100 * report.satisfied) / answered) : null;
  const scopeLabel = !trends ? '' : trends.scope === 'all' ? 'All departments' : trends.scope === 'none' ? 'No department assigned' : `Department: ${trends.scope}`;

  return (
    <div className="finance">
      <section className="panel pad fin-filters">
        <div className="fin-presets"><PeriodPresets dateFrom={dateFrom} dateTo={dateTo} granularity={granularity}
          onPick={(p) => { setDateFrom(p.dateFrom); setDateTo(p.dateTo); setGranularity(p.granularity); }} /></div>
        <div className="field"><span className="l" id="rep-g">Group by</span>
          <div className="seg" role="group" aria-labelledby="rep-g">
            {[['week', 'Weeks'], ['month', 'Months']].map(([k, t]) => (
              <button key={k} type="button" className={granularity === k ? 'on' : ''} aria-pressed={granularity === k} onClick={() => setGranularity(k)}>{t}</button>
            ))}
          </div>
        </div>
        <label className="field"><span className="l">From</span>
          <input className="input" type="date" value={dateFrom} max={dateTo || undefined} onChange={(e) => setDateFrom(e.target.value)} /></label>
        <label className="field"><span className="l">To</span>
          <input className="input" type="date" value={dateTo} min={dateFrom || undefined} onChange={(e) => setDateTo(e.target.value)} /></label>
        {admin && (
          <label className="field"><span className="l">Category</span>
            <select className="input" value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
              <option value="">All categories</option>
              {(trends?.categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select></label>
        )}
        <button className="btn" disabled={csvBusy || !trends} onClick={csv}><Icon name="upload" />{csvBusy ? 'Preparing…' : 'Download CSV'}</button>
        {filtered && <button className="btn ghost" onClick={reset}>Clear filters</button>}
        {err && <p className="error" role="alert" style={{ margin: 0, flexBasis: '100%' }}>{err}</p>}
      </section>

      {!trends || !report ? (
        <div className="panel empty"><b>Loading…</b></div>
      ) : (
        <div className={busy ? 'fin-body busy' : 'fin-body'}>
          <p className="fin-period"><b>{scopeLabel}</b> · period <b>{trends.date_from}</b> to <b>{trends.date_to}</b> ({trends.period_days} days)
            {' '}· compared with <b>{prev.from}</b> to <b>{prev.to}</b></p>

          <div className="kpis">
            <Kpi label="Complaints lodged" value={trends.created} tone="brand" color={LODGED} spark={s.map((b) => b.created)}
              delta={<Delta pct={trends.deltas.created_pct} better="none" title={`Previous period: ${prev.created} lodged`} />}
              hint="in the period" />
            <Kpi label="Resolved" value={trends.resolved} tone="ok" color={RESOLVED} spark={s.map((b) => b.resolved)}
              delta={<Delta pct={trends.deltas.resolved_pct} title={`Previous period: ${prev.resolved} resolved`} />}
              hint="complaints resolved in the period" />
            <Kpi label="Average resolution time" value={trends.avg_hours} suffix=" h" tone="warn" color={OPEN} spark={s.map((b) => b.avg_hours ?? 0)}
              delta={<Delta pct={trends.deltas.avg_hours_pct} better="down" title={`Previous period: ${prev.avg_hours ?? '—'} h`} />}
              hint={trends.avg_hours != null ? `${(trends.avg_hours / 24).toFixed(1)} days on average` : 'nothing resolved yet'} />
            <Kpi label="Student satisfaction" value={satisfaction} suffix="%" tone="info" color="#18A0D8"
              hint={answered ? `${report.satisfied} satisfied, ${report.not_satisfied} not satisfied` : 'no answer yet'} />
          </div>

          <Strip items={[
            [trends.backlog_now, 'Open now (all periods)'],
            [report.awaiting_review, 'Waiting for the student'],
            [report.rejected_pending, 'Rejected, to reassign'],
            [report.rejections_total, 'Rejections'],
          ]} />

          <section className="panel pad">
            <div className="fin-head">
              <h3>{granularity === 'week' ? 'Weekly' : 'Monthly'} complaints</h3>
              <div className="key">
                <span><i className="dot" style={{ background: LODGED }} />Lodged</span>
                <span><i className="dot" style={{ background: RESOLVED }} />Resolved</span>
                <span><i className="dot" style={{ background: OPEN }} />Still open at the end (right scale)</span>
              </div>
            </div>
            <FlowChart series={s} animKey={animKey} onZoom={zoom} />
            <p className="hint" style={{ marginBottom: 0 }}>Click a bar to zoom in. A complaint counts as lodged on the day it was submitted and as resolved on the day a coordinator resolved it.</p>
          </section>

          <div className="two">
            <section className="panel pad"><h3>By stage</h3><StatusBars byStatus={report.by_status} total={report.total} /></section>
            <section className="panel pad"><h3>{admin ? 'By category' : 'Student satisfaction'}</h3>
              {admin ? (
                <DonutChart unit="complaints" clearLabel="Show all categories" selected={categoryId}
                  items={Object.entries(report.by_category).map(([name, v]) => ({
                    id: (trends.categories.find((c) => c.name === name) || {}).id, name, v }))}
                  onPick={(id) => setCategoryId(String(id))} onClear={() => setCategoryId('')} />
              ) : (
                <DonutChart unit="answers" colors={[RESOLVED, '#E0446A', OPEN]}
                  items={[{ id: 's', name: 'Satisfied', v: report.satisfied }, { id: 'n', name: 'Not satisfied', v: report.not_satisfied },
                    { id: 'w', name: 'Waiting for the student', v: report.awaiting_review }]} />
              )}
            </section>
          </div>

          <section className="panel pad">
            <div className="fin-head"><h3>Oldest open complaints</h3>
              {trends.backlog_now > 0 && <span className="muted">{trends.backlog_now} open in total</span>}</div>
            {trends.oldest_open.length === 0 ? <p className="muted">Nothing is waiting: every complaint is resolved.</p> : (
              <div className="tablewrap">
                <table>
                  <thead><tr><th>Complaint</th><th>Category</th><th>Stage</th><th>Handled by</th><th>Open for</th></tr></thead>
                  <tbody>
                    {trends.oldest_open.map((r) => {
                      const tone = r.days_open >= 14 ? 'bad' : r.days_open >= 7 ? 'warn' : 'ok';
                      return (
                        <tr key={r.reference}>
                          <td><span className="ref">{r.reference}</span><span className="ttl">{r.title}</span></td>
                          <td className="muted">{r.category}</td>
                          <td>{STAGES[STATUSES.indexOf(r.status)]}</td>
                          <td>{r.assignee || <span className="muted">Not assigned</span>}</td>
                          <td><span className={`wait ${tone}`} title={`Lodged ${fmtWhen(r.created_at)}`}>{r.days_open === 0 ? 'today' : `${r.days_open} day${r.days_open > 1 ? 's' : ''}`}</span></td>
                        </tr>
                      );
                    })}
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
