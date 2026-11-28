import { useEffect, useMemo, useState } from "react";
import {
  deletePatient,
  downloadRchCsv,
  getAlerts,
  getAuditLog,
  getPatients,
  getRules,
  getSummary,
  getTeam,
  takeAction,
} from "../api/client.js";
import {
  IconCheck,
  IconMapPin,
  IconSearch,
  IconShieldAlert,
  IconStethoscope,
  IconUsers,
} from "../components/Icons.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import { useT } from "../i18n/translations.js";

function formatElapsed(minutes) {
  if (minutes == null) return "";
  if (minutes < 60) return `${minutes}m ago`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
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
  const [section, setSection] = useState("alerts"); // "alerts" | "team" | "registry" | "audit" | "rules"
  const [alerts, setAlerts] = useState([]);
  const [sum, setSum] = useState(null);
  const [rules, setRules] = useState([]);
  const [team, setTeam] = useState({ workers: [], villages: [] });
  const [audit, setAudit] = useState([]);
  const [patients, setPatients] = useState([]);
  const [filter, setFilter] = useState("open");
  const [villageFilter, setVillageFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [actionNotes, setActionNotes] = useState({});
  const [err, setErr] = useState("");
  const [exporting, setExporting] = useState(false);

  const load = () => {
    setErr("");
    Promise.all([
      getAlerts(),
      getSummary(),
      getRules().catch(() => ({ rules: [] })),
      getTeam().catch(() => ({ workers: [], villages: [] })),
      getAuditLog().catch(() => ({ entries: [] })),
      getPatients().catch(() => []),
    ])
      .then(([a, s, r, tm, au, pts]) => {
        setAlerts(a);
        setSum(s);
        setRules(r.rules || []);
        setTeam(tm);
        setAudit(au.entries || []);
        setPatients(pts || []);
      })
      .catch((e) => setErr(e.message));
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const act = async (id) => {
    const note = (actionNotes[id] || "").trim() || undefined;
    try {
      await takeAction(id, note);
      setActionNotes((prev) => ({ ...prev, [id]: "" }));
      load();
      onDataChanged?.();
      showToast?.(t("actionTaken"));
    } catch (e) {
      if (onAlertActionOfflineFallback) {
        onAlertActionOfflineFallback(id);
        setAlerts((prev) =>
          prev.map((a) => (a.id === id ? { ...a, action_taken: true, action_note: note } : a))
        );
      } else {
        setErr(e.message);
      }
    }
  };

  const handleExport = async () => {
    setExporting(true);
    try {
      await downloadRchCsv();
      showToast?.(t("exportSuccess"));
    } catch (e) {
      setErr(e.message);
    } finally {
      setExporting(false);
    }
  };

  const handleRemovePatient = async (pid) => {
    try {
      await deletePatient(pid);
      load();
      onDataChanged?.();
      showToast?.(t("recordRemoved"));
    } catch (e) {
      setErr(e.message);
    }
  };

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

  const openCount = alerts.filter((a) => !a.action_taken).length;

  return (
    <div>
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

      {err && (
        <div className="alert-banner error">
          <span>{err}</span>
        </div>
      )}

      {sum && (
        <section className="kpi-grid" aria-label={t("supTitle")}>
          <div className="kpi-card teal">
            <div className="kpi-label">{t("totalPatients")}</div>
            <div className="kpi-value">{sum.total_patients ?? patients.length}</div>
          </div>
          <div className="kpi-card teal">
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
                <span className="status-tag urgent" style={{ marginLeft: 8, verticalAlign: "middle" }}>
                  {sum.overdue_alerts} {t("overdue")}
                </span>
              )}
            </div>
          </div>
          <div className="kpi-card amber">
            <div className="kpi-label">{t("vaccinesDue")}</div>
            <div className="kpi-value">{sum.vaccines_due}</div>
          </div>
        </section>
      )}

      {/* Admin Section Switcher */}
      <div className="chip-row" style={{ marginBottom: 18 }} role="tablist" aria-label="Admin sections">
        {[
          ["alerts", `${t("escalationAlerts")} (${openCount})`],
          ["team", `${t("ashaTeam")} (${team.workers?.length || 0})`],
          ["registry", `${t("tabPatients")} (${patients.length})`],
          ["audit", `${t("auditLog")} (${audit.length})`],
          ["rules", `${t("rulebook")} (${rules.length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={section === key}
            className={`filter-chip${section === key ? " active" : ""}`}
            onClick={() => setSection(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {section === "alerts" && (
        <section>
          <div className="filter-bar" style={{ marginBottom: 14 }}>
            <div className="search-box" style={{ flex: 1, minWidth: 200 }}>
              <IconSearch size={16} />
              <input
                className="search-input"
                placeholder={t("searchPlaceholder")}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>

            <select
              className="input-clinical"
              style={{ width: "auto", minWidth: 150 }}
              value={villageFilter}
              onChange={(e) => setVillageFilter(e.target.value)}
              aria-label={t("village")}
            >
              <option value="all">{t("allVillages")}</option>
              {(team.villages || []).map((v) => (
                <option key={v} value={v}>{v}</option>
              ))}
            </select>

            <div className="chip-row">
              {[
                ["open", `${t("open")} (${openCount})`],
                ["done", `${t("resolved")} (${alerts.length - openCount})`],
                ["all", `${t("filterAll")} (${alerts.length})`],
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
          </div>

          {filteredAlerts.length === 0 ? (
            <div className="empty-state">
              <p style={{ margin: 0, fontWeight: 600 }}>{t("noRiskFlags")}</p>
            </div>
          ) : (
            <div className="patient-list">
              {filteredAlerts.map((a) => {
                const isSos = a.severity === "sos" || a.source === "sos";
                return (
                  <article
                    key={a.id}
                    className={`alert-card${a.action_taken ? " resolved" : ""}${isSos ? " sos" : ""}`}
                  >
                    <div style={{ flex: 1, minWidth: 220 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                        <strong style={{ fontSize: "1.02rem" }}>{a.patient_name}</strong>
                        {isSos && (
                          <span className="status-tag urgent">
                            <IconShieldAlert size={12} /> SOS
                          </span>
                        )}
                        {a.overdue && !a.action_taken && (
                          <span className="status-tag urgent">{t("overdue")}</span>
                        )}
                        {a.action_taken ? (
                          <span className="risk-badge green">
                            <span className="risk-badge-dot" /> {t("actionTaken")}
                          </span>
                        ) : (
                          <RiskBadge level="red" language={language} />
                        )}
                      </div>

                      <div className="patient-meta" style={{ marginTop: 5 }}>
                        <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                          <IconMapPin size={13} /> {a.village || "—"}
                        </span>
                        {a.elapsed_minutes != null && (
                          <>
                            <span>·</span>
                            <span>{formatElapsed(a.elapsed_minutes)}</span>
                          </>
                        )}
                        {a.created_at && (
                          <>
                            <span>·</span>
                            <span>{new Date(a.created_at).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}</span>
                          </>
                        )}
                      </div>

                      <div className="tag-row" style={{ marginTop: 8 }}>
                        {(a.reason_codes || []).map((code) => (
                          <span key={code} className={`status-tag ${a.action_taken ? "" : "urgent"}`}>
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
                      <div style={{ display: "flex", flexDirection: "column", gap: 8, minWidth: 220 }}>
                        <input
                          className="input-clinical"
                          placeholder={t("actionNotePlaceholder")}
                          value={actionNotes[a.id] || ""}
                          onChange={(e) => setActionNotes((prev) => ({ ...prev, [a.id]: e.target.value }))}
                        />
                        <button type="button" className="btn" onClick={() => act(a.id)}>
                          <IconCheck size={16} /> {t("markAction")}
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

      {section === "team" && (
        <section className="card">
          <div className="section-heading">
            <h2><IconUsers size={18} /> {t("ashaTeam")}</h2>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("workerCol")}</th>
                  <th>{t("sectorCol")}</th>
                  <th>{t("patientsCol")}</th>
                  <th>{t("highRiskPatients")}</th>
                  <th>{t("visitsMonth")}</th>
                  <th>{t("statusCol")}</th>
                </tr>
              </thead>
              <tbody>
                {(team.workers || []).map((w) => (
                  <tr key={w.id}>
                    <td>
                      <strong>{w.name}</strong>
                      <div className="small muted">{w.phone}</div>
                    </td>
                    <td>{w.sector}</td>
                    <td>{w.patients_assigned}</td>
                    <td><span className="status-tag urgent">{w.high_risk_cases}</span></td>
                    <td>{w.visits_logged}</td>
                    <td><span className="status-tag">{w.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {section === "registry" && (
        <section className="card">
          <div className="section-heading">
            <h2>{t("patientRegistry")} ({patients.length})</h2>
          </div>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{t("patientName")}</th>
                  <th>{t("village")}</th>
                  <th>{t("bloodPressure")}</th>
                  <th>{t("nextVisit")}</th>
                  <th>{t("statusCol")}</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong> <span className="small muted">({p.category})</span></td>
                    <td>{p.village || "—"}</td>
                    <td>{p.bp_systolic && p.bp_diastolic ? `${p.bp_systolic}/${p.bp_diastolic}` : "—"}</td>
                    <td>{p.next_visit || "—"}</td>
                    <td><RiskBadge level={p.risk?.level || "green"} language={language} /></td>
                    <td>
                      <div className="quick-actions">
                        {onStartVisit && (
                          <button type="button" className="btn btn-secondary btn-sm" onClick={() => onStartVisit(p)}>
                            <IconStethoscope size={14} /> {t("startVisit")}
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

      {section === "audit" && (
        <section className="card">
          <div className="section-heading">
            <h2>{t("auditLog")} ({audit.length})</h2>
          </div>
          {audit.length === 0 ? (
            <p className="muted small">{t("noAuditYet")}</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>{t("timeCol")}</th>
                    <th>{t("actorCol")}</th>
                    <th>{t("actionCol")}</th>
                    <th>{t("targetCol")}</th>
                  </tr>
                </thead>
                <tbody>
                  {audit.map((entry) => (
                    <tr key={entry.id}>
                      <td className="small muted">
                        {new Date(entry.timestamp).toLocaleString("en-IN", { dateStyle: "short", timeStyle: "short" })}
                      </td>
                      <td><strong>{entry.actor_id}</strong> <span className="small muted">({entry.actor_role})</span></td>
                      <td><span className="status-tag">{entry.action}</span></td>
                      <td className="small">{entry.target} {entry.detail ? `· ${entry.detail}` : ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {section === "rules" && (
        <section className="card">
          <div className="section-heading">
            <h2>{t("rulebook")} ({rules.length})</h2>
          </div>
          <div className="kv-list">
            {rules.map((r) => (
              <div className="kv-row" key={r.id}>
                <div>
                  <strong>{r.id}</strong> <span>{r.description}</span>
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
