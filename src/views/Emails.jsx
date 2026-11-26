import { useCallback, useEffect, useState } from 'react';
import Pager from '../components/Pager.jsx';
import * as api from '../api.js';

const PAGE_SIZE = 20;

const STATUS = {
  SENT: ['Sent', 'ok'], QUEUED: ['Waiting to be sent', 'info'], FAILED: ['Failed', 'bad'], SKIPPED: ['Not sent (old)', 'none'],
};

// Administrator: the emails the app writes, whether each one went out, and a test button for the mail settings.
export default function Emails({ onError }) {
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [smtp, setSmtp] = useState(null);
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState(null);

  const load = useCallback(async () => {
    try {
      const [list, st] = await Promise.all([api.listOutbox({ skip: page * PAGE_SIZE, limit: PAGE_SIZE }), api.getSmtpStatus()]);
      if (list.items.length === 0 && page > 0) { setPage(page - 1); return; }
      setRows(list.items);
      setTotal(list.total);
      setSmtp(st);
    } catch (e) {
      onError(e);
      setRows([]);
    }
  }, [onError, page]);

  useEffect(() => { load(); }, [load]);

  const test = async (e) => {
    e.preventDefault();
    setBusy('test');
    setNote(null);
    try {
      const m = await api.sendTestEmail(to.trim());
      setNote(m.status === 'SENT' ? { ok: true, text: `Test email sent to ${m.to_email}. Check the inbox (and the spam folder).` }
        : { ok: false, text: `The test email failed: ${m.last_error}` });
      load();
    } catch (err) {
      setNote({ ok: false, text: err.message });
    } finally {
      setBusy('');
    }
  };

  const retry = async (id) => {
    setBusy(`retry${id}`);
    try {
      await api.retryEmail(id);
      await load();
    } catch (err) {
      onError(err);
    } finally {
      setBusy('');
    }
  };

  if (!rows || !smtp) return <div className="panel empty"><b>Loading…</b></div>;
  return (
    <>
      <section className="panel pad mail-status">
        <div>
          <h3 style={{ margin: 0 }}>{smtp.ready ? 'Real sending is on' : 'Real sending is off'}</h3>
          <p className="muted" style={{ margin: '4px 0 0' }}>
            {smtp.ready
              ? <>Emails leave through <b>{smtp.host}</b> as <b>{smtp.user}</b>.{smtp.redirect_to && <> Demo mode: every email goes to <b>{smtp.redirect_to}</b>.</>}</>
              : 'Emails are only stored below. Add the SMTP settings to the .env file of the API and restart it to send them for real.'}
          </p>
        </div>
        <form className="mail-test" onSubmit={test}>
          <label className="field"><span className="l">Send a test email to</span>
            <input className="input" type="email" required placeholder="you@gmail.com" value={to} onChange={(e) => setTo(e.target.value)} disabled={!smtp.ready} /></label>
          <button className="btn primary" disabled={!smtp.ready || busy === 'test' || !to}>{busy === 'test' ? 'Sending…' : 'Send test'}</button>
        </form>
        {note && <p className={note.ok ? 'note-ok-inline' : 'error'} role="status" style={{ flexBasis: '100%', margin: 0 }}>{note.text}</p>}
      </section>

      {!rows.length ? (
        <div className="panel empty"><b>No email yet.</b>Emails appear here when a complaint changes status or a student is named in an investigation.</div>
      ) : (
        <div className="panel pad">
          <ul className="mails">
            {rows.map((m) => {
              const [label, tone] = STATUS[m.status] || [m.status, 'none'];
              return (
                <li key={m.id}>
                  <details>
                    <summary>
                      <b>{m.subject}</b>
                      <span>To {m.to_email} · {api.fmtWhen(m.created_at)} <em className={`mail-pill ${tone}`}>{label}</em></span>
                    </summary>
                    <pre>{m.body}</pre>
                    {m.status === 'FAILED' && (
                      <p className="error" style={{ margin: '8px 0' }}>
                        {m.last_error} ({m.attempts} attempt{m.attempts > 1 ? 's' : ''}){' '}
                        <button className="btn" disabled={busy === `retry${m.id}`} onClick={() => retry(m.id)}>{busy === `retry${m.id}` ? 'Retrying…' : 'Retry'}</button>
                      </p>
                    )}
                    {m.sent_at && <p className="muted" style={{ margin: '8px 0 0' }}>Sent {api.fmtWhen(m.sent_at)}</p>}
                  </details>
                </li>
              );
            })}
          </ul>
          <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
        </div>
      )}
    </>
  );
}
