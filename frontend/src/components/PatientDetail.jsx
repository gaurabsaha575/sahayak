import { useState } from "react";
import { useT } from "../i18n/translations.js";
import { IconChevronLeft, IconMapPin, IconPhone, IconShieldAlert, IconStethoscope } from "./Icons.jsx";
import { formatCategoryDetail } from "./PatientCard.jsx";
import RiskBadge from "./RiskBadge.jsx";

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
      <div className="empty-state">
        <p style={{ margin: 0, fontWeight: 600 }}>{t("selectPatientPrompt")}</p>
      </div>
    );
  }

  const level = patient.risk?.level || "green";
  const rules = patient.risk?.rules || [];
  const history = patient.visit_history || [];

  return (
    <section className={`detail-card triage-${level}`} aria-label={patient.name}>
      {onBack && (
        <button type="button" className="btn btn-ghost btn-sm mobile-only-back" onClick={onBack}>
          <IconChevronLeft size={15} /> {t("backToList")}
        </button>
      )}

      <div className="detail-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <h2 style={{ margin: 0, fontSize: "1.25rem" }}>{patient.name}</h2>
            {patient.sahayak_id && (
              <span className="sahayak-id-tag">{patient.sahayak_id}</span>
            )}
          </div>
          <div className="patient-meta" style={{ marginTop: 6 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
              <IconMapPin size={14} /> {patient.village || "—"}
            </span>
            <span>·</span>
            <span>{formatCategoryDetail(patient, t)}</span>
            {patient.phone && (
              <>
                <span>·</span>
                <span>{patient.phone}</span>
              </>
            )}
          </div>
        </div>
        <RiskBadge level={level} language={language} />
      </div>

      <div className="vitals-grid">
        <div className="vital-box">
          <div className="vital-label">{t("bloodPressure")}</div>
          <div className="vital-value">
            {patient.bp_systolic && patient.bp_diastolic
              ? `${patient.bp_systolic}/${patient.bp_diastolic} mmHg`
              : t("notRecorded")}
          </div>
        </div>
        <div className="vital-box">
          <div className="vital-label">{t("nextScheduled")}</div>
          <div className="vital-value">{patient.next_visit || "—"}</div>
        </div>
        <div className="vital-box">
          <div className="vital-label">{t("ironAdherence")}</div>
          <div className="vital-value">
            {patient.iron_missed_weeks ? t("missedWeeks", { n: patient.iron_missed_weeks }) : t("onTrack")}
          </div>
        </div>
        <div className="vital-box">
          <div className="vital-label">{t("immunization")}</div>
          <div className="vital-value">{patient.vaccine_due ? t("vaccineDue") : t("upToDate")}</div>
        </div>
      </div>

      <div style={{ marginTop: 10 }}>
        <div className="vital-label">{t("activeRiskFlags")}</div>
        <div className="tag-row" style={{ marginTop: 6 }}>
          {rules.length === 0 && (patient.symptoms || []).length === 0 ? (
            <span className="status-tag">{t("noRiskFlags")}</span>
          ) : (
            <>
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
            </>
          )}
        </div>
      </div>

      <div className="quick-actions" style={{ marginTop: 16, flexWrap: "wrap" }}>
        <button type="button" className="btn" onClick={() => onStartVisit?.(patient)}>
          <IconStethoscope size={16} /> {t("startVisit")}
        </button>
        <button type="button" className="btn btn-secondary" onClick={() => onCall?.(patient)}>
          <IconPhone size={15} /> {t("call")}
        </button>
        {level === "red" && onOpenSos && (
          <button type="button" className="btn btn-danger" onClick={() => onOpenSos(patient)}>
            <IconShieldAlert size={15} /> {t("referSos")}
          </button>
        )}
      </div>

      {patient.last_care_plan && (
        <div style={{ marginTop: 16, padding: "12px 14px", borderRadius: 12, background: "var(--surface-subtle)", border: "1px solid var(--border)" }}>
          <div className="vital-label">{t("latestRx")} ({patient.last_care_plan.date})</div>
          <div className="small" style={{ marginTop: 4, fontWeight: 600 }}>
            {patient.last_care_plan.referral_urgency}
          </div>
          {patient.last_care_plan.protocol_steps?.length > 0 && (
            <ul className="rx-list" style={{ marginTop: 4 }}>
              {patient.last_care_plan.protocol_steps.map((step, idx) => (
                <li key={idx}>{step}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {history.length > 0 && (
        <div style={{ marginTop: 18 }}>
          <div className="vital-label">{t("recentVisits")} ({history.length})</div>
          <div className="timeline">
            {history.slice(0, 4).map((v, idx) => (
              <div className="timeline-item" key={`${v.date}-${idx}`}>
                <div>
                  <strong>{v.date}</strong>
                  {v.bp_systolic && v.bp_diastolic && (
                    <span className="muted"> · BP {v.bp_systolic}/{v.bp_diastolic}</span>
                  )}
                </div>
                <RiskBadge level={v.level} language={language} />
              </div>
            ))}
          </div>
        </div>
      )}

      {onDelete && (
        <div style={{ marginTop: 18, paddingTop: 12, borderTop: "1px solid var(--border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10 }}>
          {!confirmDelete ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setConfirmDelete(true)}>
              {t("removeRecord")}
            </button>
          ) : (
            <div className="quick-actions">
              <button
                type="button"
                className="btn btn-danger btn-sm"
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete(patient.id);
                }}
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
    </section>
  );
}
