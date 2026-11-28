import { STATUSES, STAGES, SHOW_CATEGORIES } from './data.js';

// Address of the API. By default: the machine that served the page, port 8000, so it works on localhost and also when another
// computer opens http://<ip-of-the-server>:5173. VITE_API_URL overrides it (production, or an API on another machine), except
// that a "localhost" value is ignored when the page itself is opened through a network address: it would point to the visitor.
const LOOPBACK = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/i;
const PAGE_IS_LOCAL = ['localhost', '127.0.0.1', '[::1]', ''].includes(window.location.hostname);
const CONFIGURED = import.meta.env.VITE_API_URL;
const BASE = (CONFIGURED && (PAGE_IS_LOCAL || !LOOPBACK.test(CONFIGURED)) ? CONFIGURED : `http://${window.location.hostname}:8000`).replace(/\/$/, '');
const TOKEN_KEY = 'heard_token';
const PREFIX = { STUDENT: '/api/student', COORDINATOR: '/api/coordinator', ADMIN: '/api/admin' };

export const roleKey = (r) => r.toLowerCase();

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

function errorMessage(data, status) {
  const d = data?.detail;
  if (typeof d === 'string') return d;
  if (Array.isArray(d)) return d.map((e) => e.msg?.replace(/^Value error, /, '')).filter(Boolean).join(' ');
  return `Request failed (${status})`;
}

async function request(path, { method = 'GET', json, form, formData, withHeaders = false } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form) {
    body = new URLSearchParams(form);
  } else if (formData) {
    body = formData; // multipart : le navigateur ajoute lui-même le Content-Type avec la boundary
  }
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running?', 0);
  }
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(errorMessage(data, res.status), res.status);
  return withHeaders ? { data, headers: res.headers } : data;
}

/* ---------- Auth ---------- */
// L'identifiant de connexion est l'email (le champ s'appelle `username` dans le standard OAuth2 de l'API)
export async function login(email, password) {
  const t = await request('/auth/login', { method: 'POST', form: { username: email, password } });
  setToken(t.access_token);
  return me();
}

export async function me() {
  const u = await request('/auth/me');
  return toUser(u);
}

/* ---------- Normalisation ---------- */
const userName = (u) => (u ? `${u.first_name} ${u.last_name}`.trim() || u.username : null);

export const toUser = (u) => ({
  id: u.id,
  username: u.username,
  name: userName(u),
  role: roleKey(u.role),
  department: u.department?.name ?? null,
});

