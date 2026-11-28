import Icon from '../components/Icon.jsx';
import { Tracker } from '../components/Status.jsx';
import { Strip, QList, SecHead } from '../components/Lists.jsx';
import { Delta, Kpi, useCountUp } from '../components/charts.jsx';
import { SHOW_CATEGORIES } from '../data.js';

// The overview is a glance, not the full list: a few rows per block, then "See all complaints".
const ADMIN_ROWS = 6;
const REJECTED_ROWS = 3;
const QUEUE_ROWS = 8;
const DONE_ROWS = 5;

const count = (stats, ...keys) => keys.reduce((n, k) => n + (stats?.by_status?.[k] ?? 0), 0);
const Loading = () => <div className="panel empty"><b>Loading…</b></div>;

// `data` = { stats, items } : les compteurs viennent du serveur (exacts) ; les listes montrent les plaintes les plus récentes.
export function StudentOverview({ data, name, onOpen, onNew, onAll }) {
  if (!data) return <Loading />;
  const { stats, items } = data;
  const toReview = items.filter((c) => c.stage === 3 && !c.review);   // résolues : l'étudiant doit donner son avis
  const active = items.filter((c) => c.stage < 3);
  const done = items.filter((c) => c.stage >= 3 && !(c.stage === 3 && !c.review));
  const doneShown = done.slice(0, DONE_ROWS);
  const openCount = count(stats, 'SUBMITTED', 'ASSIGNED', 'IN_PROGRESS');
  const truncated = stats.total > items.length;

  return (
    <>
      <section className="panel welcome">
        <div>
          <h2>Hi {name.split(' ')[0]}, here is where things stand.</h2>
          <p>{openCount} {openCount === 1 ? 'complaint is' : 'complaints are'} open.</p>
        </div>
        <button className="btn lg" onClick={onNew}><Icon name="plus" />Lodge a complaint</button>
      </section>
      {toReview.length > 0 && (
        <>
          <SecHead title="Waiting for your opinion" note="Say if the resolution satisfies you" />
          <div className="panel pad"><QList list={toReview} empty="" onOpen={onOpen} /></div>
        </>
      )}
      <SecHead title="Open complaints" note="Select one to see every update" />
      {active.length ? (
        <div className="cards">
          {active.map((c) => (
            <button key={c.id} className="panel tcard" onClick={() => onOpen(c)}>
              <div className="hd"><span>{c.ref}</span><span>{c.cat ?? ''}</span></div>
              <h3>{c.title}</h3>
              <Tracker stage={c.stage} />
            </button>
          ))}
        </div>
      ) : (
        <div className="panel empty"><b>No open complaints</b>When you lodge one, you will be able to follow it here.</div>
      )}
      <SecHead title="Resolved" note="Completed complaints" />
      <div className="panel pad"><QList list={doneShown} empty="Resolved complaints will show up here." onOpen={onOpen} /></div>
      {(done.length > doneShown.length || truncated) && (
        <p className="more-note">
          {done.length > doneShown.length ? `${doneShown.length} of ${done.length} resolved complaints shown.` : `Showing your ${items.length} most recent of ${stats.total} complaints.`}{' '}
          <button className="btn ghost" style={{ height: 'auto', padding: '0 4px', color: 'var(--brand)' }} onClick={onAll}>See all complaints</button>
        </p>
      )}
    </>
  );
}

const hello = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
};

// A number that asks for attention: amber when something waits, green when all is clear. Click to go and deal with it.
function AttnCard({ n, label, caption, tone, onClick }) {
  const shown = useCountUp(n, 700);
  return (
    <button type="button" className={`attn ${n > 0 ? tone : 'ok'}`} onClick={onClick}>
      <b>{shown}</b>
      <span>{label}</span>
      <small>{n > 0 ? caption : 'All clear'}</small>
    </button>
  );
}

// Complaints over the recent weeks, compared with the weeks before.
function TrendCards({ trends }) {
  if (!trends) return null;
  const s = trends.series;
  const prev = trends.previous;
  return (
    <>
      <p className="fin-period" style={{ margin: '4px 0 -4px' }}>Last <b>{trends.period_days} days</b>, compared with the {trends.period_days} days before</p>
      <div className="kpis">
        <Kpi label="Lodged" value={trends.created} tone="brand" color="#3340F5" spark={s.map((b) => b.created)}
          delta={<Delta pct={trends.deltas.created_pct} better="none" title={`Before: ${prev.created} lodged`} />} hint="new complaints" />
        <Kpi label="Resolved" value={trends.resolved} tone="ok" color="#0B9F6E" spark={s.map((b) => b.resolved)}
          delta={<Delta pct={trends.deltas.resolved_pct} title={`Before: ${prev.resolved} resolved`} />} hint="complaints resolved" />
        <Kpi label="Average resolution" value={trends.avg_hours} suffix=" h" tone="warn" color="#E0A21A" spark={s.map((b) => b.avg_hours ?? 0)}
          delta={<Delta pct={trends.deltas.avg_hours_pct} better="down" title={`Before: ${prev.avg_hours ?? '\u2014'} h`} />}
          hint={trends.avg_hours != null ? `${(trends.avg_hours / 24).toFixed(1)} days on average` : 'nothing resolved yet'} />
        <Kpi label="Open now" value={trends.backlog_now} tone="info" color="#18A0D8" spark={s.map((b) => b.open_end)} hint="still waiting for an answer" />
      </div>
    </>
  );
}

