import { useEffect } from "react";
import { useT } from "../i18n/translations.js";
import { IconRefresh, IconX } from "./Icons.jsx";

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
              {isOnline ? "Online" : t("offline")}
            </p>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t("cancel")}>
            <IconX size={18} />
          </button>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {error && (
            <div className="alert-banner warn" style={{ marginBottom: 0 }}>
              <span>{t("offline")} — changes are saved on this device.</span>
            </div>
          )}

          <div className="card card-compact" style={{ background: "var(--surface-subtle)", boxShadow: "none" }}>
            <div className="diag-row">
              <span className="diag-label">Last synced</span>
              <span className="diag-value">{lastSyncedLabel}</span>
            </div>
            {pendingSyncCount > 0 && (
              <div className="diag-row">
                <span className="diag-label">{t("pending")}</span>
                <span className="diag-value">{pendingSyncCount}</span>
              </div>
            )}
          </div>

          <button type="button" className="btn" style={{ width: "100%" }} onClick={onSyncNow} disabled={syncing}>
            <IconRefresh size={15} /> {syncing ? t("syncing") : "Sync now"}
          </button>
        </div>
      </aside>
    </div>
  );
}
