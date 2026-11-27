import { useEffect, useState } from "react";
import { getRules } from "../api/client.js";
import { useT } from "../i18n/translations.js";
import { IconRefresh, IconX } from "./Icons.jsx";
import RiskBadge from "./RiskBadge.jsx";

export default function DiagnosticsDrawer({
  open,
  onClose,
  language = "en",
  health,
  error,
  pendingSyncCount,
  syncing,
  lastSyncedLabel,
  onSyncNow,
}) {
  const t = useT(language);
  const [rules, setRules] = useState([]);

  useEffect(() => {
    if (!open) return;
    getRules()
      .then((d) => setRules(d.rules || []))
      .catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t("diagTitle")}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div>
            <h2>{t("diagTitle")}</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t("cancel")}>
            <IconX size={18} />
          </button>
        </div>

        <div className="panel-body">
          {error && (
            <div className="alert-banner error" style={{ marginBottom: 0 }}>
              <span>{t("offline")}: {error}</span>
            </div>
          )}

          <div className="kv-list">
            <div className="kv-row">
              <span className="muted">Backend</span>
              <strong>{health ? `Backend ${health.status}` : t("offline")}</strong>
            </div>
            <div className="kv-row">
              <span className="muted">Engine</span>
              <strong>Engine: {health?.engine || "rule-based"}</strong>
            </div>
            <div className="kv-row">
              <span className="muted">Storage</span>
              <strong>{health?.storage || "local"}</strong>
            </div>
            <div className="kv-row">
              <span className="muted">Version</span>
              <strong>{health?.version || "—"}</strong>
            </div>
            <div className="kv-row">
              <span className="muted">Sync</span>
              <strong>{lastSyncedLabel} ({pendingSyncCount} {t("pending")})</strong>
            </div>
          </div>

          <button type="button" className="btn" onClick={onSyncNow} disabled={syncing}>
            <IconRefresh size={15} /> {syncing ? t("syncing") : t("synced")}
          </button>

          <div style={{ marginTop: 8 }}>
            <div className="vital-label" style={{ marginBottom: 8 }}>
              {t("rulebook")} ({rules.length || 9})
            </div>
            <div className="kv-list">
              {rules.map((r) => (
                <div className="kv-row" key={r.id} style={{ alignItems: "flex-start" }}>
                  <div>
                    <strong>{r.id}</strong>{" "}
                    <span className="small muted">{r.description}</span>
                  </div>
                  <RiskBadge level={r.level} language={language} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
