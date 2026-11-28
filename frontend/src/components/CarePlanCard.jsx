import { useState } from "react";
import { useT } from "../i18n/translations.js";
import { IconCheck, IconCopy, IconRx, IconStop, IconVolume } from "./Icons.jsx";
import RiskBadge from "./RiskBadge.jsx";

export default function CarePlanCard({
  carePlan,
  voice,
  language = "en",
  customNote = "",
  onCustomNoteChange,
}) {
  const t = useT(language);
  const [copied, setCopied] = useState(false);

  if (!carePlan) {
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

  const level = carePlan.risk_level || "green";

  const copySummary = () => {
    const steps = (carePlan.protocol_steps || []).map((a) => `- ${a}`).join("\n");
    const txt = [
      `SAHAYAK ${t("autoRxTitle")} (${carePlan.date})`,
      `${carePlan.patient_name} | ${t("nextVisit")}: ${carePlan.follow_up_date}`,
      (carePlan.tags || []).join(", "),
      carePlan.referral_urgency,
      steps,
      carePlan.supplements_guidance,
      customNote,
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
              {carePlan.patient_name} · {carePlan.date} · {t("nextVisit")}: {carePlan.follow_up_date}
            </div>
          </div>
        </div>
        <RiskBadge level={level} language={language} />
      </div>

      <div className="tag-row" style={{ marginTop: 10 }}>
        {(carePlan.tags || []).map((tag) => (
          <span key={tag} className={`status-tag ${level === "red" ? "urgent" : level === "amber" ? "warn" : ""}`}>
            {tag}
          </span>
        ))}
        {carePlan.requires_clinician_verification && (
          <span className="status-tag warn">{t("clinicianVerify")}</span>
        )}
      </div>

      <div
        className={`alert-banner ${level === "red" ? "error" : "info"}`}
        style={{ marginTop: 12, marginBottom: 10 }}
      >
        <span>
          <strong>{t("rxPlan")}</strong> {carePlan.referral_urgency}
        </span>
      </div>

      {carePlan.protocol_steps?.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="vital-label">{t("rxActions")}</div>
          <ul className="rx-list">
            {carePlan.protocol_steps.map((act, i) => (
              <li key={i}>{act}</li>
            ))}
          </ul>
        </div>
      )}

      {carePlan.counseling?.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="vital-label">{t("rxCounseling")}</div>
          <ul className="rx-list">
            {carePlan.counseling.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}

      {carePlan.supplements_guidance && (
        <div className="rx-med-card" style={{ marginTop: 12 }}>
          <div className="vital-label">{t("rxMeds")}</div>
          <div className="small" style={{ marginTop: 4, fontWeight: 600 }}>
            {carePlan.supplements_guidance}
          </div>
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
              : voice?.speak(carePlan.spoken_summary, {
                  lang: language,
                  fallbackText: carePlan.spoken_summary,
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

      <div className="rx-disclaimer">{carePlan.disclaimer}</div>
    </section>
  );
}
