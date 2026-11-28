import { useState } from "react";
import { useT } from "../i18n/translations.js";
import {
  IconChevronLeft,
  IconMapPin,
  IconPhone,
  IconShieldAlert,
  IconStethoscope,
} from "./Icons.jsx";
import { formatCategoryDetail } from "./PatientCard.jsx";
import RiskBadge from "./RiskBadge.jsx";

function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

const LEVEL_COLORS = {
  red:   { bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" },
  amber: { bg: "#fffbeb", text: "#92400e", border: "#fde68a" },
  green: { bg: "#f0fdf4", text: "#065f46", border: "#bbf7d0" },
};

export default function PatientDetail({
  patient,
  language = "en",
  onBack,
  onStartVisit,
  onCall,
  onOpenSos,
  onDelete,
}) {
  const t = useT(language);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!patient) {
    return (
      <div className="pd-empty">
        <div className="pd-empty-icon">
          <IconStethoscope size={24} />
        </div>
        <p className="pd-empty-title">{t("selectPatientPrompt")}</p>
        <p className="pd-empty-sub">{t("patientRegistry")}</p>
      </div>
    );
  }

  const level = patient.risk?.level || "green";
  const rules = patient.risk?.rules || [];
  const history = patient.visit_history || [];
  const colors = LEVEL_COLORS[level] || LEVEL_COLORS.green;

  return (
    <article className={`pd-card triage-${level}`} aria-label={patient.name}>
      {/* Mobile back */}
      {onBack && (
        <button type="button" className="pd-back btn btn-ghost btn-sm mobile-only-back" onClick={onBack}>
          <IconChevronLeft size={15} /> {t("backToList")}
        </button>
      )}

      {/* Patient Identity Header */}
      <div className="pd-identity-row">
        <div
          className="pd-avatar"
          style={{ background: colors.bg, color: colors.text, border: `1.5px solid ${colors.border}` }}
          aria-hidden="true"
        >
          {getInitials(patient.name)}
        </div>
        <div className="pd-identity-info">
          <div className="pd-name-row">
            <h2 className="pd-name">{patient.name}</h2>
            {patient.sahayak_id && (
              <span className="pd-sahayak-id">{patient.sahayak_id}</span>
            )}
            <RiskBadge level={level} language={language} />
          </div>
          <div className="pd-meta">
            <span className="pd-meta-item">
              <IconMapPin size={13} /> {patient.village || "—"}
            </span>
            <span className="pd-meta-sep">·</span>
            <span>{formatCategoryDetail(patient, t)}</span>
            {patient.phone && (
              <>
                <span className="pd-meta-sep">·</span>
                <span className="pd-meta-item">
                  <IconPhone size={13} /> {patient.phone}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="pd-actions">
        <button type="button" className="btn" onClick={() => onStartVisit?.(patient)}>
          <IconStethoscope size={15} /> {t("startVisit")}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onCall?.(patient)}>
          <IconPhone size={14} /> {t("call")}
        </button>
        {level === "red" && onOpenSos && (
          <button type="button" className="btn btn-danger" onClick={() => onOpenSos(patient)}>
            <IconShieldAlert size={14} /> {t("referSos")}
          </button>
        )}
      </div>

      {/* Vitals Grid */}
      <div className="pd-section-label">{t("vitalsTitle")}</div>
      <div className="pd-vitals-grid">
        <div className="pd-vital-box">
          <div className="pd-vital-label">{t("bloodPressure")}</div>
          <div className="pd-vital-value">
            {patient.bp_systolic && patient.bp_diastolic
              ? `${patient.bp_systolic}/${patient.bp_diastolic}`
              : "—"}
          </div>
          {patient.bp_systolic && (
            <div className="pd-vital-unit">mmHg</div>
          )}
        </div>
        <div className="pd-vital-box">
          <div className="pd-vital-label">{t("nextScheduled")}</div>
          <div className="pd-vital-value">{patient.next_visit || "—"}</div>
        </div>
        <div className="pd-vital-box">
          <div className="pd-vital-label">{t("ironAdherence")}</div>
          <div className={`pd-vital-value${patient.iron_missed_weeks ? " pd-vital-warn" : ""}`}>
            {patient.iron_missed_weeks ? t("missedWeeks", { n: patient.iron_missed_weeks }) : t("onTrack")}
          </div>
        </div>
        <div className="pd-vital-box">
          <div className="pd-vital-label">{t("immunization")}</div>
          <div className={`pd-vital-value${patient.vaccine_due ? " pd-vital-warn" : ""}`}>
            {patient.vaccine_due ? t("vaccineDue") : t("upToDate")}
          </div>
        </div>
      </div>

      {/* Risk Flags */}
      {(rules.length > 0 || (patient.symptoms || []).length > 0) && (
        <div className="pd-section">
          <div className="pd-section-label">{t("activeRiskFlags")}</div>
          <div className="pd-tags">
            {rules.map((r) => (
              <span key={r} className={`status-tag ${level === "red" ? "urgent" : "warn"}`}>
                {r}
              </span>
            ))}
            {(patient.symptoms || []).map((s) => (
              <span key={s} className="status-tag">
                {t(`sym_${s}`) !== `sym_${s}` ? t(`sym_${s}`) : s}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Last Care Plan */}
      {patient.last_care_plan && (
        <div className="pd-section">
          <div className="pd-section-label">{t("latestRx")} — {patient.last_care_plan.date}</div>
          <div className="pd-care-plan-preview">
            <div className="pd-care-plan-urgency">{patient.last_care_plan.referral_urgency}</div>
            {patient.last_care_plan.protocol_steps?.length > 0 && (
              <ol className="pd-care-plan-steps">
                {patient.last_care_plan.protocol_steps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ol>
            )}
          </div>
        </div>
      )}

      {/* Visit History Timeline */}
      {history.length > 0 && (
        <div className="pd-section">
          <div className="pd-section-label">{t("recentVisits")} ({history.length})</div>
          <div className="pd-timeline">
            {history.slice(0, 5).map((v, idx) => (
              <div className="pd-timeline-item" key={`${v.date}-${idx}`}>
                <div className="pd-timeline-dot" />
                <div className="pd-timeline-body">
                  <div className="pd-timeline-date">{v.date}</div>
                  <div className="pd-timeline-meta">
                    {v.bp_systolic && v.bp_diastolic && (
                      <span>BP {v.bp_systolic}/{v.bp_diastolic}</span>
                    )}
                    <RiskBadge level={v.level} language={language} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Delete */}
      {onDelete && (
        <div className="pd-delete-zone">
          {!confirmDelete ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(true)}>
              {t("removeRecord")}
            </button>
          ) : (
            <div className="pd-confirm-row">
              <span className="pd-confirm-text">{t("confirmRemove")}?</span>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => { setConfirmDelete(false); onDelete(patient.id); }}
              >
                {t("confirmRemove")}
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(false)}>
                {t("cancel")}
              </button>
            </div>
          )}
        </div>
      )}
    </article>
  );
}
