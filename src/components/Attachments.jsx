import { useEffect, useRef, useState } from 'react';
import FilePicker from './FilePicker.jsx';
import Icon from './Icon.jsx';
import { fetchAttachmentUrl, fetchCommentPictureUrl } from '../api.js';
import { MAX_FILES, formatSize, isVideo } from '../utils.js';

// Visionneuse plein écran. Échap ferme la visionneuse seulement, pas le tiroir.
export function Lightbox({ url, att, onClose }) {
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => document.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return (
    <div className="lightbox" role="dialog" aria-modal="true" aria-label={att.name} onClick={onClose}>
      <button className="icon-btn lb-close" aria-label="Close preview" onClick={onClose}><Icon name="x" /></button>
      <div className="lb-body" onClick={(e) => e.stopPropagation()}>
        {isVideo(att.type) ? <video src={url} controls autoPlay aria-label={att.name} /> : <img src={url} alt={att.name} />}
        <p>{att.name} · {formatSize(att.size)}</p>
      </div>
    </div>
  );
}

export function Thumb({ load, att, canDelete, gated, onView, onDelete }) {
  const [url, setUrl] = useState(null);
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const urlRef = useRef(null);

  // L'endpoint exige le jeton : on récupère l'image avec l'en-tête Authorization
  useEffect(() => {
    let alive = true;
    load()
      .then((u) => {
        if (!alive) return URL.revokeObjectURL(u);
        urlRef.current = u;
        setUrl(u);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [att.id]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="att">
      <button type="button" className="att-th" onClick={() => url && onView(url, att)} aria-label={`Open ${att.name}`} disabled={failed || !url}>
        {failed ? <span className="att-msg">Could not load</span> : url ? <img src={url} alt={gated ? 'Hidden image' : att.name} /> : <span className="att-msg">Loading…</span>}
        {gated && url && <span className="att-veil"><Icon name="shield" /><b>May contain improper content</b><small>Click to read the warning</small></span>}
      </button>
      <span className="att-name" title={att.name}>{att.name}</span>
      <span className="att-size">{formatSize(att.size)}</span>
      {canDelete && (
        <button type="button" className={`att-rm${confirm ? ' sure' : ''}`}
          aria-label={confirm ? `Confirm removing ${att.name}` : `Remove ${att.name}`}
          onClick={() => (confirm ? onDelete(att.id) : setConfirm(true))}
          onBlur={() => setConfirm(false)}>
          {confirm ? 'Remove?' : <Icon name="x" />}
        </button>
      )}
    </div>
  );
}

// Images jointes à un commentaire de résolution (sprint 2, story 11)
export function CommentPictures({ role, complaintId, commentId, pictures }) {
  const [view, setView] = useState(null);
  if (!pictures?.length) return null;
  return (
    <>
      <div className="att-grid" style={{ marginTop: 8 }}>
        {pictures.map((a) => (
          <Thumb key={a.id} load={() => fetchCommentPictureUrl(role, complaintId, commentId, a.id)} att={a}
            onView={(url, att) => setView({ url, att })} />
        ))}
      </div>
      {view && <Lightbox url={view.url} att={view.att} onClose={() => setView(null)} />}
    </>
  );
}

export default function Attachments({ complaint: c, role, userId, onUpload, onDelete }) {
  const [files, setFiles] = useState([]);
  const [pickerKey, setPickerKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState(null);
  const [ask, setAsk] = useState(null);       // flagged attachment waiting for the viewer's decision
  const [opening, setOpening] = useState(false);
  const [openErr, setOpenErr] = useState('');

  const isOwner = role === 'student';
  const isGated = (a) => a.improper && a.uploaderId !== userId; // the sender always sees their own photo
  const reveal = async () => {
    setOpening(true);
    setOpenErr('');
    try {
      const url = await fetchAttachmentUrl(role, c.id, ask.id, { reveal: true });
      setView({ url, att: ask });
      setAsk(null);
    } catch {
      setOpenErr('Could not open the image. Try again.');
    }
    setOpening(false);
  };
  const closed = c.stage === 4;
  const capacity = MAX_FILES - c.attachments.length;
  const canAdd = isOwner && !closed && capacity > 0;
  if (!c.attachments.length && !(isOwner && !closed)) return null;

  const upload = async () => {
    setBusy(true);
    const err = await onUpload(files);
    setBusy(false);
    if (!err) {
      setFiles([]);
      setPickerKey((k) => k + 1); // vide le sélecteur
    }
  };

  return (
    <div className="dsec">
      <h3>Photo</h3>
      {c.attachments.length === 0 && <p style={{ color: 'var(--ink-3)', marginBottom: 12 }}>No photo attached.</p>}
      {isOwner && c.attachments.some((a) => a.improper) && (
        <div className="banner warn"><Icon name="info" /><span><b>This photo was flagged as possibly improper.</b> Staff will see it hidden and must confirm before opening it. If it was a mistake, they can clear the flag.</span></div>
      )}
      {c.attachments.length > 0 && (
        <div className="att-grid">
          {c.attachments.map((a) => (
            <Thumb key={a.id} load={() => fetchAttachmentUrl(role, c.id, a.id)} att={a} gated={isGated(a)}
              canDelete={isOwner && !closed && a.uploaderId === userId}
              onView={(url, att) => (isGated(att) ? setAsk(att) : setView({ url, att }))} onDelete={onDelete} />
          ))}
        </div>
      )}
      {canAdd && (
        <div style={{ marginTop: 14 }}>
          <FilePicker key={pickerKey} capacity={capacity} onChange={setFiles} disabled={busy} />
          {files.length > 0 && (
            <button className="btn primary block" style={{ marginTop: 10 }} disabled={busy} onClick={upload}>
              {busy ? 'Uploading…' : 'Upload photo'}
            </button>
          )}
        </div>
      )}
      {isOwner && !closed && capacity === 0 && (
        <p style={{ color: 'var(--ink-3)', fontSize: 13, marginTop: 10 }}>
          A complaint can have one photo. Remove it to add another.
        </p>
      )}
      {ask && (
        <div className="lightbox" role="alertdialog" aria-modal="true" aria-labelledby="imp-t" onClick={() => setAsk(null)}>
          <div className="imp-card" onClick={(e) => e.stopPropagation()}>
            <span className="imp-ic"><Icon name="shield" /></span>
            <h3 id="imp-t">This attachment may contain improper content</h3>
            <p>An automatic check flagged this photo{ask.categories.length ? ` (${ask.categories.map((k) => k.replace('_', ' ')).join(', ')})` : ''}. It is hidden so that you do not see it by surprise.</p>
            {ask.aiNote && <p className="imp-note"><b>What it possibly shows:</b> {ask.aiNote}</p>}
            <p className="imp-note">The check can be wrong. Opening the photo is recorded.</p>
            {openErr && <p className="imp-err" role="alert">{openErr}</p>}
            <div className="imp-actions">
              <button className="btn primary" autoFocus onClick={() => setAsk(null)}>Keep it hidden</button>
              <button className="btn" disabled={opening} onClick={reveal}>{opening ? 'Opening…' : 'I understand, open it'}</button>
            </div>
          </div>
        </div>
      )}
      {view && <Lightbox url={view.url} att={view.att} onClose={() => setView(null)} />}
    </div>
  );
}
