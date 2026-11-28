import { useCallback, useEffect, useRef, useState } from "react";
import {
  createSosAlert,
  getHealth,
  getPatients,
  loadAuthSession,
  setAuthSession,
} from "./api/client.js";
import { enqueueSyncOperation, flushSyncQueue, loadSyncQueue } from "./api/syncQueue.js";
import DiagnosticsDrawer from "./components/DiagnosticsDrawer.jsx";
import {
  BrandLogo,
  IconGlobe,
  IconLanguages,
  IconMail,
  IconMic,
  IconShieldAlert,
  IconStethoscope,
  IconSun,
  IconUsers,
} from "./components/Icons.jsx";
import SosModal from "./components/SosModal.jsx";
import { useVoice } from "./hooks/useVoice.js";
import { LANG_NAMES, useT } from "./i18n/translations.js";
import Briefing from "./pages/Briefing.jsx";
import Contact from "./pages/Contact.jsx";
import DoctorPanel from "./pages/DoctorPanel.jsx";
import Login from "./pages/Login.jsx";
import PatientPortal from "./pages/PatientPortal.jsx";
import Patients from "./pages/Patients.jsx";
import Supervisor from "./pages/Supervisor.jsx";
import Translator from "./pages/Translator.jsx";
import Visit from "./pages/Visit.jsx";

