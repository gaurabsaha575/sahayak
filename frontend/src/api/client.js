// One place for all backend calls with JWT Bearer auth and structured error handling.
const TOKEN_KEY = "sahayak_auth_token_v1";
const SESSION_KEY = "sahayak_session_v1";

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || "";
  } catch {
    return "";
  }
}

export function setAuthSession(session) {
  try {
    if (session?.token) {
      localStorage.setItem(TOKEN_KEY, session.token);
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function loadAuthSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    const token = localStorage.getItem(TOKEN_KEY);
    if (!raw || !token) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function req(path, opts = {}) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(opts.headers || {}),
  };

  const res = await fetch(`/api${path}`, {
    ...opts,
    headers,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });

  if (!res.ok) {
    let detail = `${path} failed (${res.status})`;
    try {
      const errJson = await res.json();
      if (errJson?.detail) detail = errJson.detail;
    } catch {
      // Ignore non-JSON error body
    }
    if (res.status === 401 && path !== "/auth/login" && path !== "/auth/otp/request") {
      window.dispatchEvent(new CustomEvent("sahayak:unauthorized"));
    }
    const err = new Error(detail);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export const login = (payload) => req("/auth/login", { method: "POST", body: payload });
export const requestOtp = (identifier, role = "patient") =>
  req("/auth/otp/request", { method: "POST", body: { identifier, role } });
export const getAuthConfig = () => req("/auth/config", { method: "GET" });
export const registerAccount = (payload) => req("/auth/register", { method: "POST", body: payload });
export const googleAuth = (payload) => req("/auth/google", { method: "POST", body: payload });
export const getMe = () => req("/auth/me");
export const getHealth = () => req("/health");
export const getBriefing = (language) => req(`/briefing?language=${language}`);
export const getPatients = () => req("/patients");
export const createPatient = (payload) => req("/patients", { method: "POST", body: payload });
export const getPatient = (id) => req(`/patients/${id}`);
export const checkinPatient = (id, payload) =>
  req(`/patients/${id}/checkin`, { method: "POST", body: payload });
export const deletePatient = (id) => req(`/patients/${id}`, { method: "DELETE" });
export const getDemo = () => req("/visits/demo");
export const extractVisit = (transcript, language) =>
  req("/visits/extract", { method: "POST", body: { transcript, language } });
export const correctVisit = (fields, correction, language) =>
  req("/visits/correct", { method: "POST", body: { fields, correction, language } });
export const previewCarePlan = (payload) =>
  req("/visits/care-plan", { method: "POST", body: payload });
export const confirmVisit = (fields, language, extra = {}) =>
  req("/visits/confirm", { method: "POST", body: { fields, language, ...extra } });
export const syncBatch = (operations) =>
  req("/visits/sync", { method: "POST", body: { operations } });
export const getAlerts = () => req("/supervisor/alerts");
export const takeAction = (id, note) =>
  req(`/supervisor/alerts/${id}/action`, { method: "POST", body: note ? { note } : undefined });
export const createSosAlert = (payload) =>
  req("/supervisor/alerts/sos", { method: "POST", body: payload });
export const getSummary = () => req("/supervisor/summary");
export const getTeam = () => req("/supervisor/team");
export const getAuditLog = () => req("/supervisor/audit");
export const getRules = () => req("/supervisor/rules");
export const getTranslatorPhrases = () => req("/translator/phrases");
export const translateText = (text, source_lang, target_lang) =>
  req("/translator/translate", { method: "POST", body: { text, source_lang, target_lang } });

// ── Browser-side Google Translate (free endpoint, no API key) ──────────────
// Called directly from the browser so it works even when Render backend is offline
// or has outbound network restrictions. Falls back to null on any error.
export async function browserTranslate(text, srcLang, tgtLang) {
  if (!text || srcLang === tgtLang) return null;
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single` +
      `?client=gtx&sl=${srcLang}&tl=${tgtLang}&dt=t&q=${encodeURIComponent(text)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[0])) {
      const translated = data[0]
        .filter((p) => p && p[0])
        .map((p) => p[0])
        .join("");
      return translated.trim() || null;
    }
  } catch {
    // offline or blocked
  }
  return null;
}

// ── Cloud Indian Female TTS MP3 (via backend proxy) ─────────────────────────
export async function fetchTtsAudio(text, lang = "en") {
  if (!text) return null;
  try {
    const token = getAuthToken();
    const res = await fetch("/api/translator/tts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ text, lang }),
      signal: AbortSignal.timeout(7000),
    });
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob || blob.size < 100) return null;
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

// Doctor & Sahayak ID endpoints
export const registerDoctor = (payload) =>
  req("/auth/doctor/register", { method: "POST", body: payload });
export const getDoctorSpecialties = () => req("/doctors/specialties");
export const getDoctorQueue = (params = {}) => {
  const qs = new URLSearchParams();
  if (params.mine !== undefined) qs.set("mine", String(params.mine));
  if (params.priority) qs.set("priority", params.priority);
  if (params.status) qs.set("status", params.status);
  const query = qs.toString();
  return req(`/doctors/queue${query ? `?${query}` : ""}`);
};
export const lookupPatientBySahayakId = (q) =>
  req(`/doctors/lookup?q=${encodeURIComponent(q)}`);
export const updateDoctorQueueItem = (assignmentId, payload) =>
  req(`/doctors/queue/${assignmentId}/update`, { method: "POST", body: payload });
export const saveDoctorPrescription = (patientId, payload) =>
  req(`/doctors/patient/${patientId}/prescribe`, { method: "POST", body: payload });

// Contact & Admin Inbox / Directory
export const sendContactMessage = (payload) =>
  req("/contact", { method: "POST", body: payload });
export const getMyContactMessages = () => req("/contact/mine");
export const getAdminMessages = () => req("/supervisor/messages");
export const resolveAdminMessage = (msgId, reply = "") =>
  req(`/supervisor/messages/${msgId}/resolve`, { method: "POST", body: { reply } });
export const getAdminAccounts = () => req("/supervisor/accounts");

export async function downloadRchCsv() {
  const token = getAuthToken();
  const res = await fetch("/api/supervisor/export", {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`Export failed (${res.status})`);
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `sahayak-rch-register-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
