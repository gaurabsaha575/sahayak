import { useEffect, useMemo, useState } from "react";
import { getAlerts, getRules, getSummary, takeAction } from "../api/client.js";
import { IconCheck, IconMapPin, IconShieldAlert } from "../components/Icons.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import { useT } from "../i18n/translations.js";

export default function Supervisor({
  language = "en",
  refreshTick,
  onDataChanged,
  onAlertActionOfflineFallback,
}) {
  const t = useT(language);
  const [alerts, setAlerts] = useState([]);
  const [sum, setSum] = useState(null);
  const [rules, setRules] = useState([]);
  const [filter, setFilter] = useState("open");
  const [showRules, setShowRules] = useState(false);
  const [err, setErr] = useState("");

  const load = () => {
    setErr("");
    Promise.all([getAlerts(), getSummary(), getRules().catch(() => ({ rules: [] }))])
      .then(([a, s, r]) => {
        setAlerts(a);
        setSum(s);
        setRules(r.rules || []);
      })
      .catch((e) => setErr(e.message));
  };

  useEffect(() => {
    load();
  }, [refreshTick]);

  const act = async (id) => {
    try {
      await takeAction(id);
      load();
      onDataChanged?.();
    } catch (e) {
      if (onAlertActionOfflineFallback) {
        onAlertActionOfflineFallback(id);
        setAlerts((prev) =>
          prev.map((a) => (a.id === id ? { ...a, action_taken: true } : a))
        );
      } else {
        setErr(e.message);
      }
    }
  };

  const filteredAlerts = useMemo(() => {
    if (filter === "open") return alerts.filter((a) => !a.action_taken);
    if (filter === "done") return alerts.filter((a) => a.action_taken);
    return alerts;
  }, [alerts, filter]);

  const openCount = alerts.filter((a) => !a.action_taken).length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("supTitle")}</h1>
          {sum && <p className="page-subtitle">{sum.month}</p>}
        </div>
      </div>

      {err && (
        <div className="alert-banner error">
          <span>{err}</span>
        </div>
      )}

      {sum && (
        <section className="kpi-grid" aria-label={t("supTitle")}>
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
            <div className="kpi-value">{sum.open_alerts}</div>
          </div>
          <div className="kpi-card amber">
            <div className="kpi-label">{t("vaccinesDue")}</div>
            <div className="kpi-value">{sum.vaccines_due}</div>
          </div>
        </section>
      )}

      <section>
        <div className="section-heading" style={{ flexWrap: "wrap" }}>
          <h2>{t("escalationAlerts")} ({filteredAlerts.length})</h2>
          <div className="chip-row">
            <button
              type="button"
              className={`filter-chip${filter === "open" ? " active" : ""}`}
              onClick={() => setFilter("open")}
            >
              {t("open")} ({openCount})
            </button>
            <button
              type="button"
              className={`filter-chip${filter === "done" ? " active" : ""}`}
              onClick={() => setFilter("done")}
            >
              {t("resolved")} ({alerts.length - openCount})
            </button>
            <button
              type="button"
              className={`filter-chip${filter === "all" ? " active" : ""}`}
              onClick={() => setFilter("all")}
            >
              {t("filterAll")} ({alerts.length})
            </button>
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
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                      <strong style={{ fontSize: "1.02rem" }}>{a.patient_name}</strong>
                      {isSos && (
                        <span className="status-tag urgent">
                          <IconShieldAlert size={12} /> SOS
                        </span>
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
                  </div>

                  {!a.action_taken && (
                    <button type="button" className="btn" onClick={() => act(a.id)}>
                      <IconCheck size={16} /> {t("markAction")}
                    </button>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {rules.length > 0 && (
        <section className="card" style={{ marginTop: 20 }}>
          <div className="section-heading" style={{ marginBottom: showRules ? 12 : 0 }}>
            <h2>{t("rulebook")} ({rules.length})</h2>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowRules((v) => !v)}>
              {showRules ? t("hideRules") : t("viewRules")}
            </button>
          </div>
          {showRules && (
            <div className="kv-list">
              {rules.map((r) => (
                <div className="kv-row" key={r.id}>
                  <div>
                    <strong>{r.id}</strong> <span className="small muted">{r.description}</span>
                  </div>
                  <RiskBadge level={r.level} language={language} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
