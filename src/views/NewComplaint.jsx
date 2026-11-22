import { useEffect, useRef, useState } from 'react';
import { listCategories, listSuggestions } from '../api.js';
import FilePicker from '../components/FilePicker.jsx';
import Icon from '../components/Icon.jsx';
import { MAX_FILES } from '../utils.js';

export function ComplaintSuccess({ complaint: c, onView, onAgain }) {
  return (
    <section className="panel success">
      <div className="ok"><Icon name="check" /></div>
      <h2>Complaint lodged</h2>
      {c.assignee
        ? <p>It was sent to <b>{c.assignee}</b>, who handles {c.cat}. We will update the status as it moves.</p>
        : <p>An administrator will review it shortly and send it to the right person. We will update the status as it moves.</p>}
      {c.uploadWarning && <p className="error" role="alert" style={{ margin: '16px 0 0' }}>{c.uploadWarning}</p>}
      {!c.uploadWarning && c.attachments.length > 0 && (
        <p style={{ marginTop: 8 }}>Your photo is attached.</p>
      )}
      <div className="refbox">{c.ref}</div>
      <div className="acts">
        <button className="btn primary" onClick={() => onView(c)}>View complaint</button>
        <button className="btn" onClick={onAgain}>Lodge another</button>
      </div>
    </section>
  );
}

const FIRST_CHIPS = 6;

// Common issues of the chosen category: clickable chips that fill the description without overwriting what was typed.
function Suggestions({ category, desc, onPick }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [all, setAll] = useState(false);

  useEffect(() => {
    setAll(false);
    setItems([]);
    if (!category) return undefined;
    let live = true;
    setLoading(true);
    listSuggestions(category)
      .then((r) => live && setItems(Array.isArray(r) ? r : []))
      .catch(() => live && setItems([]))
      .finally(() => live && setLoading(false));
    return () => { live = false; };
  }, [category]);

  if (!category) return <p className="chip-note">Select a department to see common issues.</p>;
  if (loading) return <p className="chip-note">Loading suggestions…</p>;
  if (items.length === 0) return <p className="chip-note">No suggestions yet for this department. Describe your issue below.</p>;

  const shown = all ? items : items.slice(0, FIRST_CHIPS);
  return (
    <div className="chips" role="group" aria-label="Common issues">
      {shown.map((t) => {
        const used = desc.includes(t);
        return (
          <button key={t} type="button" className={`chip${used ? ' on' : ''}`} aria-pressed={used} onClick={() => !used && onPick(t)}>
            {used && <Icon name="check" />}<span>{t}</span>
          </button>
        );
      })}
      {!all && items.length > FIRST_CHIPS && (
        <button type="button" className="chip-more" onClick={() => setAll(true)}>Show more</button>
      )}
    </div>
  );
}

export default function NewComplaint({ onSubmit }) {
  const [categories, setCategories] = useState(null);
  const [catErr, setCatErr] = useState('');
  const [category, setCategory] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [files, setFiles] = useState([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const descRef = useRef(null);

  useEffect(() => {
    listCategories().then(setCategories).catch((e) => setCatErr(e.message));
  }, []);

  const pick = (text) => {
    const next = desc.trim() ? `${desc.replace(/\s+$/, '')}\n${text}` : text;
    setDesc(next);
    setTimeout(() => {
      const ta = descRef.current;
      if (!ta) return;
      ta.focus();
      ta.setSelectionRange(next.length, next.length);
    }, 0);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!category) return setErr('Choose the category that fits your complaint.');
    if (title.trim().length < 5) return setErr('The title needs at least 5 characters.');
    if (desc.trim().length < 10) return setErr('Describe what happened in at least 10 characters.');
    setBusy(true);
    setErr('');
    const error = await onSubmit({ title: title.trim(), description: desc.trim(), category_id: +category, files });
    if (error) {
      setErr(error);
      setBusy(false);
    }
  };

  return (
    <div className="formgrid">
      <form className="panel pad" noValidate onSubmit={submit}>
        <label className="field"><span className="l">Category</span>
          <select className="input" value={category} onChange={(e) => setCategory(e.target.value)} disabled={!categories}>
            <option value="">{categories ? 'Choose a category' : catErr ? 'Categories unavailable' : 'Loading…'}</option>
            {(categories || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          {category && <small>{categories.find((c) => c.id === +category)?.description}</small>}
          {catErr && <small className="field-err">{catErr}</small>}
        </label>
        <label className="field"><span className="l">Title</span>
          <input className="input" placeholder="e.g. Broken projector in Room B204" maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <div className="field"><span className="l" id="desc-label">What happened?</span>
          <Suggestions category={category} desc={desc} onPick={pick} />
          <textarea ref={descRef} className="input" aria-labelledby="desc-label" placeholder="Describe the problem, when it started and how it affects you." value={desc} onChange={(e) => setDesc(e.target.value)} /></div>
        <div className="field"><span className="l">Photo <span style={{ fontWeight: 400, color: 'var(--ink-3)' }}>(optional)</span></span>
          <FilePicker capacity={MAX_FILES} onChange={setFiles} disabled={busy} />
        </div>
        {err && <p className="error" role="alert">{err}</p>}
        <button className="btn primary lg" type="submit" disabled={busy}>{busy ? (files.length ? 'Sending and uploading…' : 'Sending…') : 'Lodge complaint'}</button>
      </form>

      <aside className="panel pad">
        <h3>What happens next</h3>
        <ol className="steps">
          <li><span><b>It goes to the right coordinator</b>The category you choose decides who receives it. Other goes to an administrator.</span></li>
          <li><span><b>The coordinator works on it</b>You see the status move from Assigned to In progress.</span></li>
          <li><span><b>It is resolved, with pictures if needed</b>You will see what was done.</span></li>
          <li><span><b>You give your opinion</b>Tell us if you are satisfied. Then an administrator closes the complaint.</span></li>
        </ol>
      </aside>
    </div>
  );
}