export function AdminOverview({ data, name, pending, onOpen, onAll, onGo }) {
  if (!data) return <Loading />;
  const { stats, unassigned, rejected, trends } = data;
  const entries = SHOW_CATEGORIES ? Object.entries(stats?.by_category ?? {}).filter(([k]) => k !== 'Uncategorized') : [];
  const max = Math.max(...entries.map(([, n]) => n), 1);
  const waiting = unassigned.items.slice(0, ADMIN_ROWS);
  const rejectedShown = (rejected?.items ?? []).slice(0, REJECTED_ROWS);
  const todo = (unassigned.total ?? 0) + 0;

  return (
    <>
      <section className="panel welcome">
        <div>
          <h2>{hello()}, {(name || '').split(' ')[0] || 'there'}.</h2>
          <p>Here is what needs you today.</p>
        </div>
      </section>

      <div className="attn-grid">
        <AttnCard n={todo} tone="warn" label="Complaints to assign" caption="Waiting for a coordinator" onClick={() => onGo('all')} />
        <AttnCard n={rejected?.total ?? 0} tone="bad" label="Rejected, to reassign" caption="A coordinator sent them back" onClick={() => onGo('all')} />
        <AttnCard n={pending ?? 0} tone="warn" label="Invoices to handle" caption="To validate, or paid and to close" onClick={() => onGo('invoices')} />
        <AttnCard n={count(stats, 'RESOLVED')} tone="warn" label="Resolved, to close" caption="Close once the student answered" onClick={() => onGo('all')} />
      </div>

      <TrendCards trends={trends} />

      <div className={`two${entries.length ? '' : ' one'}`}>
        <div className="stack">
          {rejected?.total > 0 && (
            <section>
              <SecHead title="Rejected by coordinators" note={`${rejected.total} to reassign`} />
              <div className="panel pad">
                <QList list={rejectedShown} empty="" onOpen={onOpen} />
                {rejected.total > rejectedShown.length && (
                  <p className="more-note">
                    {rejectedShown.length} of {rejected.total} shown.{' '}
                    <button className="btn ghost" style={{ height: 'auto', padding: '0 4px', color: 'var(--brand)' }} onClick={onAll}>See all complaints</button>
                  </p>
                )}
              </div>
            </section>
          )}
          <section>
            <SecHead title="Needs a decision" note={`${unassigned.total} waiting for assignment`} />
            <div className="panel pad">
              <QList list={waiting} empty="Every complaint has been assigned." onOpen={onOpen} />
              {unassigned.total > waiting.length && (
                <p className="more-note">
                  {waiting.length} of {unassigned.total} shown.{' '}
                  <button className="btn ghost" style={{ height: 'auto', padding: '0 4px', color: 'var(--brand)' }} onClick={onAll}>See all complaints</button>
                </p>
              )}
            </div>
          </section>
        </div>
        {entries.length > 0 && <div className="panel pad">
          <h3 style={{ marginBottom: 16 }}>Complaints by category</h3>
          <div className="bars">
            {entries.map(([k, n]) => (
              <div className="bar" key={k}>
                <div className="t"><b>{k}</b><span>{n} of {stats.total}</span></div>
                <div className="b"><i style={{ width: `${Math.round((n / max) * 100)}%` }} /></div>
              </div>
            ))}
          </div>
          <p style={{ color: 'var(--ink-3)', marginTop: 16, fontSize: 13 }}>
            {count(stats, 'CLOSED')} closed and {count(stats, 'ASSIGNED', 'IN_PROGRESS')} in progress, out of {stats.total} complaints.
          </p>
        </div>}
      </div>
    </>
  );
}

export function CoordinatorOverview({ data, onOpen, onAll }) {
  if (!data) return <Loading />;
  const { stats, items } = data;
  const queue = items.filter((c) => c.stage < 3);
  const queueShown = queue.slice(0, QUEUE_ROWS);
  return (
    <>
      <Strip items={[
        [stats.total, 'Assigned to you'], [count(stats, 'ASSIGNED'), 'Not started'],
        [count(stats, 'IN_PROGRESS'), 'In progress'], [count(stats, 'RESOLVED', 'CLOSED'), 'Resolved'],
      ]} />
      <TrendCards trends={data.trends} />
      <SecHead title="Your queue" note="Open the complaint to post an update" />
      <div className="panel pad">
        <QList list={queueShown} empty="Nothing is waiting on you." onOpen={onOpen} />
        {(queue.length > queueShown.length || stats.total > items.length) && (
          <p className="more-note">
            {queue.length > queueShown.length ? `${queueShown.length} of ${queue.length} open complaints shown.` : `Showing your ${items.length} most recent of ${stats.total} complaints.`}{' '}
            <button className="btn ghost" style={{ height: 'auto', padding: '0 4px', color: 'var(--brand)' }} onClick={onAll}>See all complaints</button>
          </p>
        )}
      </div>
    </>
  );
}
