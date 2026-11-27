// One place for all backend calls.
async function req(path, opts = {}) {
  const res = await fetch(`/api${path}`, {
    headers: { "Content-Type": "application/json" },
    ...opts,
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  if (!res.ok) throw new Error(`${path} failed (${res.status})`);
  return res.json();
}

export const login = (payload) => req("/auth/login", { method: "POST", body: payload });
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
export const previewPrescription = (payload) =>
  req("/visits/prescription", { method: "POST", body: payload });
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
export const getRules = () => req("/supervisor/rules");
export const getTranslatorPhrases = () => req("/translator/phrases");
export const translateText = (text, source_lang, target_lang) =>
  req("/translator/translate", { method: "POST", body: { text, source_lang, target_lang } });
