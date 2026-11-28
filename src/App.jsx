import { useCallback, useEffect, useRef, useState } from 'react';
import AuthPage from './components/AuthPage.jsx';
import AppShell from './components/AppShell.jsx';
import Drawer from './components/Drawer.jsx';
import Landing from './components/Landing.jsx';
import LegalPage from './components/Legal.jsx';
import Toast from './components/Toast.jsx';
import LiabilityDrawer from './components/LiabilityDrawer.jsx';
import Notifications from './components/Notifications.jsx';
import Emails from './views/Emails.jsx';
import Finance from './views/Finance.jsx';
import Invoices from './views/Invoices.jsx';
import Responsibility from './views/Responsibility.jsx';
import ComplaintList from './views/ComplaintList.jsx';
import UsersView from './views/UsersView.jsx';
import Reports from './views/Reports.jsx';
import Categories from './views/Categories.jsx';
import NewComplaint, { ComplaintSuccess } from './views/NewComplaint.jsx';
import { StudentOverview, AdminOverview, CoordinatorOverview } from './views/Overviews.jsx';
import { STATUSES } from './data.js';
import * as api from './api.js';

const systemDark = () => window.matchMedia('(prefers-color-scheme: dark)').matches;
const PULSE_MS = 3000; // how often the screen asks the server if anything changed
const OVERVIEW_ITEMS = 50; // plaintes récentes affichées dans les aperçus (les compteurs, eux, sont exacts)

