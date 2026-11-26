import { useEffect, useState } from 'react';
import { Tone } from '../components/Investigation.jsx';
import Pager from '../components/Pager.jsx';
import { DESIGNATION_STATUS } from '../data.js';
import * as api from '../api.js';

const PAGE_SIZE = 20;

// Écran de l'étudiant : les enquêtes où il est désigné.
export default function Responsibility({ refreshKey, onOpen, onError }) {
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);

  useEffect(() => {
    let alive = true;
    api.listMyLiabilities({ skip: page * PAGE_SIZE, limit: PAGE_SIZE }).then(({ items, total: t }) => {
      if (!alive) return;
      if (items.length === 0 && page > 0) { setPage(page - 1); return; }
      setRows(items);
      setTotal(t);
    }).catch((e) => { if (alive) { onError(e); setRows([]); } });
    return () => { alive = false; };
  }, [refreshKey, page]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!rows) return <div className="panel empty"><b>Loading…</b></div>;
  if (!rows.length) {
    return (
      <div className="panel empty">
        <b>Nobody has named you in an investigation.</b>
        When a coordinator checks the facts of a complaint and finds you may be concerned, the file appears here. You will be told by notification and email.
      </div>
    );
  }
  return (
    <>
      <p className="hint" style={{ marginTop: 0 }}>You are named in {total === 1 ? 'one investigation' : `${total} investigations`}. Being named is not a decision: read the evidence and answer.</p>
      <div className="panel pad">
        <div className="qlist">
          {rows.map((r) => (
            <button key={r.id} className="qitem" onClick={() => onOpen(r.id)}>
              <div className="t"><b>{r.complaint_title}</b>
                <span>{r.complaint_reference} · named {api.fmtDate(r.created_at)}{r.amount != null ? ` · invoice ${r.amount}` : ''}</span></div>
              {r.needs_action && <span className="pill t-warn">Action needed</span>}
              <Tone map={DESIGNATION_STATUS} value={r.status} />
            </button>
          ))}
        </div>
      </div>
      <Pager page={page} pageSize={PAGE_SIZE} total={total} onPage={setPage} />
    </>
  );
}
