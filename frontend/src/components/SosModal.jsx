import { useEffect, useState } from "react";
import { useT } from "../i18n/translations.js";
import { IconPhone, IconShieldAlert, IconX } from "./Icons.jsx";

export default function SosModal({ open, onClose, language = "en", patients = [], initialPatient = null, onSubmitSos }) {
  const t = useT(language);
  const [patientId, setPatientId] = useState("");
  const [patientName, setPatientName] = useState("");
  const [village, setVillage] = useState("");
  const [helpline, setHelpline] = useState("108");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const quickReasons = [
    t("sym_high_bp") + " + " + t("sym_swelling"),
    t("sym_bleeding"),
    t("sym_reduced_movement"),
    t("sym_fever"),
  ];

  useEffect(() => {
    if (!open) return;
    if (initialPatient) {
      setPatientId(initialPatient.id || "");
      setPatientName(initialPatient.name || "");
      setVillage(initialPatient.village || "");
    } else {
      setPatientId("");
      setPatientName("");
      setVillage("");
    }
    setHelpline("108");
    setReason(quickReasons[0]);
  }, [open, initialPatient]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSelectPatient = (pid) => {
    setPatientId(pid);
    const match = patients.find((p) => p.id === pid);
    if (match) {
      setPatientName(match.name);
      setVillage(match.village || "");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await onSubmitSos({
        patient_id: patientId || null,
        patient_name: patientName,
        village,
        helpline,
        reason,
      });
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop center" onClick={onClose} role="dialog" aria-modal="true" aria-label={t("sosTitle")}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header" style={{ background: "#fff5f5" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--red-text)" }}>
            <IconShieldAlert size={20} />
            <h2>{t("sosTitle")}</h2>
          </div>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={t("cancel")}>
            <IconX size={18} />
          </button>
        </div>

        <form className="panel-body" onSubmit={submit}>
          <div>
            <div className="vital-label" style={{ marginBottom: 8 }}>{t("sosHelplines")}</div>
            <div className="helpline-grid">
              <a className="helpline-btn" href="tel:108">
                <span><IconPhone size={15} /> 108</span>
                <small>Ambulance</small>
              </a>
              <a className="helpline-btn" href="tel:102">
                <span><IconPhone size={15} /> 102</span>
                <small>{t("catPregnant")} / {t("catInfant")}</small>
              </a>
              <a className="helpline-btn" href="tel:104">
                <span><IconPhone size={15} /> 104</span>
                <small>Helpline</small>
              </a>
            </div>
          </div>

          <div style={{ borderTop: "1px solid var(--border)", paddingTop: 12 }}>
            {patients.length > 0 && (
              <>
                <label className="small muted" htmlFor="sos-patient-select">{t("patientSelectLabel")}</label>
                <select
                  id="sos-patient-select"
                  className="input-clinical"
                  style={{ marginTop: 4, marginBottom: 10 }}
                  value={patientId}
                  onChange={(e) => handleSelectPatient(e.target.value)}
                >
                  <option value="">—</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.village})
                    </option>
                  ))}
                </select>
              </>
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
              <div>
                <label className="small muted" htmlFor="sos-name">{t("patientName")}</label>
                <input
                  id="sos-name"
                  className="input-clinical"
                  value={patientName}
                  onChange={(e) => setPatientName(e.target.value)}
                  required={!patientId}
                />
              </div>
              <div>
                <label className="small muted" htmlFor="sos-village">{t("villageWard")}</label>
                <input
                  id="sos-village"
                  className="input-clinical"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                />
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="chip-row" style={{ margin: "6px 0 8px" }}>
                {quickReasons.map((qr) => (
                  <button
                    key={qr}
                    type="button"
                    className={`filter-chip ${reason === qr ? "active" : ""}`}
                    onClick={() => setReason(qr)}
                  >
                    {qr}
                  </button>
                ))}
              </div>
              <input
                className="input-clinical"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                required
              />
            </div>

            <div style={{ marginTop: 10 }}>
              <select
                className="input-clinical"
                value={helpline}
                onChange={(e) => setHelpline(e.target.value)}
              >
                <option value="108">108</option>
                <option value="102">102</option>
                <option value="PHC MO">PHC MO</option>
              </select>
            </div>
          </div>

          <div className="quick-actions" style={{ justifyContent: "flex-end", marginTop: 6 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>{t("cancel")}</button>
            <button type="submit" className="btn-sos" style={{ height: 40, padding: "0 18px" }} disabled={submitting}>
              <IconShieldAlert size={16} /> {t("sosDispatch")}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
