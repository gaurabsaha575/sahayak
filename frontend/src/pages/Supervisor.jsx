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
  IconCheck,
  IconMail,
  IconMapPin,
  IconSearch,
  IconShieldAlert,
  IconStethoscope,
  IconUsers,
} from "../components/Icons.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import { useT } from "../i18n/translations.js";

function elapsed(minutes) {
  if (minutes == null) return "";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return m ? `${h}h ${m}m ago` : `${h}h ago`;
}

export default function Supervisor({
  language = "en",
  refreshTick,
  onDataChanged,
  onAlertActionOfflineFallback,
  onStartVisit,
  showToast,
}) {
  const t = useT(language);
  const [section, setSection] = useState("alerts");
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

  const openCount = alerts.filter((a) => !a.action_taken).length;
  const openMsgCount = messages.filter((m) => m.status === "open").length;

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

  const SECTIONS = [
    ["alerts",   `${t("escalationAlerts")} (${openCount})`],
    ["messages", `${t("adminInboxTab")} (${openMsgCount})`],
    ["accounts", `${t("adminAccountsTab")} (${accounts.length})`],
    ["team",     `${t("ashaTeam")} (${team.workers?.length || 0})`],
    ["registry", `${t("tabPatients")} (${patients.length})`],
    ["audit",    `${t("auditLog")} (${audit.length})`],
    ["rules",    `${t("rulebook")} (${rules.length})`],
  ];

  return (
    <div>
      {/* Page header */}
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("supTitle")}</h1>
          <p className="page-subtitle">
            {sum ? `${sum.month} · ${t("adminSubtitle")}` : t("adminSubtitle")}
          </p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={handleExport} disabled={exporting}>
          {exporting ? t("syncing") : t("exportCsv")}
        </button>
      </div>

      {err && <div className="alert-banner error"><span>{err}</span></div>}

      {/* KPI row */}
      {sum && (
        <div className="kpi-row" style={{ marginBottom: 24 }}>
          <div className="kpi-card">
            <div className="kpi-label">{t("totalPatients")}</div>
            <div className="kpi-value">{sum.total_patients ?? patients.length}</div>
          </div>
          <div className="kpi-card">
            <div className="kpi-label">{t("visitsMonth")}</div>
            <div className="kpi-value">{sum.total_visits}</div>
          </div>
          <div className="kpi-card red">
            <div className="kpi-label">{t("highRiskPatients")}</div>
            <div className="kpi-value">{sum.high_risk_patients}</div>
          </div>
          <div className="kpi-card red">
            <div className="kpi-label">{t("openAlerts")}</div>
            <div className="kpi-value">
              {sum.open_alerts}
              {sum.overdue_alerts > 0 && (
                <span className="status-tag red" style={{ marginLeft: 8, verticalAlign: "middle", fontSize: "0.65rem" }}>
                  {sum.overdue_alerts} {t("overdue")}
                </span>
              )}
            </div>
          </div>
          <div className="kpi-card amber">
            <div className="kpi-label">{t("vaccinesDue")}</div>
            <div className="kpi-value">{sum.vaccines_due}</div>
          </div>
        </div>
      )}

      {/* Section tabs */}
      <div
        className="chip-row"
        style={{ marginBottom: 20, overflowX: "auto", flexWrap: "nowrap", paddingBottom: 4 }}
        role="tablist"
        aria-label="Admin sections"
      >
        {SECTIONS.map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={section === key}
            className={`filter-chip${section === key ? " active" : ""}`}
            onClick={() => setSection(key)}
            style={{ flexShrink: 0 }}
          >
            {label}
          </button>
        ))}
      </div>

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

      {/* ── ASHA Team ── */}
      {section === "team" && (
        <section className="card">
          <div className="section-heading" style={{ marginBottom: 16 }}>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <IconUsers size={18} /> {t("ashaTeam")}
            </h2>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead><tr>
                <th>{t("workerCol")}</th>
                <th>{t("sectorCol")}</th>
                <th>{t("patientsCol")}</th>
                <th>{t("highRiskPatients")}</th>
                <th>{t("visitsMonth")}</th>
                <th>{t("statusCol")}</th>
              </tr></thead>
              <tbody>
                {(team.workers || []).map((w) => (
                  <tr key={w.id}>
                    <td><strong>{w.name}</strong><div className="small muted">{w.phone}</div></td>
                    <td>{w.sector}</td>
                    <td>{w.patients_assigned}</td>
                    <td><span className="status-tag red">{w.high_risk_cases}</span></td>
                    <td>{w.visits_logged}</td>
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
  );
}