export default function App() {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(!!api.getToken());
  const [overview, setOverview] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0); // incrémenté après chaque modification : les listes se rechargent
  const [coordinators, setCoordinators] = useState([]);
  const [view, setView] = useState('overview');
  const [lastNew, setLastNew] = useState(null);
  const [selected, setSelected] = useState(null);
  const [open, setOpen] = useState(false);
  const [detailLoading, setDetailLoading] = useState(false);
  const [theme, setTheme] = useState(null);
  const [toast, setToast] = useState(null);
  const [screen, setScreen] = useState('landing');
  const legalFromHash = () => { const m = window.location.hash.match(/^#\/(privacy|terms)$/); return m ? m[1] : null; };
  const [legal, setLegal] = useState(legalFromHash);
  useEffect(() => {
    const onHash = () => { setLegal(legalFromHash()); if (legalFromHash()) window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  // "Back" always returns to the page the visitor was on (home or the app), whatever legal pages were read in between
  const closeLegal = () => {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    setLegal(null);
  };
  const toastTimer = useRef(null);
  const [liabilityId, setLiabilityId] = useState(null); // dossier d'enquête ouvert (étudiant désigné)
  const [pending, setPending] = useState(0); // enquêtes qui attendent une action de l'étudiant (ou de l'administrateur : factures)
  const deepLink = useRef((() => { // link received by email: ?liability=<id> (investigation file) or ?complaint=<id>, with a signed token t
    const q = new URLSearchParams(window.location.search);
    const kind = q.get('liability') ? 'liability' : q.get('complaint') ? 'complaint' : null;
    return kind ? { kind, id: Number(q.get(kind)), t: q.get('t') } : null;
  })());

  const role = user?.role;
  const dark = theme ? theme === 'dark' : systemDark();

  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
  }, [theme]);

  const notify = useCallback((message, error = false) => {
    setToast({ message, error });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3200);
  }, []);

  const close = useCallback(() => setOpen(false), []);

  const logout = useCallback(() => {
    api.setToken(null);
    setUser(null);
    setOverview(null);
    setOpen(false);
    setSelected(null);
    setLastNew(null);
    setLiabilityId(null);
    setPending(0);
    setView('overview');
    setScreen('landing');
    window.scrollTo(0, 0);
  }, []);

  // Toute erreur API : 401 => retour à la connexion, sinon message
  const fail = useCallback((e) => {
    if (e.status === 401) {
      logout();
      notify('Your session has expired. Sign in again.', true);
    } else {
      notify(e.message, true);
    }
    return e.message;
  }, [logout, notify]);

  // Données de l'aperçu : compteurs exacts + quelques plaintes récentes (jamais toute la base)
  const loadOverview = useCallback(async (u) => {
    try {
      if (u.role === 'admin') {
        const [stats, unassigned, rejected, trends] = await Promise.all([
          api.getStats(),
          api.listComplaints('admin', { unassigned: true, limit: 15 }), // 6 are shown: the extra ones make up for the rejected ones taken out below
          api.listComplaints('admin', { rejected: true, limit: 4 }),
          api.getReportTrends('admin', { granularity: 'week' }).catch(() => null),
        ]);
        // « Unassigned » = en attente d'affectation : les plaintes rejetées ont leur propre bloc
        const waiting = { total: unassigned.total - rejected.total, items: unassigned.items.filter((c) => !c.rejected) };
        setOverview({ stats, unassigned: waiting, rejected, trends });
      } else {
        const [stats, { items }, trends] = await Promise.all([
          api.getMyStats(u.role),
          api.listComplaints(u.role, { limit: OVERVIEW_ITEMS }),
          u.role === 'coordinator' ? api.getReportTrends('coordinator', { granularity: 'week' }).catch(() => null) : Promise.resolve(null),
        ]);
        setOverview({ stats, items, trends });
      }
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  const loadPending = useCallback(async (u) => {
    if (u.role === 'coordinator') return;
    try {
      setPending((await api.getPulse(u.role)).pending); // one light call instead of downloading whole lists to count them
    } catch {
      /* le compteur n'est qu'une aide */
    }
  }, []);

  const loadStatic = useCallback(async (u) => {
    try {
      if (u.role === 'admin') setCoordinators(await api.listCoordinators());
    } catch (e) {
      fail(e);
    }
  }, [fail]);

  // Reprise de session au chargement
  useEffect(() => {
    if (!api.getToken()) return;
    api.me()
      .then((u) => { setUser(u); loadOverview(u); loadStatic(u); loadPending(u); })
      .catch(() => api.setToken(null))
      .finally(() => setBooting(false));
  }, [loadOverview, loadStatic, loadPending]);

  // Link received by email: once signed in, open the file. A signed token (when present) must be valid, not expired and sent
  // to this very account; the server still checks the rights on every request, and nothing is paid by opening a link.
  useEffect(() => {
    const link = deepLink.current;
    if (!user || !link) return;
    deepLink.current = null;
    window.history.replaceState(null, '', window.location.pathname);
    (async () => {
      if (link.t) {
        try {
          const info = await api.checkLink(link.t);
          if (info.user_id !== user.id) return notify('This link was sent to another account. Sign in with the address that received the email.', true);
          if (info.kind !== link.kind || info.id !== link.id) return notify('This link is not valid.', true);
        } catch (e) {
          return notify(e.status === 410 ? 'This link has expired. Open the notification from your account instead.' : 'This link is not valid.', true);
        }
      }
      if (!link.id) return undefined;
      if (link.kind === 'liability') {
        if (user.role === 'student') { setView('responsibility'); setLiabilityId(link.id); }
        return undefined;
      }
      return openComplaintById(link.id);
    })();
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  const login = async (email, password) => {
    try {
      const u = await api.login(email, password);
      setUser(u);
      setView('overview');
      setLastNew(null);
      setOverview(null);
      window.scrollTo(0, 0);
      loadOverview(u);
      loadStatic(u);
      loadPending(u);
      return null;
    } catch (e) {
      return e.status === 401 ? 'Incorrect email or password.' : e.message;
    }
  };

  const refreshAll = () => {
    setRefreshKey((k) => k + 1);
    loadOverview(user);
    loadPending(user);
  };

  // Live updates without reloading the page: every few seconds ask the server if anything changed for this user.
  // A changed fingerprint reloads the lists, counters, bell and the open file; a new notification shows a toast.
  const live = useRef(null);
  live.current = {
    notify,
    fail,
    refresh: () => {
      refreshAll();
      if (open && selected) {
        api.getComplaint(role, selected.id).then((full) => setSelected((cur) => (cur && cur.id === full.id ? full : cur))).catch(() => {});
      }
    },
  };
  useEffect(() => {
    if (!user) return undefined;
    let stopped = false;
    let busy = false;
    let version = null;
    let newest = null;
    const tick = async () => {
      if (stopped || busy || document.hidden) return;
      busy = true;
      try {
        const p = await api.getPulse(user.role);
        if (typeof p.pending === 'number') setPending(p.pending);
        if (version === null) {
          version = p.version;
          newest = p.latest?.id ?? 0;
        } else {
          if (p.latest && p.latest.id > newest) { newest = p.latest.id; live.current.notify(p.latest.message); }
          if (p.version !== version) { version = p.version; live.current.refresh(); }
        }
      } catch (e) {
        if (e.status === 401) live.current.fail(e);
      } finally {
        busy = false;
      }
    };
    const timer = setInterval(tick, PULSE_MS);
    const wake = () => { if (!document.hidden) tick(); };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    tick();
    return () => { stopped = true; clearInterval(timer); document.removeEventListener('visibilitychange', wake); window.removeEventListener('focus', wake); };
  }, [user]); // eslint-disable-line react-hooks/exhaustive-deps

  // Ouvre le tiroir tout de suite avec la ligne déjà connue, puis charge le détail (messages, historique)
  const openComplaint = async (c) => {
    if (role === 'student' && view === 'new' && lastNew) {
      setLastNew(null);
      setView('mine');
    }
    setSelected(c);
    setOpen(true);
    setDetailLoading(true);
    // Liste des coordinateurs à jour (un compte a pu être créé ou désactivé depuis l'écran Users)
    if (role === 'admin') api.listCoordinators().then(setCoordinators).catch(() => {});
    try {
      const full = await api.getComplaint(role, c.id);
      setSelected((cur) => (cur && cur.id === c.id ? full : cur));
    } catch (e) {
      fail(e);
    } finally {
      setDetailLoading(false);
    }
  };

  // Depuis une notification : la plainte complète est chargée avant d'ouvrir le tiroir
  const openComplaintById = async (id) => {
    try {
      openComplaint(await api.getComplaint(role, id));
    } catch (e) {
      fail(e);
    }
  };

  const openLiability = (id) => {
    setOpen(false);
    setView('responsibility');
    setLiabilityId(id);
  };

  const nav = (v) => {
    setView(v);
    setLiabilityId(null);
    setLastNew(null);
    close();
    window.scrollTo(0, 0);
    refreshAll(); // d'autres utilisateurs ont pu modifier des plaintes
  };

  // La plainte est créée d'abord ; les fichiers sont envoyés ensuite. Si l'envoi échoue, la plainte reste créée
  // et l'étudiant est prévenu (il peut rajouter les fichiers depuis la plainte).
  const create = async ({ files = [], ...data }) => {
    let c;
    try {
      c = await api.createComplaint(data);
    } catch (e) {
      return fail(e);
    }
    let uploadWarning = null;
    if (files.length) {
      try {
        c = await api.uploadAttachments(c.id, files);
      } catch (e) {
        if (e.status === 401) return fail(e);
        uploadWarning = `Your complaint was lodged, but the photo could not be uploaded: ${e.message} You can add it from the complaint.`;
      }
    }
    setLastNew({ ...c, uploadWarning });
    refreshAll();
    window.scrollTo(0, 0);
    return null;
  };

  const withSelected = async (call, okMessage) => {
    const id = selected.id;
    try {
      const c = await call(id);
      setSelected((cur) => (cur && cur.id === id ? c : cur));
      notify(okMessage);
      return null;
    } catch (e) {
      api.getComplaint(role, id).then((c) => setSelected((cur) => (cur && cur.id === id ? c : cur))).catch(() => {});
      return fail(e);
    }
  };

  const uploadMore = (files) => withSelected((id) => api.uploadAttachments(id, files), 'Photo uploaded');
  const removeAttachment = (aid) => withSelected((id) => api.deleteAttachment(id, aid), 'Photo removed');

  // Applique une action du tiroir, dans l'ordre : affectation/priorité -> message -> statut
  const act = async (a) => {
    const id = selected.id;
    const keep = (c) => setSelected((cur) => (cur && cur.id === id ? c : cur));
    try {
      let c = null;
      if (a.kind === 'comment') {
        c = await api.addComment(role, id, a.note);
      } else if (a.kind === 'review') {
        c = await api.reviewComplaint(id, a.satisfied, a.comment);
      } else if (a.kind === 'reject') {
        c = await api.rejectComplaint(id, a.reason);
        setOpen(false); // la plainte n'est plus la sienne : on ferme le tiroir
        notify('Complaint sent back to the administrator');
        keep(c);
        return null;
      } else {
        if (a.assign) c = await api.assign(id, a.assign.coordinatorId, a.assign.priority);
        else if (a.priority) c = await api.setPriority(id, a.priority);
        if (a.stage === 3 && a.note) {
          c = await api.postResolution(role, id, a.note, a.files || []); // message + images, la plainte passe en RESOLVED
        } else {
          // Le backend refuse les messages sur une plainte clôturée : on poste donc la note avant le changement de statut
          if (a.note) c = await api.addComment(role, id, a.note);
          if (a.stage != null) c = await api.setStatus(role, id, STATUSES[a.stage]);
        }
      }
      if (c) keep(c);
      notify(a.kind === 'comment' ? 'Message sent' : a.kind === 'review' ? 'Thank you for your answer' : 'Update saved');
      return null;
    } catch (e) {
      // Une étape a pu réussir avant l'échec : on resynchronise la plainte
      api.getComplaint(role, id).then(keep).catch(() => {});
      return fail(e);
    } finally {
      refreshAll();
    }
  };

  if (booting) return null;

  const toggleTheme = () => setTheme(dark ? 'light' : 'dark');

  if (legal) {
    return (
      <>
        <LegalPage page={legal} dark={dark} onTheme={toggleTheme} onBack={closeLegal} />
        <Toast toast={toast} />
      </>
    );
  }

  if (!user) {
    return (
      <>
        {screen === 'landing'
          ? <Landing dark={dark} onTheme={toggleTheme} onSignIn={() => { setScreen('auth'); window.scrollTo(0, 0); }} />
          : <AuthPage onLogin={login} onBack={() => setScreen('landing')} />}
        <Toast toast={toast} />
      </>
    );
  }

  const listView = role === 'admin' ? 'all' : role === 'coordinator' ? 'queue' : 'mine';
  const props = { data: overview, onOpen: openComplaint, onAll: () => nav(listView) };
  let content;
  switch (`${role}.${view}`) {
    case 'student.overview':
      content = <StudentOverview {...props} name={user.name} onNew={() => nav('new')} />;
      break;
    case 'student.new':
      content = lastNew
        ? <ComplaintSuccess complaint={lastNew} onView={openComplaint} onAgain={() => setLastNew(null)} />
        : <NewComplaint onSubmit={create} />;
      break;
    case 'admin.overview':
      content = <AdminOverview {...props} name={user.name} pending={pending} onGo={nav} />;
      break;
    case 'coordinator.overview':
      content = <CoordinatorOverview {...props} />;
      break;
    case 'admin.reports':
    case 'coordinator.reports':
      content = <Reports key={`${role}.reports`} role={role} onError={fail} />;
      break;
    case 'student.responsibility':
      content = <Responsibility refreshKey={refreshKey} onOpen={setLiabilityId} onError={fail} />;
      break;
    case 'admin.invoices':
      content = <Invoices refreshKey={refreshKey} onOpen={openComplaintById} onError={fail} />;
      break;
    case 'admin.finance':
      content = <Finance key="finance" onError={fail} onNotify={notify} />;
      break;
    case 'admin.emails':
      content = <Emails key="emails" onError={fail} />;
      break;
    case 'admin.categories':
      content = <Categories key="categories" onNotify={notify} onError={fail} />;
      break;
    case 'admin.users':
      content = <UsersView key="users" me={user} onNotify={notify} onError={fail} />;
      break;
    default:
      content = <ComplaintList key={`${role}.${view}`} role={role} refreshKey={refreshKey} onOpen={openComplaint} onNotify={notify} onError={fail} />;
  }

  return (
    <>
      <AppShell role={role} user={user} view={view} dark={dark} onNav={nav} onLogout={logout} onTheme={toggleTheme}
        badges={{ responsibility: pending, invoices: pending }}
        bell={<Notifications role={role} refreshKey={refreshKey} onOpenComplaint={openComplaintById} onOpenLiability={openLiability} onError={fail} />}>
        {content}
      </AppShell>
      <Drawer
        complaint={selected}
        role={role} userId={user.id} coordinators={coordinators} loading={detailLoading}
        open={open} liveKey={refreshKey} onClose={close} onAction={act} onUpload={uploadMore} onDeleteAttachment={removeAttachment}
        onNotify={notify} onError={fail}
      />
      {role === 'student' && (
        <LiabilityDrawer id={liabilityId} liveKey={refreshKey} onClose={() => setLiabilityId(null)} onChanged={refreshAll} onNotify={notify} onError={fail} />
      )}
      <Toast toast={toast} />
    </>
  );
}
