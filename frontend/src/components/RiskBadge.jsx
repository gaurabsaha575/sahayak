import { useT } from "../i18n/translations.js";

export default function RiskBadge({ level = "green", language = "en" }) {
  const t = useT(language);
  const safe = level === "red" || level === "amber" ? level : "green";
  const label =
    safe === "red" ? t("redUrgent") : safe === "amber" ? t("amberFollowup") : t("routine");
  return (
    <span className={`risk-badge ${safe}`}>
      <span className="risk-badge-dot" />
      {label}
    </span>
  );
}
