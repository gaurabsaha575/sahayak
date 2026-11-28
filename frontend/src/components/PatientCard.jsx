import { useT } from "../i18n/translations.js";
import { IconMapPin, IconPhone, IconStethoscope } from "./Icons.jsx";
import RiskBadge from "./RiskBadge.jsx";

// Pure helper — accepts a pre-built `t` function so it can be called from non-component contexts too.
export function formatCategoryDetail(p, t) {
  if (!t) t = (k) => k; // safe no-op fallback
  if (p.category === "pregnant") {
    return p.pregnancy_month ? `${t("catPregnant")} · ${p.pregnancy_month}m` : t("catPregnant");
  }
  if (p.category === "infant") {
    if (p.child_age_days != null) {
      return p.child_age_days < 60
        ? `${t("catInfant")} · ${p.child_age_days}d`
        : `${t("catInfant")} · ${Math.round(p.child_age_days / 30)}m`;
    }
    return t("catInfant");
  }
  if (p.category === "elderly") return p.age ? `${t("catElderly")} · ${p.age}` : t("catElderly");
  return p.age ? `${p.age}` : t("catPatient");
}

function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export default function PatientCard({
  patient,
  language = "en",
  selected = false,
  onSelect,
  onStartVisit,
  onCall,
  showNextVisit = false,
}) {
  const t = useT(language);
  const level = patient.risk?.level || "green";
  const reasons = patient.risk?.reason_codes || [];

  return (
    <article className={`patient-card triage-${level}${selected ? " selected" : ""}`}>
      <div className="patient-card-top">
        <button
          type="button"
          className="patient-card-trigger"
          onClick={() => onSelect?.(patient)}
        >
          <div className={`avatar-circle ${level}`} aria-hidden="true">
            {getInitials(patient.name)}
          </div>
          <div style={{ textAlign: "left", minWidth: 0, flex: 1 }}>
            <h3 className="patient-name">
              {patient.name}
              {patient.age ? (
                <span className="muted small" style={{ fontWeight: 500 }}>
                  {" "}· {patient.age}
                </span>
              ) : null}
            </h3>
            <div className="patient-meta">
              <span style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                <IconMapPin size={13} /> {patient.village || "—"}
              </span>
              <span>·</span>
              <span>{formatCategoryDetail(patient, t)}</span>
            </div>
            {patient.sahayak_id && (
              <div className="sahayak-id-tag">{patient.sahayak_id}</div>
            )}
          </div>
        </button>
        <RiskBadge level={level} language={language} />
      </div>

      {(reasons.length > 0 || patient.vaccine_due || (patient.bp_systolic && patient.bp_diastolic)) && (
        <div className="tag-row">
          {patient.bp_systolic && patient.bp_diastolic && (
            <span className="status-tag">
              BP {patient.bp_systolic}/{patient.bp_diastolic}
            </span>
          )}
          {reasons.map((code) => (
            <span
              key={code}
              className={`status-tag ${level === "red" ? "urgent" : level === "amber" ? "warn" : ""}`}
            >
              {t(`sym_${code}`) !== `sym_${code}` ? t(`sym_${code}`) : code}
            </span>
          ))}
          {patient.vaccine_due && !reasons.includes("vaccine_due") && (
            <span className="status-tag warn">{t("vaccineDue")}</span>
          )}
        </div>
      )}

      <div className="patient-card-actions">
        <span className="muted small">
          {showNextVisit
            ? `${t("nextVisit")}: ${patient.next_visit}`
            : `${t("lastVisit")}: ${patient.last_visit}`}
        </span>
        <div className="quick-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              onCall?.(patient);
            }}
          >
            <IconPhone size={14} /> {t("call")}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={(e) => {
              e.stopPropagation();
              onStartVisit?.(patient);
            }}
          >
            <IconStethoscope size={14} /> {t("startVisit")}
          </button>
        </div>
      </div>
    </article>
  );
}
