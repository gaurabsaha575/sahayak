import { useT } from "../i18n/translations.js";
import { IconMapPin, IconPhone, IconStethoscope } from "./Icons.jsx";
import RiskBadge from "./RiskBadge.jsx";

export function formatCategoryDetail(p, t) {
  if (!t) t = (k) => k;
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

const LEVEL_COLORS = {
  red:   { bg: "#fef2f2", text: "#b91c1c", border: "#fecaca" },
  amber: { bg: "#fffbeb", text: "#92400e", border: "#fde68a" },
  green: { bg: "#f0fdf4", text: "#065f46", border: "#bbf7d0" },
};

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
  const colors = LEVEL_COLORS[level] || LEVEL_COLORS.green;

  return (
    <article className={`pc-card${selected ? " selected" : ""}`} data-level={level}>
      {/* Priority stripe */}
      {level === "red" && <div className="pc-priority-stripe" aria-hidden="true" />}

      <button
        type="button"
        className="pc-trigger"
        onClick={() => onSelect?.(patient)}
      >
        <div className="pc-identity">
          <div
            className="pc-avatar"
            style={{ background: colors.bg, color: colors.text, border: `1.5px solid ${colors.border}` }}
            aria-hidden="true"
          >
            {getInitials(patient.name)}
          </div>
          <div className="pc-info">
            <div className="pc-name-row">
              <span className="pc-name">{patient.name}</span>
              {patient.age && (
                <span className="pc-age">{patient.age}</span>
              )}
              <RiskBadge level={level} language={language} />
            </div>
            <div className="pc-meta">
              <span className="pc-meta-item">
                <IconMapPin size={12} /> {patient.village || "—"}
              </span>
              <span className="pc-meta-sep">·</span>
              <span>{formatCategoryDetail(patient, t)}</span>
            </div>
            {patient.sahayak_id && (
              <span className="pc-sahayak-id">{patient.sahayak_id}</span>
            )}
          </div>
        </div>
      </button>

      {/* Clinical tags */}
      {(reasons.length > 0 || patient.vaccine_due || (patient.bp_systolic && patient.bp_diastolic)) && (
        <div className="pc-tags">
          {patient.bp_systolic && patient.bp_diastolic && (
            <span className="status-tag">BP {patient.bp_systolic}/{patient.bp_diastolic}</span>
          )}
          {reasons.map((code) => (
            <span
              key={code}
              className={`status-tag ${level === "red" ? "red" : level === "amber" ? "amber" : ""}`}
            >
              {t(`sym_${code}`) !== `sym_${code}` ? t(`sym_${code}`) : code}
            </span>
          ))}
          {patient.vaccine_due && !reasons.includes("vaccine_due") && (
            <span className="status-tag amber">{t("vaccineDue")}</span>
          )}
        </div>
      )}

      <div className="pc-footer">
        <span className="pc-visit-label">
          {showNextVisit
            ? `${t("nextVisit")}: ${patient.next_visit || "—"}`
            : `${t("lastVisit")}: ${patient.last_visit || "—"}`}
        </span>
        <div className="pc-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={(e) => { e.stopPropagation(); onCall?.(patient); }}
          >
            <IconPhone size={13} /> {t("call")}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={(e) => { e.stopPropagation(); onStartVisit?.(patient); }}
          >
            <IconStethoscope size={13} /> {t("startVisit")}
          </button>
        </div>
      </div>
    </article>
  );
}