const utc = (s) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + 'Z');
const fmtDate = (s) => utc(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const fmtWhen = (s) =>
  utc(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' +
  utc(s).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

export function toComplaint(c) {
  const stage = STATUSES.indexOf(c.status);
  const history = (c.history || []).map((h) => ({
    t: utc(h.changed_at).getTime(),
    st: STAGES[STATUSES.indexOf(h.new_status)],
    when: fmtWhen(h.changed_at),
    note: h.old_status ? `Changed by ${userName(h.changed_by)}.` : 'Complaint received.',
    pictures: [],
  }));
  const comments = (c.comments || []).map((m) => ({
    t: utc(m.created_at).getTime(),
    st: m.is_resolution ? 'Resolution' : `Message from ${userName(m.author)}`,
    when: fmtWhen(m.created_at),
    note: m.message,
    commentId: m.id,
    pictures: (m.attachments || []).map((a) => ({ id: a.id, name: a.filename, type: a.content_type, size: a.size })),
  }));
  const rejections = (c.rejections || []).map((r) => ({
    t: utc(r.created_at).getTime(),
    st: `Rejected by ${userName(r.coordinator)}`,
    when: fmtWhen(r.created_at),
    note: r.reason,
    pictures: [],
  }));
  return {
    id: c.id,
    ref: c.reference,
    title: c.title,
    desc: c.description,
    cat: SHOW_CATEGORIES ? c.category?.name ?? null : null,
    stage,
    status: c.status,
    priority: c.priority,
    owner: userName(c.student),
    ownerId: c.student?.id ?? null,
    assignee: userName(c.assigned_to),
    assigneeId: c.assigned_to?.id ?? null,
    date: fmtDate(c.created_at),
    updated: fmtDate(c.updated_at),
    attachments: (c.attachments || []).map((a) => ({
      id: a.id, name: a.filename, type: a.content_type, size: a.size, uploaderId: a.uploaded_by_id,
      improper: a.moderation_status === 'IMPROPER', severity: a.moderation_severity ?? null,
      categories: a.categories || [], tags: a.tags || [], aiNote: a.moderation_description ?? null,
    })),
    improperImage: !!c.has_improper_image, // an attachment was flagged as possibly improper: staff must confirm before opening it
    assignmentSource: c.assignment_source ?? null, // AUTO (par catégorie, rejetable) ou ADMIN
    rejected: !!c.is_rejected,                      // rejetée, en attente de réaffectation
    rejectionReason: c.rejections?.length ? c.rejections[c.rejections.length - 1].reason : null,
    canClose: !!c.can_close, // avis de l'étudiant reçu, ou 3 jours écoulés depuis la résolution
    review: c.review ? { satisfied: c.review.satisfied, comment: c.review.comment } : null,
    log: [...history, ...rejections, ...comments].sort((a, b) => a.t - b.t),
  };
}

/* ---------- Complaints ---------- */
export const PAGE_SIZE = 20;

// Liste paginée côté serveur : { items, total } (le total vient de l'en-tête X-Total-Count)
export async function listComplaints(role, { status, q, skip = 0, limit = PAGE_SIZE, unassigned, rejected } = {}) {
  const p = new URLSearchParams({ skip, limit });
  if (status) p.set('status', status);
  if (q) p.set('q', q);
  if (unassigned) p.set('unassigned', 'true');
  if (rejected) p.set('rejected', 'true');
  const { data, headers } = await request(`${PREFIX[role.toUpperCase()]}/complaints?${p}`, { withHeaders: true });
  return { items: data.map(toComplaint), total: Number(headers.get('X-Total-Count') ?? data.length) };
}

// Compteurs par statut (étudiant / coordinateur)
export const getMyStats = (role) => request(`${PREFIX[role.toUpperCase()]}/stats`);

export async function getComplaint(role, id) {
  return toComplaint(await request(`${PREFIX[role.toUpperCase()]}/complaints/${id}`));
}

export async function createComplaint(data) {
  return toComplaint(await request('/api/student/complaints', { method: 'POST', json: data }));
}

export async function addComment(role, id, message, isResolution = false) {
  return toComplaint(
    await request(`${PREFIX[role.toUpperCase()]}/complaints/${id}/comments`, {
      method: 'POST', json: { message, is_resolution: isResolution },
    })
  );
}

export async function setStatus(role, id, status) {
  return toComplaint(
    await request(`${PREFIX[role.toUpperCase()]}/complaints/${id}/status`, { method: 'PATCH', json: { status } })
  );
}

export const listCategories = () => request('/api/student/categories');
export const listSuggestions = (categoryId) => request(`/api/student/categories/${categoryId}/suggestions`);

/* ---------- Sprint 2 : rejet, résolution avec images, avis de l'étudiant, rapports ---------- */
export async function rejectComplaint(id, reason) {
  return toComplaint(await request(`/api/coordinator/complaints/${id}/reject`, { method: 'POST', json: { reason } }));
}

// Résolution (coordinateur ou administrateur) : message + 0 à 5 images, tout ou rien côté serveur
export async function postResolution(role, id, message, files = []) {
  const fd = new FormData();
  fd.append('message', message);
  files.forEach((f) => fd.append('files', f));
  return toComplaint(await request(`${PREFIX[role.toUpperCase()]}/complaints/${id}/resolution`, { method: 'POST', formData: fd }));
}

export async function reviewComplaint(id, satisfied, comment = '') {
  return toComplaint(await request(`/api/student/complaints/${id}/review`, { method: 'POST', json: { satisfied, comment } }));
}

export function getReport(role, { dateFrom, dateTo, categoryId } = {}) {
  const p = new URLSearchParams();
  if (dateFrom) p.set('date_from', dateFrom);
  if (dateTo) p.set('date_to', dateTo);
  if (categoryId) p.set('category_id', categoryId);
  return request(`${PREFIX[role.toUpperCase()]}/reports/summary?${p}`);
}

// Complaints over time (lodged / resolved / still open per week or month), compared with the previous period
export function getReportTrends(role, { granularity = 'month', dateFrom, dateTo, categoryId } = {}) {
  const p = new URLSearchParams({ granularity });
  if (dateFrom) p.set('date_from', dateFrom);
  if (dateTo) p.set('date_to', dateTo);
  if (categoryId) p.set('category_id', categoryId);
  return request(`${PREFIX[role.toUpperCase()]}/reports/trends?${p}`);
}

// Fichier protégé par le jeton : on le télécharge avec l'en-tête Authorization
async function fetchBlob(path) {
  let res;
  try {
    res = await fetch(BASE + path, { headers: { Authorization: `Bearer ${getToken()}` } });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running?', 0);
  }
  if (!res.ok) throw new ApiError(`Could not load the file (${res.status})`, res.status);
  return res.blob();
}

export async function fetchCommentPictureUrl(role, id, commentId, attachmentId) {
  const blob = await fetchBlob(`${PREFIX[role.toUpperCase()]}/complaints/${id}/comments/${commentId}/attachments/${attachmentId}`);
  return URL.createObjectURL(blob);
}

export async function downloadFinanceCsv({ granularity = 'month', dateFrom, dateTo, categoryId } = {}) {
  const p = new URLSearchParams({ granularity });
  if (dateFrom) p.set('date_from', dateFrom);
  if (dateTo) p.set('date_to', dateTo);
  if (categoryId) p.set('category_id', categoryId);
  const blob = await fetchBlob(`/api/admin/finance/invoices.csv?${p}`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'finance-invoices.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadReportCsv(role, { dateFrom, dateTo, categoryId } = {}) {
  const p = new URLSearchParams();
  if (dateFrom) p.set('date_from', dateFrom);
  if (dateTo) p.set('date_to', dateTo);
  if (categoryId) p.set('category_id', categoryId);
  const blob = await fetchBlob(`${PREFIX[role.toUpperCase()]}/reports/complaints.csv?${p}`);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'complaints-report.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ---------- Pièces jointes ---------- */
export async function uploadAttachments(id, files) {
  const fd = new FormData();
  files.forEach((f) => fd.append('files', f));
  return toComplaint(await request(`/api/student/complaints/${id}/attachments`, { method: 'POST', formData: fd }));
}

export async function deleteAttachment(id, attachmentId) {
  return toComplaint(await request(`/api/student/complaints/${id}/attachments/${attachmentId}`, { method: 'DELETE' }));
}

// L'endpoint exige le jeton : on télécharge le fichier avec l'en-tête Authorization puis on en fait une URL locale
// reveal=true : l'utilisateur a lu l'avertissement et confirme (une pièce signalée est sinon renvoyée floutée)
export async function fetchAttachmentUrl(role, id, attachmentId, { reveal = false } = {}) {
  let res;
  try {
    res = await fetch(`${BASE}${PREFIX[role.toUpperCase()]}/complaints/${id}/attachments/${attachmentId}${reveal ? '?reveal=true' : ''}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
  } catch {
    throw new ApiError('Cannot reach the server. Is the API running?', 0);
  }
  if (!res.ok) throw new ApiError(`Could not load the file (${res.status})`, res.status);
  return URL.createObjectURL(await res.blob());
}

/* ---------- Admin ---------- */
export async function assign(id, assignedToId, priority) {
  return toComplaint(
    await request(`/api/admin/complaints/${id}/assign`, {
      method: 'PATCH', json: { assigned_to_id: assignedToId, priority: priority || null },
    })
  );
}

export async function setPriority(id, priority) {
  return toComplaint(await request(`/api/admin/complaints/${id}/priority`, { method: 'PATCH', json: { priority } }));
}

export const listAdminCategories = () => request('/api/admin/categories');
export const setCategoryCoordinator = (id, coordinatorId) =>
  request(`/api/admin/categories/${id}`, { method: 'PATCH', json: { coordinator_id: coordinatorId } });

// Coordinateurs actifs, avec la catégorie dont ils ont la charge (affichée à la place de l'ancien « département »)
export async function listCoordinators() {
  const [users, categories] = await Promise.all([
    request('/api/admin/users?role=COORDINATOR&is_active=true&limit=200'),
    request('/api/admin/categories').catch(() => []),
  ]);
  const byCoordinator = new Map(categories.filter((c) => c.coordinator).map((c) => [c.coordinator.id, c.name]));
  return users.map((u) => ({ ...toUser(u), email: u.email, department: byCoordinator.get(u.id) ?? 'no category' }));
}

/* ---------- Gestion des comptes (admin) ---------- */
const toManagedUser = (u) => ({
  id: u.id,
  name: `${u.first_name} ${u.last_name}`.trim() || u.username,
  email: u.email,
  role: roleKey(u.role),
  active: u.is_active,
});

export async function listUsers({ q, role, active, skip = 0, limit = PAGE_SIZE } = {}) {
  const p = new URLSearchParams({ skip, limit });
  if (q) p.set('q', q);
  if (role) p.set('role', role.toUpperCase());
  if (active !== undefined) p.set('is_active', String(active));
  const { data, headers } = await request(`/api/admin/users?${p}`, { withHeaders: true });
  return { items: data.map(toManagedUser), total: Number(headers.get('X-Total-Count') ?? data.length) };
}

export const createUser = async (body) => toManagedUser(await request('/api/admin/users', { method: 'POST', json: body }));
export const updateUser = async (id, body) => toManagedUser(await request(`/api/admin/users/${id}`, { method: 'PATCH', json: body }));
export const getStats = () => request('/api/admin/stats');

/* ---------- Enquête et responsabilité ---------- */
export { fmtDate, fmtWhen };

const prefix = (role) => PREFIX[role.toUpperCase()];

// Coordinateur / administrateur : l'enquête d'une plainte (null tant qu'elle n'est pas ouverte)
export const getInvestigation = (role, id) => request(`${prefix(role)}/complaints/${id}/investigation`);
export const saveFindings = (role, id, findings) =>
  request(`${prefix(role)}/complaints/${id}/investigation/findings`, { method: 'PUT', json: { findings } });

export function designateStudent(role, id, { studentId, note, files = [] }) {
  const fd = new FormData();
  fd.append('student_id', studentId);
  fd.append('note', note);
  files.forEach((f) => fd.append('files', f));
  return request(`${prefix(role)}/complaints/${id}/investigation/designate`, { method: 'POST', formData: fd });
}

const designationCall = (role, id, did, action, json) =>
  request(`${prefix(role)}/complaints/${id}/investigation/designations/${did}/${action}`, { method: 'POST', json });
export const setAmount = (role, id, did, amount) => designationCall(role, id, did, 'amount', { amount });
export const validateInvoice = (role, id, did) => designationCall(role, id, did, 'invoice/validate');
export const rejectInvoice = (role, id, did, reason) => designationCall(role, id, did, 'invoice/reject', { reason });
export const getMyReceipt = (id) => request(`/api/student/liabilities/${id}/receipt`);
export const getStaffReceipt = (role, id, did) => request(`${prefix(role)}/complaints/${id}/investigation/designations/${did}/receipt`);
// Lists that can grow are read one page at a time: { items, total } (the total comes from the X-Total-Count header)
async function page(path, { skip = 0, limit = PAGE_SIZE } = {}) {
  const { data, headers } = await request(`${path}${path.includes('?') ? '&' : '?'}skip=${skip}&limit=${limit}`, { withHeaders: true });
  return { items: data, total: Number(headers.get('X-Total-Count') ?? data.length) };
}
export const listPendingInvoices = (opts) => page('/api/admin/investigations/pending', opts);
export const clearDesignation = (role, id, did, reason) => designationCall(role, id, did, 'clear', { reason });
export const remindDesignation = (role, id, did) => designationCall(role, id, did, 'remind');
export const closeInvestigation = (role, id, outcome, note) =>
  request(`${prefix(role)}/complaints/${id}/investigation/close`, { method: 'POST', json: { outcome, note } });
export const searchStudents = (role, q) => request(`${prefix(role)}/students/search?q=${encodeURIComponent(q)}`);

export async function fetchInvestigationEvidenceUrl(role, id, evidenceId) {
  return URL.createObjectURL(await fetchBlob(`${prefix(role)}/complaints/${id}/investigation/evidence/${evidenceId}`));
}

// Étudiant désigné : ses dossiers, sa réponse, le paiement
export const listMyLiabilities = (opts) => page('/api/student/liabilities', opts);
export const getMyLiability = (id) => request(`/api/student/liabilities/${id}`);
export function respondLiability(id, { decision, text, files = [] }) {
  const fd = new FormData();
  fd.append('decision', decision);
  fd.append('text', text);
  files.forEach((f) => fd.append('files', f));
  return request(`/api/student/liabilities/${id}/respond`, { method: 'POST', formData: fd });
}
export function payLiability(id, { method, files = [] }) {
  const fd = new FormData();
  fd.append('confirm', 'true');
  fd.append('method', method);
  files.forEach((f) => fd.append('files', f));
  return request(`/api/student/liabilities/${id}/pay`, { method: 'POST', formData: fd });
}
export async function fetchLiabilityEvidenceUrl(id, evidenceId) {
  return URL.createObjectURL(await fetchBlob(`/api/student/liabilities/${id}/evidence/${evidenceId}`));
}

/* ---------- Notifications et emails ---------- */
export const listNotifications = (role) => request(`${prefix(role)}/notifications?limit=30`);
export const markNotificationRead = (role, id) => request(`${prefix(role)}/notifications/${id}/read`, { method: 'PATCH' });
export const listOutbox = (opts) => page('/api/admin/outbox', opts);
// Secure link written in an email: which file it opens and for which account (no sign-in needed)
export const checkLink = (t) => request(`/auth/link?t=${encodeURIComponent(t)}`);
// Live updates: did anything change for me? Polled every few seconds.
export const getPulse = (role) => request(`${PREFIX[role.toUpperCase()]}/notifications/pulse`);
export const getSmtpStatus = () => request('/api/admin/outbox/status');
export const sendTestEmail = (toEmail) => request('/api/admin/outbox/test', { method: 'POST', json: { to_email: toEmail } });
export const retryEmail = (id) => request(`/api/admin/outbox/${id}/retry`, { method: 'POST' });

// Public: progress of a complaint from its reference, without signing in
export const trackComplaint = (reference) => request(`/public/track/${encodeURIComponent(reference.trim())}`);

// Administrator: money collected / unpaid / waiting for validation
export const remindPayment = (designationId) => request(`/api/admin/finance/remind/${designationId}`, { method: 'POST' });
export function getFinance({ granularity = 'month', dateFrom, dateTo, categoryId } = {}) {
  const p = new URLSearchParams({ granularity });
  if (dateFrom) p.set('date_from', dateFrom);
  if (dateTo) p.set('date_to', dateTo);
  if (categoryId) p.set('category_id', categoryId);
  return request(`/api/admin/finance?${p}`);
}
