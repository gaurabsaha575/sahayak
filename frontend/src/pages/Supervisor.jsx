import { useEffect, useMemo, useState } from "react";
import {
  deletePatient,
  downloadRchCsv,
  getAdminAccounts,
  getAdminMessages,
  getAlerts,
  getAuditLog,
  getPatients,
  getRules,
  getSummary,
  getTeam,
  resolveAdminMessage,
  takeAction,
} from "../api/client.js";
import {
  BrandLogo,
  IconCheck,
  IconGlobe,
  IconMail,
  IconMapPin,
  IconRefresh,
  IconSearch,
  IconShieldAlert,
  IconStethoscope,
  IconSun,
  IconUsers,
} from "../components/Icons.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import { LANG_NAMES, useT } from "../i18n/translations.js";

function elapsed(minutes) {
  if (minutes == null) return "";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h}h ${m}m ago` : `${h}h ago`;
}

export default function Supervisor({
  user,
  language = "en",
  onLanguageChange,
  onLogout,
  syncStatusClass = "",
  syncStatusLabel = "Synced",
  onOpenDiagnostics,
  refreshTick,
  onDataChanged,
  onAlertActionOfflineFallback,
  onStartVisit,
  showToast,
}) {
  const t = useT(language);
  const [section, setSection] = useState("overview");
  const [alerts, setAlerts]   = useState([]);
  const [sum, setSum]         = useState(null);
  const [rules, setRules]     = useState([]);
  const [team, setTeam]       = useState({ workers: [], villages: [] });
  const [audit, setAudit]     = useState([]);
  const [patients, setPatients] = useState([]);
  const [messages, setMessages] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [msgFilter, setMsgFilter] = useState("open");
  const [msgRoleFilter, setMsgRoleFilter] = useState("all");
  const [msgReplies, setMsgReplies] = useState({});
  const [acctRoleFilter, setAcctRoleFilter] = useState("all");
  const [acctQuery, setAcctQuery] = useState("");
  const [filter, setFilter]   = useState("open");
  const [villageFilter, setVillageFilter] = useState("all");
  const [query, setQuery]     = useState("");
  const [actionNotes, setActionNotes] = useState({});
  const [err, setErr]         = useState("");
  const [exporting, setExporting] = useState(false);

  const load = () => {
    setErr("");
    Promise.all([
      getAlerts(), getSummary(),
      getRules().catch(() => ({ rules: [] })),
      getTeam().catch(() => ({ workers: [], villages: [] })),
      getAuditLog().catch(() => ({ entries: [] })),
      getPatients().catch(() => []),
      getAdminMessages().catch(() => ({ messages: [] })),
      getAdminAccounts().catch(() => ({ accounts: [] })),
    ]).then(([a, s, r, tm, au, pts, msgs, accts]) => {
      setAlerts(a); setSum(s);
      setRules(r.rules || []); setTeam(tm);
      setAudit(au.entries || []); setPatients(pts || []);
      setMessages(msgs?.messages || []);
      setAccounts(accts?.accounts || []);
    }).catch((e) => setErr(e.message));
  };

  useEffect(() => { load(); }, [refreshTick]);

  const act = async (id) => {
    const note = (actionNotes[id] || "").trim() || undefined;
    try {
      await takeAction(id, note);
      setActionNotes((prev) => ({ ...prev, [id]: "" }));
      load(); onDataChanged?.(); showToast?.(t("actionTaken"));
    } catch (e) {
      if (onAlertActionOfflineFallback) {
        onAlertActionOfflineFallback(id);
        setAlerts((prev) => prev.map((a) => a.id === id ? { ...a, action_taken: true, action_note: note } : a));
      } else { setErr(e.message); }
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try { await downloadRchCsv(); showToast?.(t("exportSuccess")); }
    catch (e) { setErr(e.message); }
    finally { setExporting(false); }
  };

  const handleRemovePatient = async (pid) => {
    try { await deletePatient(pid); load(); onDataChanged?.(); showToast?.(t("recordRemoved")); }
    catch (e) { setErr(e.message); }
  };

  const handleResolveMsg = async (msgId) => {
    const reply = (msgReplies[msgId] || "").trim();
    try {
      await resolveAdminMessage(msgId, reply);
      setMsgReplies((prev) => ({ ...prev, [msgId]: "" }));
      load();
      showToast?.(t("adminMsgResolvedToast"));
    } catch (e) {
      setErr(e.message);
    }
  };

  const openCount = alerts.filter((a) => !a.action_taken).length;
  const openMsgCount = messages.filter((m) => m.status === "open").length;

  const riskStats = useMemo(() => {
    const total = patients.length || 1;
    const red = patients.filter((p) => p.risk?.level === "red").length;
    const amber = patients.filter((p) => p.risk?.level === "amber").length;
    const green = Math.max(0, patients.length - red - amber);
    return {
      red, amber, green,
      redPct: Math.round((red / total) * 100),
      amberPct: Math.round((amber / total) * 100),
      greenPct: Math.max(0, 100 - Math.round((red / total) * 100) - Math.round((amber / total) * 100)),
    };
  }, [patients]);

  const accountStats = useMemo(() => ({
    doctor: accounts.filter((a) => a.role === "doctor").length,
    asha: accounts.filter((a) => a.role === "asha").length,
    patient: accounts.filter((a) => a.role === "patient").length,
    supervisor: accounts.filter((a) => a.role === "supervisor").length,
    google: accounts.filter((a) => a.auth_method === "Google").length,
  }), [accounts]);

  const filteredMessages = useMemo(() => {
    return messages.filter((m) => {
      if (msgFilter === "open" && m.status !== "open") return false;
      if (msgFilter === "resolved" && m.status !== "resolved") return false;
      if (msgRoleFilter !== "all" && m.sender_role !== msgRoleFilter) return false;
      return true;
    });
  }, [messages, msgFilter, msgRoleFilter]);

  const filteredAccounts = useMemo(() => {
    const q = acctQuery.trim().toLowerCase();
    return accounts.filter((a) => {
      if (acctRoleFilter !== "all" && a.role !== acctRoleFilter) return false;
      if (q && !`${a.sahayak_id} ${a.name} ${a.email} ${a.phone} ${a.detail}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [accounts, acctRoleFilter, acctQuery]);

  const filteredAlerts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return alerts.filter((a) => {
      if (filter === "open" && a.action_taken) return false;
      if (filter === "done" && !a.action_taken) return false;
      if (villageFilter !== "all" && a.village !== villageFilter) return false;
      if (q && !`${a.patient_name} ${a.village}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [alerts, filter, villageFilter, query]);

  const COMMAND_NAV = [
    { id: "overview", label: "Overview", Icon: IconSun, count: null },
    { id: "alerts",   label: t("escalationAlerts"), Icon: IconShieldAlert, count: openCount, tone: openCount > 0 ? "red" : "" },
    { id: "messages", label: t("adminInboxTab"), Icon: IconMail, count: openMsgCount, tone: openMsgCount > 0 ? "amber" : "" },
    { id: "accounts", label: t("adminAccountsTab"), Icon: IconUsers, count: accounts.length, tone: "" },
  ];
  const OPS_NAV = [
    { id: "team",     label: t("ashaTeam"), Icon: IconStethoscope, count: team.workers?.length || 0, tone: "" },
    { id: "registry", label: t("tabPatients"), Icon: IconUsers, count: patients.length, tone: "" },
    { id: "audit",    label: t("auditLog"), Icon: IconCheck, count: audit.length, tone: "" },
    { id: "rules",    label: t("rulebook"), Icon: IconShieldAlert, count: rules.length, tone: "" },
  ];
  const NAV_ITEMS = [...COMMAND_NAV, ...OPS_NAV];

  const activeNav = NAV_ITEMS.find((n) => n.id === section) || NAV_ITEMS[0];

  return (
    <div className="adm-shell">
      {/* ── Enterprise Dark-Slate Sidebar ── */}
      <aside className="adm-sidebar" aria-label="Admin Console Navigation">
        <div className="adm-sidebar-brand">
          <div className="adm-sidebar-badge">
            <BrandLogo size={18} />
          </div>
          <div>
            <div className="adm-sidebar-title">SAHAYAK ADMIN</div>
            <div className="adm-sidebar-sub">PHC Command Center</div>
          </div>
        </div>

        {user && (
          <div className="adm-user-card">
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 700, color: "#fff", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {user.name}
              </div>
              <div style={{ fontSize: "0.7rem", color: "#94a3b8", fontFamily: "ui-monospace, monospace" }}>
                {user.sahayak_id || "SHK-S-1001"}
              </div>
            </div>
            <span style={{ fontSize: "0.65rem", fontWeight: 700, padding: "2px 7px", borderRadius: 999, background: "rgba(14,165,233,0.2)", color: "#38bdf8" }}>
              ADMIN
            </span>
          </div>
        )}

        <div className="adm-nav-group-label">Command Center</div>
        <nav className="adm-nav">
          {COMMAND_NAV.map(({ id, label, Icon, count, tone }) => (
            <button
              key={id}
              type="button"
              className={`adm-nav-item${section === id ? " active" : ""}`}
              onClick={() => setSection(id)}
            >
              <span className="adm-nav-left">
                <Icon size={16} />
                <span>{label}</span>
              </span>
              {count !== null && (
                <span className={`adm-nav-count${tone ? ` ${tone}` : ""}`}>{count}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="adm-nav-group-label">Operations</div>
        <nav className="adm-nav">
          {OPS_NAV.map(({ id, label, Icon, count, tone }) => (
            <button
              key={id}
              type="button"
              className={`adm-nav-item${section === id ? " active" : ""}`}
              onClick={() => setSection(id)}
            >
              <span className="adm-nav-left">
                <Icon size={16} />
                <span>{label}</span>
              </span>
              {count !== null && (
                <span className={`adm-nav-count${tone ? ` ${tone}` : ""}`}>{count}</span>
              )}
            </button>
          ))}
        </nav>

        <div className="adm-sidebar-foot">
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: "100%", background: "rgba(255,255,255,0.1)", borderColor: "rgba(255,255,255,0.18)", color: "#fff" }}
            onClick={handleExport}
            disabled={exporting}
          >
            {exporting ? t("syncing") : t("exportCsv")}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            style={{ width: "100%", background: "transparent", borderColor: "rgba(255,255,255,0.14)", color: "#cbd5e1" }}
            onClick={load}
          >
            <IconRefresh size={14} /> Refresh Data
          </button>
          {onLogout && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ width: "100%", background: "rgba(239,68,68,0.12)", borderColor: "rgba(239,68,68,0.28)", color: "#fca5a5" }}
              onClick={onLogout}
            >
              {t("logout")}
            </button>
          )}
        </div>
      </aside>

      {/* ── Main Admin Workspace ── */}
      <div className="adm-main">
        {/* Executive Topbar */}
        <header className="adm-topbar">
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", marginBottom: 2 }}>
              <span className="small muted" style={{ fontWeight: 600 }}>Sahayak Admin /</span>
              <h1 className="page-title" style={{ margin: 0, fontSize: "1.25rem" }}>
                {activeNav.label}
              </h1>
              <span className="adm-status-pill">
                <span className="adm-status-dot" /> Live PHC Operations
              </span>
            </div>
            <p className="small muted" style={{ margin: 0 }}>
              {sum ? `${sum.month} · ${t("adminSubtitle")}` : t("adminSubtitle")}
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {onOpenDiagnostics && (
              <button
                type="button"
                className={`sync-pill ${syncStatusClass}`}
                onClick={onOpenDiagnostics}
                aria-label={t("diagTitle")}
              >
                <span className="sync-dot" />
                <span className="sync-label-text">{syncStatusLabel}</span>
              </button>
            )}
            {onLanguageChange && (
              <div className="lang-wrap" title={t("chooseLang")}>
                <IconGlobe size={15} />
                <select
                  className="lang-select"
                  aria-label={t("chooseLang")}
                  value={language}
                  onChange={(e) => onLanguageChange(e.target.value)}
                >
                  {Object.entries(LANG_NAMES).map(([code, label]) => (
                    <option key={code} value={code}>{label}</option>
                  ))}
                </select>
              </div>
            )}
            <button type="button" className="btn btn-secondary btn-sm" onClick={handleExport} disabled={exporting}>
              {exporting ? t("syncing") : t("exportCsv")}
            </button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={load}>
              <IconRefresh size={14} /> Sync
            </button>
            {onLogout && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={onLogout}>
                {t("logout")}
              </button>
            )}
          </div>
        </header>

        <div className="adm-canvas">
          {err && <div className="alert-banner error"><span>{err}</span></div>}

        {/* ── OVERVIEW (Executive Dashboard) ── */}
        {section === "overview" && (
          <>
            <div className="adm-kpi-grid">
              <div className="adm-kpi" onClick={() => setSection("registry")}>
                <div className="adm-kpi-label">{t("totalPatients")}</div>
                <div className="adm-kpi-val">{sum?.total_patients ?? patients.length}</div>
                <div className="adm-kpi-sub">{riskStats.red} high-risk cases</div>
              </div>
              <div className="adm-kpi red" onClick={() => setSection("alerts")}>
                <div className="adm-kpi-label">{t("openAlerts")}</div>
                <div className="adm-kpi-val">{openCount}</div>
                <div className="adm-kpi-sub">{sum?.overdue_alerts || 0} {t("overdue")}</div>
              </div>
              <div className="adm-kpi amber" onClick={() => setSection("messages")}>
                <div className="adm-kpi-label">{t("adminInboxTab")}</div>
                <div className="adm-kpi-val">{openMsgCount}</div>
                <div className="adm-kpi-sub">{messages.length} total mails</div>
              </div>
              <div className="adm-kpi blue" onClick={() => setSection("accounts")}>
                <div className="adm-kpi-label">{t("adminAccountsTab")}</div>
                <div className="adm-kpi-val">{accounts.length}</div>
                <div className="adm-kpi-sub">{accountStats.doctor} Doc · {accountStats.asha} ASHA · {accountStats.patient} Pat</div>
              </div>
              <div className="adm-kpi purple" onClick={() => setSection("audit")}>
                <div className="adm-kpi-label">{t("visitsMonth")}</div>
                <div className="adm-kpi-val">{sum?.total_visits ?? 0}</div>
                <div className="adm-kpi-sub">{sum?.vaccines_due ?? 0} vaccines due</div>
              </div>
            </div>

            {/* Analytics Row */}
            <div className="adm-grid-2">
              <section className="card">
                <div className="section-heading" style={{ marginBottom: 8 }}>
                  <h2 style={{ margin: 0, fontSize: "1.02rem" }}>Clinical Risk Distribution</h2>
                  <button type="button" className="btn-link-inline" onClick={() => setSection("registry")}>
                    View Registry →
                  </button>
                </div>
                <p className="small muted" style={{ margin: 0 }}>
                  Live triage breakdown across {patients.length} registered patients
                </p>
                <div className="adm-stack-bar" aria-label="Risk distribution bar">
                  <div style={{ width: `${riskStats.redPct}%`, background: "var(--color-red)" }} />
                  <div style={{ width: `${riskStats.amberPct}%`, background: "var(--color-amber)" }} />
                  <div style={{ width: `${riskStats.greenPct}%`, background: "var(--color-green)" }} />
                </div>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", fontSize: "0.84rem" }}>
                  <span><strong style={{ color: "var(--color-red)" }}>● {riskStats.red}</strong> Red ({riskStats.redPct}%)</span>
                  <span><strong style={{ color: "var(--color-amber)" }}>● {riskStats.amber}</strong> Amber ({riskStats.amberPct}%)</span>
                  <span><strong style={{ color: "var(--color-green)" }}>● {riskStats.green}</strong> Green ({riskStats.greenPct}%)</span>
                </div>
              </section>

              <section className="card">
                <div className="section-heading" style={{ marginBottom: 8 }}>
                  <h2 style={{ margin: 0, fontSize: "1.02rem" }}>Platform Accounts &amp; Sahayak IDs</h2>
                  <button type="button" className="btn-link-inline" onClick={() => setSection("accounts")}>
                    Open Directory →
                  </button>
                </div>
                <p className="small muted" style={{ margin: 0 }}>
                  {accounts.length} active accounts · {accountStats.google} via Google OAuth
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 8, marginTop: 14 }}>
                  {[
                    ["Doctors", accountStats.doctor, "#0369a1"],
                    ["ASHA", accountStats.asha, "#0b6e5d"],
                    ["Patients", accountStats.patient, "#7c3aed"],
                    ["Admins", accountStats.supervisor, "#b45309"],
                  ].map(([lbl, val, col]) => (
                    <div
                      key={lbl}
                      style={{
                        padding: "10px 8px",
                        borderRadius: 10,
                        background: "var(--surface-subtle)",
                        border: "1px solid var(--border)",
                        textAlign: "center",
                      }}
                    >
                      <div style={{ fontSize: "1.2rem", fontWeight: 800, color: col }}>{val}</div>
                      <div className="small muted" style={{ fontSize: "0.72rem" }}>{lbl}</div>
                    </div>
                  ))}
                </div>
              </section>
            </div>

            {/* Live Operations Preview Row */}
            <div className="adm-grid-2">
              <section className="card">
                <div className="section-heading" style={{ marginBottom: 12 }}>
                  <h2 style={{ margin: 0, fontSize: "1.02rem" }}>Urgent Escalation Alerts</h2>
                  <button type="button" className="btn-link-inline" onClick={() => setSection("alerts")}>
                    All Alerts ({openCount}) →
                  </button>
                </div>
                {alerts.filter((a) => !a.action_taken).slice(0, 4).length === 0 ? (
                  <p className="small muted" style={{ margin: 0 }}>No open escalation alerts.</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {alerts.filter((a) => !a.action_taken).slice(0, 4).map((a) => (
                      <div
                        key={a.id}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 10,
                          border: "1px solid var(--border)",
                          borderLeft: "4px solid var(--color-red)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 10,
                        }}
                      >
                        <div>
                          <strong style={{ fontSize: "0.92rem" }}>{a.patient_name}</strong>
                          <div className="small muted">{a.village || "—"} · {elapsed(a.elapsed_minutes)}</div>
                        </div>
                        <RiskBadge level="red" language={language} />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              <section className="card">
                <div className="section-heading" style={{ marginBottom: 12 }}>
                  <h2 style={{ margin: 0, fontSize: "1.02rem" }}>Recent Contact Messages / Mail</h2>
                  <button type="button" className="btn-link-inline" onClick={() => setSection("messages")}>
                    Open Inbox ({openMsgCount}) →
                  </button>
                </div>
                {messages.slice(0, 4).length === 0 ? (
                  <p className="small muted" style={{ margin: 0 }}>{t("adminNoMessages")}</p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    {messages.slice(0, 4).map((m) => (
                      <div
                        key={m.id}
                        style={{
                          padding: "10px 12px",
                          borderRadius: 10,
                          border: "1px solid var(--border)",
                          borderLeft: `4px solid ${m.status === "resolved" ? "var(--color-green)" : "#0284c7"}`,
                        }}
                      >
                        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <strong style={{ fontSize: "0.9rem" }}>{m.subject}</strong>
                          <span className={`status-tag ${m.status === "resolved" ? "green" : "warn"}`}>
                            {m.status === "resolved" ? t("resolved") : t("open")}
                          </span>
                        </div>
                        <div className="small muted" style={{ marginTop: 2 }}>
                          {m.sender_name} ({m.sender_role}) · {m.sahayak_id}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          </>
        )}

        {/* ── Alerts ── */}
        {section === "alerts" && (
          <section>
            <div className="filter-bar" style={{ flexWrap: "wrap" }}>
              <div className="search-box" style={{ flex: "1 1 180px", minWidth: 180 }}>
                <IconSearch size={15} />
                <input
                  className="search-input"
                  placeholder={t("searchPlaceholder")}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>

              <select
                className="input-clinical"
                style={{ width: "auto", minWidth: 140, minHeight: 44 }}
                value={villageFilter}
                onChange={(e) => setVillageFilter(e.target.value)}
                aria-label={t("village")}
              >
                <option value="all">{t("allVillages")}</option>
                {(team.villages || []).map((v) => (
                  <option key={v} value={v}>{v}</option>
                ))}
              </select>

              {[
                ["open", `${t("open")} (${openCount})`],
                ["done", `${t("resolved")} (${alerts.length - openCount})`],
                ["all",  `${t("filterAll")} (${alerts.length})`],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-chip${filter === key ? " active" : ""}`}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>

            {filteredAlerts.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon">✓</div>
                <h3>{t("noRiskFlags")}</h3>
              </div>
            ) : (
              <div className="patient-list">
                {filteredAlerts.map((a) => {
                  const isSos = a.severity === "sos" || a.source === "sos";
                  return (
                    <article
                      key={a.id}
                      className={`alert-card level-${a.action_taken ? "green" : "red"}${a.action_taken ? " action-taken" : ""}${isSos ? " level-red" : ""}`}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                          <strong style={{ fontSize: "1.02rem" }}>{a.patient_name}</strong>
                          {isSos && (
                            <span className="status-tag red">
                              <IconShieldAlert size={11} /> SOS
                            </span>
                          )}
                          {a.overdue && !a.action_taken && (
                            <span className="status-tag red">{t("overdue")}</span>
                          )}
                          {a.action_taken
                            ? <span className="status-tag green">{t("actionTaken")}</span>
                            : <RiskBadge level="red" language={language} />
                          }
                        </div>

                        <div className="patient-meta" style={{ marginTop: 6 }}>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <IconMapPin size={12} /> {a.village || "—"}
                          </span>
                          {a.elapsed_minutes != null && <><span>·</span><span>{elapsed(a.elapsed_minutes)}</span></>}
                          {a.created_at && (
                            <><span>·</span>
                            <span>{new Date(a.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</span></>
                          )}
                        </div>

                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
                          {(a.reason_codes || []).map((code) => (
                            <span key={code} className={`status-tag${a.action_taken ? "" : " red"}`}>
                              {t(`sym_${code}`) !== `sym_${code}` ? t(`sym_${code}`) : code}
                            </span>
                          ))}
                        </div>

                        {a.action_note && (
                          <div className="small muted" style={{ marginTop: 6 }}>
                            <strong>{t("actionNote")}:</strong> {a.action_note}
                          </div>
                        )}
                      </div>

                      {!a.action_taken && (
                        <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 200, flexShrink: 0 }}>
                          <input
                            className="input-clinical"
                            placeholder={t("actionNotePlaceholder")}
                            value={actionNotes[a.id] || ""}
                            onChange={(e) => setActionNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                          />
                          <button type="button" className="btn" onClick={() => act(a.id)}>
                            <IconCheck size={15} /> {t("markAction")}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ── Contact Messages / Inbox ── */}
        {section === "messages" && (
          <section className="card">
            <div className="section-heading" style={{ marginBottom: 16 }}>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <IconMail size={20} /> {t("adminInboxTitle")} ({openMsgCount} {t("open")})
              </h2>
              <div className="chip-row">
                {[["open", t("open")], ["resolved", t("resolved")], ["all", t("filterAll")]].map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    className={`filter-chip${msgFilter === k ? " active" : ""}`}
                    onClick={() => setMsgFilter(k)}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            <div className="chip-row" style={{ marginBottom: 16 }}>
              {[
                ["all", t("filterAll")],
                ["doctor", t("roleDoctor")],
                ["asha", t("roleAshaOnly")],
                ["patient", t("rolePatient")],
              ].map(([rk, rl]) => (
                <button
                  key={rk}
                  type="button"
                  className={`filter-chip${msgRoleFilter === rk ? " active" : ""}`}
                  onClick={() => setMsgRoleFilter(rk)}
                >
                  {rl}
                </button>
              ))}
            </div>

            {filteredMessages.length === 0 ? (
              <div className="empty-state">
                <div className="empty-state-icon"><IconMail size={24} /></div>
                <p className="muted" style={{ margin: 0 }}>{t("adminNoMessages")}</p>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {filteredMessages.map((m) => {
                  const isResolved = m.status === "resolved";
                  const roleTagColor =
                    m.sender_role === "doctor" ? "#0369a1"
                    : m.sender_role === "asha" ? "#0b6e5d"
                    : "#7c3aed";
                  return (
                    <article
                      key={m.id}
                      className={`alert-card${isResolved ? " action-taken" : ""}`}
                      style={{
                        flexDirection: "column",
                        gap: 10,
                        borderLeftColor: isResolved ? "var(--color-green)" : m.priority === "urgent" ? "var(--color-red)" : roleTagColor,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 10, flexWrap: "wrap", width: "100%" }}>
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 4 }}>
                            <strong style={{ fontSize: "1.02rem" }}>{m.subject}</strong>
                            <span
                              className="status-tag"
                              style={{ background: `${roleTagColor}18`, color: roleTagColor, borderColor: `${roleTagColor}44`, textTransform: "capitalize" }}
                            >
                              {m.sender_role}
                            </span>
                            {m.sahayak_id && (
                              <span className="sahayak-id-tag" style={{ marginTop: 0 }}>{m.sahayak_id}</span>
                            )}
                            {m.priority === "urgent" && (
                              <span className="status-tag urgent">{t("contactPriorityUrgent")}</span>
                            )}
                          </div>
                          <div className="small muted">
                            <strong>{m.sender_name}</strong>
                            {m.sender_email ? (
                              <> · <a href={`mailto:${m.sender_email}`}>{m.sender_email}</a></>
                            ) : null}
                            {m.sender_phone ? ` · ${m.sender_phone}` : ""}
                            {" · "}
                            {new Date(m.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                          </div>
                        </div>
                        <span className={`status-tag ${isResolved ? "green" : "warn"}`}>
                          {isResolved ? t("resolved") : t("open")}
                        </span>
                      </div>

                      <p style={{ margin: 0, whiteSpace: "pre-wrap", fontSize: "0.94rem", color: "var(--ink-secondary)", lineHeight: 1.55 }}>
                        {m.message}
                      </p>

                      {isResolved ? (
                        m.admin_reply && (
                          <div
                            style={{
                              width: "100%",
                              padding: "10px 12px",
                              borderRadius: 8,
                              background: "var(--color-green-bg)",
                              border: "1px solid var(--color-green-border)",
                              color: "var(--color-green-text)",
                              fontSize: "0.85rem",
                            }}
                          >
                            <strong>{t("contactAdminReplyLabel")}:</strong> {m.admin_reply}
                          </div>
                        )
                      ) : (
                        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", width: "100%", marginTop: 4 }}>
                          <input
                            className="input-clinical"
                            style={{ flex: 1, minWidth: 220, minHeight: 40 }}
                            value={msgReplies[m.id] || ""}
                            onChange={(e) => setMsgReplies((prev) => ({ ...prev, [m.id]: e.target.value }))}
                            placeholder={t("adminReplyPlaceholder")}
                          />
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => handleResolveMsg(m.id)}
                          >
                            <IconCheck size={14} /> {t("adminReplyResolveBtn")}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ── Registered Accounts & Sahayak IDs Directory ── */}
        {section === "accounts" && (
          <section className="card">
            <div className="section-heading" style={{ marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: "0 0 4px" }}>{t("adminAccountsTitle")} ({filteredAccounts.length})</h2>
                <p className="small muted" style={{ margin: 0 }}>{t("adminAccountsSubtitle")}</p>
              </div>
            </div>

            <div className="filter-bar" style={{ marginBottom: 16 }}>
              <div className="search-box" style={{ flex: 1, minWidth: 220 }}>
                <IconSearch size={16} />
                <input
                  className="input-clinical search-input"
                  value={acctQuery}
                  onChange={(e) => setAcctQuery(e.target.value)}
                  placeholder={t("adminAccountsSearchPlaceholder")}
                />
              </div>
              <div className="chip-row">
                {[
                  ["all", t("filterAll")],
                  ["doctor", t("roleDoctor")],
                  ["asha", t("roleAshaOnly")],
                  ["patient", t("rolePatient")],
                  ["supervisor", t("roleAdmin")],
                ].map(([rk, rl]) => (
                  <button
                    key={rk}
                    type="button"
                    className={`filter-chip${acctRoleFilter === rk ? " active" : ""}`}
                    onClick={() => setAcctRoleFilter(rk)}
                  >
                    {rl}
                  </button>
                ))}
              </div>
            </div>

            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("adminColSahayakId")}</th>
                    <th>{t("adminColRole")}</th>
                    <th>{t("adminColName")}</th>
                    <th>{t("adminColEmail")}</th>
                    <th>{t("phoneNum")}</th>
                    <th>{t("adminColAuth")}</th>
                    <th>{t("adminColDetail")}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAccounts.map((a) => {
                    const roleColor =
                      a.role === "doctor" ? "#0369a1"
                      : a.role === "asha" ? "#0b6e5d"
                      : a.role === "supervisor" ? "#b45309"
                      : "#7c3aed";
                    return (
                      <tr key={`${a.role}-${a.sahayak_id}`}>
                        <td>
                          <button
                            type="button"
                            className="sahayak-id-tag"
                            style={{ marginTop: 0, cursor: "pointer" }}
                            title="Copy Sahayak ID"
                            onClick={() => {
                              navigator.clipboard?.writeText(a.sahayak_id);
                              showToast?.(`${a.sahayak_id} copied`);
                            }}
                          >
                            {a.sahayak_id}
                          </button>
                        </td>
                        <td>
                          <span
                            className="status-tag"
                            style={{ background: `${roleColor}18`, color: roleColor, borderColor: `${roleColor}44`, textTransform: "capitalize" }}
                          >
                            {a.role}
                          </span>
                        </td>
                        <td><strong>{a.name}</strong></td>
                        <td>
                          {a.email ? (
                            <a href={`mailto:${a.email}`} style={{ fontWeight: 500 }}>{a.email}</a>
                          ) : (
                            <span className="muted small">—</span>
                          )}
                        </td>
                        <td className="small">{a.phone || "—"}</td>
                        <td>
                          <span className={`status-tag ${a.auth_method === "Google" ? "green" : ""}`}>
                            {a.auth_method}
                          </span>
                        </td>
                        <td className="small muted">{a.detail || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── ASHA Team ── */}
        {section === "team" && (
          <section className="card">
            <div className="section-heading" style={{ marginBottom: 16 }}>
              <h2>{t("ashaTeam")}</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr>
                  <th>{t("workerCol")}</th>
                  <th>{t("sectorCol")}</th>
                  <th>{t("patientsCol")}</th>
                  <th>{t("highRiskPatients")}</th>
                  <th>{t("statusCol")}</th>
                </tr></thead>
                <tbody>
                  {(team.workers || []).map((w) => (
                    <tr key={w.id}>
                      <td>
                        <div style={{ fontWeight: 700 }}>{w.name}</div>
                        <div className="small muted">{w.phone}</div>
                      </td>
                      <td>{w.sector}</td>
                      <td><strong>{w.patients_assigned}</strong></td>
                      <td><span className="status-tag red">{w.high_risk_cases}</span></td>
                      <td><span className="status-tag green">{w.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── Patient Registry ── */}
        {section === "registry" && (
          <section className="card">
            <div className="section-heading" style={{ marginBottom: 16 }}>
              <h2>{t("patientRegistry")} ({patients.length})</h2>
            </div>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead><tr>
                  <th>{t("patientName")}</th>
                  <th>{t("village")}</th>
                  <th>{t("bloodPressure")}</th>
                  <th>{t("nextVisit")}</th>
                  <th>{t("statusCol")}</th>
                  <th></th>
                </tr></thead>
                <tbody>
                  {patients.map((p) => (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong> <span className="small muted">({p.category})</span></td>
                      <td>{p.village || "—"}</td>
                      <td>{p.bp_systolic && p.bp_diastolic ? `${p.bp_systolic}/${p.bp_diastolic}` : "—"}</td>
                      <td>{p.next_visit || "—"}</td>
                      <td><RiskBadge level={p.risk?.level || "green"} language={language} /></td>
                      <td>
                        <div style={{ display: "flex", gap: 6 }}>
                          {onStartVisit && (
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => onStartVisit(p)}>
                              <IconStethoscope size={13} /> {t("startVisit")}
                            </button>
                          )}
                          <button type="button" className="btn btn-danger btn-sm" onClick={() => handleRemovePatient(p.id)}>
                            {t("removeRecord")}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* ── Audit Log ── */}
        {section === "audit" && (
          <section className="card">
            <div className="section-heading" style={{ marginBottom: 16 }}>
              <h2>{t("auditLog")} ({audit.length})</h2>
            </div>
            {audit.length === 0 ? (
              <p className="muted small">{t("noAuditYet")}</p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead><tr>
                    <th>{t("timeCol")}</th>
                    <th>{t("actorCol")}</th>
                    <th>{t("actionCol")}</th>
                    <th>{t("targetCol")}</th>
                  </tr></thead>
                  <tbody>
                    {audit.map((entry) => (
                      <tr key={entry.id}>
                        <td className="small muted">
                          {new Date(entry.timestamp).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                        </td>
                        <td><strong>{entry.actor_id}</strong> <span className="small muted">({entry.actor_role})</span></td>
                        <td><span className="status-tag green">{entry.action}</span></td>
                        <td className="small">{entry.target}{entry.detail ? ` · ${entry.detail}` : ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* ── Clinical Rules ── */}
        {section === "rules" && (
          <section className="card">
            <div className="section-heading" style={{ marginBottom: 16 }}>
              <h2>{t("rulebook")} ({rules.length})</h2>
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {rules.map((r) => (
                <div
                  key={r.id}
                  style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, padding: "12px 0", borderBottom: "1px solid var(--border)" }}
                >
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 4 }}>
                      <code style={{ fontSize: "0.78rem", background: "var(--surface-subtle)", padding: "2px 6px", borderRadius: 4 }}>{r.id}</code>
                      <span style={{ fontWeight: 600 }}>{r.description}</span>
                    </div>
                    <div className="small muted">{r.source} · {r.status}</div>
                  </div>
                  <RiskBadge level={r.level} language={language} />
                </div>
              ))}
            </div>
          </section>
        )}
        </div>
      </div>
    </div>
  );
}
