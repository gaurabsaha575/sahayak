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
      <div className="cp-empty">
        <div className="cp-empty-icon">
          <IconRx size={22} />
        </div>
        <p className="cp-empty-title">{t("autoRxTitle")}</p>
        <p className="cp-empty-sub">{t("autoRxEmpty")}</p>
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
    <section className={`cp-card triage-${level}`} aria-label={t("autoRxTitle")}>
      {/* Header */}
      <div className="cp-header">
        <div className="cp-header-left">
          <div className="cp-rx-icon">
            <IconRx size={18} />
          </div>
          <div>
            <h3 className="cp-title">{t("autoRxTitle")}</h3>
            <div className="cp-meta">
              {carePlan.patient_name && <span>{carePlan.patient_name}</span>}
              {carePlan.date && <><span>·</span><span>{carePlan.date}</span></>}
              {carePlan.follow_up_date && (
                <><span>·</span><span>{t("nextVisit")}: <strong>{carePlan.follow_up_date}</strong></span></>
              )}
            </div>
          </div>
        </div>
        <RiskBadge level={level} language={language} />
      </div>

      {/* Tags row */}
      {(carePlan.tags || []).length > 0 && (
        <div className="cp-tags">
          {(carePlan.tags || []).map((tag) => (
            <span key={tag} className={`status-tag ${level === "red" ? "red" : level === "amber" ? "amber" : ""}`}>
              {tag}
            </span>
          ))}
          {carePlan.requires_clinician_verification && (
            <span className="status-tag amber">{t("clinicianVerify")}</span>
          )}
        </div>
      )}

      {/* Referral Urgency Banner */}
      <div className={`cp-urgency cp-urgency-${level}`}>
        <strong>{t("rxPlan")}</strong>
        <span>{carePlan.referral_urgency}</span>
      </div>

      {/* Protocol Steps */}
      {carePlan.protocol_steps?.length > 0 && (
        <div className="cp-section">
          <div className="cp-section-label">{t("rxActions")}</div>
          <ol className="cp-steps">
            {carePlan.protocol_steps.map((act, i) => (
              <li key={i} className="cp-step">
                <span className="cp-step-num">{i + 1}</span>
                <span>{act}</span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {/* Counseling */}
      {carePlan.counseling?.length > 0 && (
        <div className="cp-section">
          <div className="cp-section-label">{t("rxCounseling")}</div>
          <ul className="cp-bullets">
            {carePlan.counseling.map((c, i) => (
              <li key={i}>
                <span className="cp-bullet-dot" />
                {c}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Supplements */}
      {carePlan.supplements_guidance && (
        <div className="cp-meds-card">
          <div className="cp-section-label">{t("rxMeds")}</div>
          <div className="cp-meds-text">{carePlan.supplements_guidance}</div>
        </div>
      )}

      {/* Custom Note */}
      {onCustomNoteChange && (
        <div className="cp-section">
          <label className="cp-section-label" htmlFor="rx-extra-note">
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

      {/* Actions */}
      <div className="cp-actions no-print">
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
          {voice?.speaking ? <IconStop size={13} /> : <IconVolume size={14} />}
          {voice?.speaking ? t("stopAudio") : t("readRxAloud")}
        </button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={copySummary}>
          {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
          {copied ? t("copiedRx") : t("copyRx")}
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => window.print()}>
          {t("printRx")}
        </button>
      </div>

      {/* Disclaimer */}
      {carePlan.disclaimer && (
        <div className="cp-disclaimer">{carePlan.disclaimer}</div>
      )}
    </section>
  );
}