export default function App() {
  const [session, setSession] = useState(() => loadAuthSession());
  const [health, setHealth] = useState(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState(() =>
    loadAuthSession()?.user?.role === "supervisor" ? "supervisor" : "briefing"
  );
  const [language, setLanguage] = useState(() => loadAuthSession()?.language || "en");
  const [patients, setPatients] = useState([]);
  const [activePatient, setActivePatient] = useState(null);
  const [initialTranscript, setInitialTranscript] = useState("");
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const [sosOpen, setSosOpen] = useState(false);
  const [sosPatient, setSosPatient] = useState(null);
  const [syncing, setSyncing] = useState(false);
  const [pendingSyncCount, setPendingSyncCount] = useState(() => loadSyncQueue().length);
  const [lastSyncedAt, setLastSyncedAt] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [toast, setToast] = useState("");

  const t = useT(language);
  const tRef = useRef(t);
  tRef.current = t;
  const syncingRef = useRef(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;
  const voice = useVoice(language);

  const userRole = session?.user?.role || "";
  const isPatientRole = userRole === "patient";
  const isDoctorRole = userRole === "doctor";
  const isSupervisor = userRole === "supervisor";

  const TABS = isDoctorRole
    ? [
        { id: "doctor", label: t("tabDoctorQueue"), Icon: IconStethoscope },
        { id: "translator", label: t("tabTranslator"), Icon: IconLanguages },
        { id: "contact", label: t("tabContact"), Icon: IconMail },
      ]
    : isPatientRole
    ? [
        { id: "patient", label: t("tabMyHealth"), Icon: IconUsers },
        { id: "translator", label: t("tabTranslator"), Icon: IconLanguages },
        { id: "contact", label: t("tabContact"), Icon: IconMail },
      ]
    : [
        ...(isSupervisor ? [{ id: "supervisor", label: t("tabSupervisor"), Icon: IconShieldAlert }] : []),
        { id: "briefing", label: t("tabBriefing"), Icon: IconSun },
        { id: "visit", label: t("tabVisit"), Icon: IconMic },
        { id: "translator", label: t("tabTranslator"), Icon: IconLanguages },
        { id: "patients", label: t("tabPatients"), Icon: IconUsers },
        ...(!isSupervisor ? [{ id: "contact", label: t("tabContact"), Icon: IconMail }] : []),
      ];

  const showToast = useCallback((msg) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 3200);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleLogout = useCallback(() => {
    voice.stop();
    voice.stopListening();
    setAuthSession(null);
    setSession(null);
    setPatients([]);
    setActivePatient(null);
  }, [voice]);

  useEffect(() => {
    const onUnauth = () => {
      handleLogout();
    };
    window.addEventListener("sahayak:unauthorized", onUnauth);
    return () => window.removeEventListener("sahayak:unauthorized", onUnauth);
  }, [handleLogout]);

  const syncWithBackend = useCallback(async (manual = false) => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setSyncing(true);
    try {
      const curSession = sessionRef.current;
      const isStaff = curSession?.user?.role === "asha" || curSession?.user?.role === "supervisor";
      const queue = loadSyncQueue();
      if (isStaff && queue.length > 0) {
        const res = await flushSyncQueue();
        setPendingSyncCount(res.remaining ?? 0);
        if (res.synced > 0) {
          showToast(`${res.synced} ${tRef.current("synced")}`);
        }
      }
      const [h, pts] = await Promise.all([
        getHealth(),
        isStaff ? getPatients().catch(() => null) : Promise.resolve(null),
      ]);
      setHealth(h);
      if (pts) setPatients(pts);
      setError("");
      setLastSyncedAt(new Date());
      setRefreshTick((n) => n + 1);
      if (manual && queue.length === 0) {
        showToast(tRef.current("synced"));
      }
    } catch (e) {
      setHealth(null);
      setError(e.message);
      if (manual) {
        showToast(tRef.current("offline"));
      }
    } finally {
      syncingRef.current = false;
      setSyncing(false);
    }
  }, [showToast]);

  useEffect(() => {
    if (!session) return;
    syncWithBackend(false);
    const interval = setInterval(() => syncWithBackend(false), 30000);
    const onOnline = () => syncWithBackend(false);
    window.addEventListener("online", onOnline);
    return () => {
      clearInterval(interval);
      window.removeEventListener("online", onOnline);
    };
  }, [session, syncWithBackend]);

  const handleDataChanged = useCallback(() => {
    syncWithBackend(false);
  }, [syncWithBackend]);

  const handleAuthenticated = (authRes) => {
    setAuthSession(authRes);
    setSession(authRes);
    if (authRes?.language) setLanguage(authRes.language);
    const role = authRes?.user?.role;
    if (role === "supervisor") setTab("supervisor");
    else if (role === "doctor") setTab("doctor");
    else if (role === "patient") setTab("patient");
    else setTab("briefing");
  };

  const handleStartVisit = (patient) => {
    setActivePatient(patient);
    setTab("visit");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSendToVisit = (translatedText) => {
    setInitialTranscript(translatedText);
    setTab("visit");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleCall = (patient) => {
    const phone = patient?.phone;
    if (phone) {
      showToast(`${t("call")}: ${patient.name} (${phone})`);
      window.location.href = `tel:${phone.replace(/\s+/g, "")}`;
    } else {
      showToast(`${patient?.name || ""} — ${t("notRecorded")}`);
    }
  };

  const handleOpenSos = (patient = null) => {
    setSosPatient(patient);
    setSosOpen(true);
  };

  const handleSubmitSos = async (payload) => {
    try {
      await createSosAlert({ ...payload, language });
      voice.playChime("alert");
      showToast(t("sosDispatch"));
      syncWithBackend(false);
    } catch {
      const q = enqueueSyncOperation("sos_referral", { ...payload, language });
      setPendingSyncCount(q.length);
      showToast(t("savedOffline"));
    }
  };

  const handleConfirmOfflineFallback = (payload) => {
    const q = enqueueSyncOperation("confirm_visit", payload);
    setPendingSyncCount(q.length);
    showToast(t("savedOffline"));
  };

  const handleAlertActionOfflineFallback = (alertId) => {
    const q = enqueueSyncOperation("alert_action", { alert_id: alertId });
    setPendingSyncCount(q.length);
    showToast(t("savedOffline"));
  };

  if (!session) {
    return (
      <Login
        language={language}
        onLanguageChange={setLanguage}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  const isOffline = !health;
  const syncStatusClass = syncing ? "syncing" : isOffline || pendingSyncCount > 0 ? "offline" : "";
  const syncStatusLabel = syncing
    ? t("syncing")
    : isOffline
    ? pendingSyncCount > 0
      ? `${t("offline")} (${pendingSyncCount})`
      : t("offline")
    : pendingSyncCount > 0
    ? `${pendingSyncCount} ${t("pending")}`
    : t("synced");

  const openAlertsCount = health?.open_alerts ?? 0;
  const lastSyncedLabel = lastSyncedAt
    ? lastSyncedAt.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" })
    : "—";

  if (isSupervisor) {
    return (
      <>
        <Supervisor
          user={session.user}
          language={language}
          onLanguageChange={setLanguage}
          onLogout={handleLogout}
          syncStatusClass={syncStatusClass}
          syncStatusLabel={syncStatusLabel}
          onOpenDiagnostics={() => setDiagnosticsOpen(true)}
          refreshTick={refreshTick}
          onDataChanged={handleDataChanged}
          onAlertActionOfflineFallback={handleAlertActionOfflineFallback}
          showToast={showToast}
        />
        <DiagnosticsDrawer
          open={diagnosticsOpen}
          onClose={() => setDiagnosticsOpen(false)}
          language={language}
          health={health}
          error={error}
          pendingSyncCount={pendingSyncCount}
          syncing={syncing}
          lastSyncedLabel={lastSyncedLabel}
          onSyncNow={() => syncWithBackend(true)}
        />
        {toast && (
          <div className="toast" role="status" aria-live="polite">
            {toast}
          </div>
        )}
      </>
    );
  }

  const activeTab = TABS.find((item) => item.id === tab) || TABS[0];
  const portalTitle = isDoctorRole
    ? "SAHAYAK MD"
    : isPatientRole
    ? "SAHAYAK CARE"
    : "SAHAYAK ASHA";
  const portalSub = isDoctorRole
    ? t("roleDoctorShort")
    : isPatientRole
    ? t("rolePatientShort")
    : t("brandSub");
  const roleBadgeLabel = isDoctorRole
    ? t("roleDoctor")
    : isPatientRole
    ? t("catPatient")
    : t("roleAshaOnly");
  const roleAccentStyle = isDoctorRole
    ? { background: "rgba(14,165,233,0.2)", color: "#38bdf8" }
    : isPatientRole
    ? { background: "rgba(168,85,247,0.2)", color: "#d8b4fe" }
    : { background: "rgba(16,185,129,0.2)", color: "#34d399" };

  return (
    <div className="adm-shell">
      {/* ── Enterprise Dark-Slate Sidebar (matches Admin Console) ── */}
      <aside className="adm-sidebar" aria-label="Primary Navigation">
        <div className="adm-sidebar-brand">
          <div className="adm-sidebar-badge">
            <BrandLogo size={18} />
          </div>
          <div>
            <div className="adm-sidebar-title">{portalTitle}</div>
            <div className="adm-sidebar-sub">{portalSub}</div>
          </div>
        </div>

        {session.user && (
          <div className="adm-user-card">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {session.user.name}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#94a3b8", fontFamily: "ui-monospace, monospace" }}>
                {session.user.sahayak_id || session.patient?.sahayak_id || session.user.id || "SAHAYAK"}
              </div>
            </div>
            <span style={{ fontSize: "0.65rem", fontWeight: 700, padding: "2px 7px", borderRadius: 999, flexShrink: 0, ...roleAccentStyle }}>
              {roleBadgeLabel}
            </span>
          </div>
        )}

        <div className="adm-nav-group-label">{t("workspaceNav") || "Workspace"}</div>
        <nav className="adm-nav">
          {TABS.map(({ id, label, Icon }) => (
            <button
              key={id}
              type="button"
              className={`adm-nav-item${tab === id ? " active" : ""}`}
              onClick={() => setTab(id)}
            >
              <span className="adm-nav-left">
                <Icon size={16} />
                <span>{label}</span>
              </span>
              {id === "patients" && patients.length > 0 && (
                <span className="adm-nav-count">{patients.length}</span>
              )}
              {id === "supervisor" && openAlertsCount > 0 && (
                <span className="adm-nav-count red">{openAlertsCount}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="adm-sidebar-foot">
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: "100%", background: "rgba(220,38,38,0.18)", borderColor: "rgba(239,68,68,0.45)", color: "#fca5a5" }}
            onClick={() => handleOpenSos(isPatientRole ? session.patient : null)}
          >
            <IconShieldAlert size={14} /> {t("sos")}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: "100%", background: "rgba(255,255,255,0.06)", borderColor: "rgba(255,255,255,0.14)", color: "#cbd5e1" }}
            onClick={handleLogout}
          >
            {t("logout")}
          </button>
        </div>
      </aside>

      {/* ── Main Workspace ── */}
      <div className="adm-main">
        <header className="adm-topbar">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 2 }}>
              <span className="small muted" style={{ fontWeight: 600 }}>Sahayak /</span>
              <h1 className="page-title" style={{ margin: 0, fontSize: "1.2rem" }}>
                {activeTab?.label}
              </h1>
              <span className="adm-status-pill">
                <span className="adm-status-dot" /> {roleBadgeLabel}
              </span>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              {session.user?.name ? `${session.user.name} · ${portalSub}` : portalSub}
            </p>
          </div>

          <div className="topbar-actions">
            <button
              type="button"
              className={`sync-pill ${syncStatusClass}`}
              onClick={() => setDiagnosticsOpen(true)}
              aria-label={t("diagTitle")}
            >
              <span className="sync-dot" />
              <span className="sync-label-text">{syncStatusLabel}</span>
            </button>

            <div className="lang-wrap" title={t("chooseLang")}>
              <IconGlobe size={15} />
              <select
                className="lang-select"
                aria-label={t("chooseLang")}
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
              >
                {Object.entries(LANG_NAMES).map(([code, label]) => (
                  <option key={code} value={code}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              className="btn-sos"
              onClick={() => handleOpenSos(isPatientRole ? session.patient : null)}
            >
              <IconShieldAlert size={16} />
              <span>{t("sos")}</span>
            </button>

            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={handleLogout}
              title={t("logout")}
            >
              {t("logout")}
            </button>
          </div>
        </header>

        <main className="adm-canvas">
        {isPatientRole ? (
          tab === "translator" ? (
            <Translator language={language} voice={voice} />
          ) : tab === "contact" ? (
            <Contact user={session.user} language={language} showToast={showToast} />
          ) : (
            <PatientPortal
              initialPatient={session.patient}
              ashaContact={session.asha_contact}
              language={language}
              voice={voice}
              onOpenSos={handleOpenSos}
              showToast={showToast}
            />
          )
        ) : isDoctorRole ? (
          tab === "translator" ? (
            <Translator language={language} voice={voice} />
          ) : tab === "contact" ? (
            <Contact user={session.user} language={language} showToast={showToast} />
          ) : (
            <DoctorPanel
              user={session.user}
              language={language}
              voice={voice}
              refreshTick={refreshTick}
              showToast={showToast}
            />
          )
        ) : (
          <>
            {tab === "briefing" && (
              <Briefing
                language={language}
                voice={voice}
                onStartVisit={handleStartVisit}
                onCall={handleCall}
                onOpenSos={handleOpenSos}
                refreshTick={refreshTick}
              />
            )}
            {tab === "visit" && (
              <Visit
                language={language}
                voice={voice}
                activePatient={activePatient}
                initialTranscript={initialTranscript}
                onClearActivePatient={() => setActivePatient(null)}
                onClearInitialTranscript={() => setInitialTranscript("")}
                onConfirmOfflineFallback={handleConfirmOfflineFallback}
                onVisitSaved={handleDataChanged}
                onGoPatients={() => setTab("patients")}
              />
            )}
            {tab === "translator" && (
              <Translator
                language={language}
                voice={voice}
                onSendToVisit={handleSendToVisit}
              />
            )}
            {tab === "patients" && (
              <Patients
                language={language}
                userRole={userRole}
                onStartVisit={handleStartVisit}
                onCall={handleCall}
                onOpenSos={handleOpenSos}
                refreshTick={refreshTick}
                onDataChanged={handleDataChanged}
                showToast={showToast}
              />
            )}
            {tab === "supervisor" && isSupervisor && (
              <Supervisor
                language={language}
                refreshTick={refreshTick}
                onDataChanged={handleDataChanged}
                onAlertActionOfflineFallback={handleAlertActionOfflineFallback}
                onStartVisit={handleStartVisit}
                showToast={showToast}
              />
            )}
            {tab === "contact" && !isSupervisor && (
              <Contact user={session.user} language={language} showToast={showToast} />
            )}
          </>
        )}
      </main>
      </div>

      <DiagnosticsDrawer
        open={diagnosticsOpen}
        onClose={() => setDiagnosticsOpen(false)}
        language={language}
        health={health}
        error={error}
        pendingSyncCount={pendingSyncCount}
        syncing={syncing}
        lastSyncedLabel={lastSyncedLabel}
        onSyncNow={() => syncWithBackend(true)}
      />

      <SosModal
        open={sosOpen}
        onClose={() => setSosOpen(false)}
        language={language}
        patients={patients}
        initialPatient={sosPatient}
        onSubmitSos={handleSubmitSos}
      />

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      )}
    </div>
  );
}
