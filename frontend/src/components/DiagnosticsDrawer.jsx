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

  const isOnline = Boolean(health);

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-label={t("synced")}>
      <aside className="drawer-panel" onClick={(e) => e.stopPropagation()}>
        <div className="drawer-header">
          <div>
            <h2 className="drawer-title" style={{ margin: 0 }}>{t("synced")}</h2>
            <p className="small muted" style={{ margin: "2px 0 0" }}>
              {isOnline ? "Cloud sync active" : t("offline")}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t("cancel")}>
            <IconX size={18} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {error && (
            <div className="alert-banner warn" style={{ marginBottom: 0 }}>
              <span>{t("offline")} — changes are saved on this device and will sync automatically.</span>
            </div>
          )}

          <div className="card card-compact" style={{ background: "var(--surface-subtle)", boxShadow: "none" }}>
            <div className="diag-row">
              <span className="diag-label">Connection</span>
              <span className="diag-value" style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <span
                  className="sync-dot"
                  style={{ background: isOnline ? "var(--color-green)" : "var(--color-red)" }}
                />
                {isOnline ? "Online" : t("offline")}
              </span>
            </div>
            <div className="diag-row">
              <span className="diag-label">Last synced</span>
              <span className="diag-value">{lastSyncedLabel}</span>
            </div>
            <div className="diag-row">
              <span className="diag-label">Pending records</span>
              <span className="diag-value">
                {pendingSyncCount === 0 ? "All caught up" : `${pendingSyncCount} ${t("pending")}`}
              </span>
            </div>
            {health?.version && (
              <div className="diag-row">
                <span className="diag-label">App version</span>
                <span className="diag-value">v{health.version}</span>
              </div>
            )}
          </div>

          <button type="button" className="btn" style={{ width: "100%" }} onClick={onSyncNow} disabled={syncing}>
            <IconRefresh size={15} /> {syncing ? t("syncing") : "Sync now"}
          </button>

          {rules.length > 0 && (
            <div style={{ marginTop: 4 }}>
              <div className="vital-label" style={{ marginBottom: 8 }}>
                {t("rulebook")} ({rules.length})
              </div>
              <div className="kv-list">
                {rules.map((r) => (
                  <div className="kv-row" key={r.id}>
                    <div style={{ minWidth: 0 }}>
                      <strong style={{ fontSize: "0.82rem" }}>{r.id}</strong>{" "}
                      <span className="small muted">{r.description}</span>
                    </div>
                    <RiskBadge level={r.level} language={language} />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
