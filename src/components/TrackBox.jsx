import { useEffect, useRef, useState } from 'react';
import { fmtWhen, trackComplaint } from '../api.js';
import { STAGES, STATUSES } from '../data.js';
import { Pill, Tracker } from './Status.jsx';

// Home page: anyone who knows the reference of a complaint sees how far it went, without signing in.
// Only the progress is shown (never the title, the description or any name).
export default function TrackBox() {
  const initial = (new URLSearchParams(window.location.search).get('track') || '').toUpperCase();
  const [ref, setRef] = useState(initial);
  const [res, setRes] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const box = useRef(null);

  const search = async (value) => {
    const r = (value ?? ref).trim();
    if (!r) return setErr('Type the reference of your complaint, for example CMP-2026-0089.');
    setBusy(true);
    setErr('');
    setRes(null);
    try {
      setRes(await trackComplaint(r));
    } catch (e) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (initial) {
      search(initial);
      box.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section id="track" className="l-section" ref={box}>
      <h2>Follow your complaint</h2>
      <p className="l-sub">No account needed. Type the reference you received and see how far it went.</p>
      <div className="panel pad track-box">
        <form className="track-form" onSubmit={(e) => { e.preventDefault(); search(); }} noValidate>
          <label className="field">
            <span className="l">Complaint reference</span>
            <input className="input" placeholder="CMP-2026-0089" value={ref} autoComplete="off" spellCheck={false}
              onChange={(e) => { setRef(e.target.value.toUpperCase()); setErr(''); }} />
          </label>
          <button className="btn primary lg" type="submit" disabled={busy}>{busy ? 'Searching…' : 'Track'}</button>
        </form>
        {err && <p className="error" role="alert">{err}</p>}
        {res && (
          <div className="track-res" aria-live="polite">
            <div className="track-top">
              <div><span className="ref">{res.reference}</span><span className="ttl">{res.category || 'Complaint'}</span></div>
              <Pill stage={res.stage} />
            </div>
            <Tracker stage={res.stage} />
            <ul className="track-steps">
              {res.steps.map((s, i) => (
                <li key={`${s.status}-${i}`}><b>{STAGES[STATUSES.indexOf(s.status)]}</b><span>{fmtWhen(s.at)}</span></li>
              ))}
            </ul>
            <p className="hint">Submitted {fmtWhen(res.submitted_at)} · last update {fmtWhen(res.updated_at)}. Only the progress is shown here. Sign in to read the messages or to answer.</p>
          </div>
        )}
      </div>
    </section>
  );
}
