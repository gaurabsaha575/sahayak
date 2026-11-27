import { useState } from "react";
import { useT } from "../i18n/translations.js";
import { IconCheck, IconCopy, IconRx, IconStop, IconVolume } from "./Icons.jsx";
import RiskBadge from "./RiskBadge.jsx";

export default function PrescriptionCard({
  prescription,
  voice,
  language = "en",
  customNote = "",
  onCustomNoteChange,
}) {
  const t = useT(language);
  const [copied, setCopied] = useState(false);

  if (!prescription) {
    return (
      <div className="empty-state">
        <div style={{ display: "inline-flex", marginBottom: 8 }} className="rx-symbol">
          <IconRx size={20} />
        </div>
        <p style={{ margin: 0, fontWeight: 700 }}>{t("autoRxTitle")}</p>
        <p className="small muted" style={{ marginTop: 6 }}>
          {t("autoRxEmpty")}
        </p>
      </div>
    );
  }

  const level = prescription.risk_level || "green";

  const copySummary = () => {
    const meds = (prescription.medications || [])
      .map((m) => `- ${m.name}: ${m.dosage}, ${m.frequency} (${m.duration})`)
      .join("\n");
    const actions = (prescription.clinical_actions || []).map((a) => `- ${a}`).join("\n");
    const txt = [
      `SAHAYAK Rx (${prescription.date})`,
      `${prescription.patient_name} | ${t("nextVisit")}: ${prescription.follow_up_date}`,
      (prescription.diagnosis_tags || []).join(", "),
      meds,
      actions,
      customNote,
      prescription.referral,
    ]
      .filter(Boolean)
      .join("\n");

    navigator.clipboard?.writeText(txt).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <section className={`rx-sheet triage-${level}`} aria-label={t("autoRxTitle")}>
      <div className="rx-header">
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="rx-symbol">
            <IconRx size={19} />
          </div>
          <div>
            <h3 style={{ margin: 0, fontSize: "1.05rem" }}>{t("autoRxTitle")}</h3>
            <div className="small muted">
              {prescription.patient_name} · {prescription.date} · {t("nextVisit")}: {prescription.follow_up_date}
            </div>
          </div>
        </div>
        <RiskBadge level={level} language={language} />
      </div>

      <div className="tag-row" style={{ marginTop: 10 }}>
        {(prescription.diagnosis_tags || []).map((tag) => (
          <span key={tag} className={`status-tag ${level === "red" ? "urgent" : level === "amber" ? "warn" : ""}`}>
            {tag}
          </span>
        ))}
      </div>

      <div
        className={`alert-banner ${level === "red" ? "error" : "info"}`}
        style={{ marginTop: 12, marginBottom: 10 }}
      >
        <span>
          <strong>{t("rxPlan")}</strong> {prescription.referral}
        </span>
      </div>

      <div>
        <div className="vital-label">{t("rxMeds")} ({prescription.medications?.length || 0})</div>
        {prescription.medications?.length > 0 &&
          prescription.medications.map((m, i) => (
            <div className="rx-med-card" key={`${m.name}-${i}`}>
              <div className="rx-med-title">{m.name}</div>
              <div className="rx-med-meta">
                {[m.dosage, m.frequency, m.duration].filter(Boolean).join(" · ")}
              </div>
              {m.note && <div className="small muted" style={{ marginTop: 3 }}>{m.note}</div>}
            </div>
          ))}
      </div>

      {prescription.clinical_actions?.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div className="vital-label">{t("rxActions")}</div>
          <ul className="rx-list">
            {prescription.clinical_actions.map((act, i) => (
              <li key={i}>{act}</li>
            ))}
          </ul>
        </div>
      )}

      {prescription.counseling?.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="vital-label">{t("rxCounseling")}</div>
          <ul className="rx-list">
            {prescription.counseling.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {onCustomNoteChange && (
        <div style={{ marginTop: 12 }}>
          <label className="vital-label" htmlFor="rx-extra-note">
            {t("rxExtraNote")}
          </label>
          <input
            id="rx-extra-note"
            className="input-clinical"
            style={{ marginTop: 4 }}
            value={customNote}
            onChange={(e) => onCustomNoteChange(e.target.value)}
          />
        </div>
      )}

      <div className="quick-actions no-print" style={{ marginTop: 14, flexWrap: "wrap" }}>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() =>
            voice?.speaking
              ? voice.stop()
              : voice?.speak(prescription.spoken_summary, {
                  lang: language,
                  fallbackText: prescription.spoken_summary,
                })
          }
        >
          {voice?.speaking ? <IconStop size={14} /> : <IconVolume size={15} />}
          {voice?.speaking ? t("stopAudio") : t("readRxAloud")}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={copySummary}>
          {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
          {copied ? t("copiedRx") : t("copyRx")}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
          {t("printRx")}
        </button>
      </div>

      <div className="rx-disclaimer">{prescription.disclaimer}</div>
    </section>
  );
}
