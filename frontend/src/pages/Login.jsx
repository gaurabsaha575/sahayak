import { useEffect, useState } from "react";
import { getPatients, login } from "../api/client.js";
import {
  BrandLogo,
  IconGlobe,
  IconShieldAlert,
  IconStethoscope,
  IconUsers,
} from "../components/Icons.jsx";
import { LANG_NAMES, useT } from "../i18n/translations.js";

export default function Login({ language, onLanguageChange, onAuthenticated }) {
  const t = useT(language);
  const [role, setRole] = useState("asha"); // "asha" | "patient"
  const [staffType, setStaffType] = useState("asha"); // "asha" | "supervisor"
  const [identifier, setIdentifier] = useState("");
  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState("");
  const [patientQuery, setPatientQuery] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    getPatients()
      .then((list) => {
        setPatients(list);
        if (list.length) setSelectedPatientId(list[0].id);
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const targetRole = role === "patient" ? "patient" : staffType;
      const ident =
        role === "patient"
          ? patientQuery.trim() || selectedPatientId
          : identifier.trim();
      const res = await login({
        role: targetRole,
        identifier: ident,
        language,
      });
      onAuthenticated(res);
    } catch (error) {
      // Graceful demo offline login if backend isn't started yet
      if (role === "patient") {
        const match =
          patients.find((p) => p.id === selectedPatientId) || {
            id: "p1",
            name: patientQuery.trim() || "Lakshmi",
            category: "pregnant",
            pregnancy_month: 7,
            village: "Hosahalli",
            risk: { level: "red", reason_codes: ["high_bp", "swelling"], next_visit_days: 1 },
            symptoms: ["high_bp", "swelling"],
            next_visit: new Date().toISOString().slice(0, 10),
          };
        onAuthenticated({
          authenticated: true,
          user: { id: match.id, name: match.name, role: "patient", village: match.village },
          patient: match,
          asha_contact: { name: "Anitha Rao", phone: "+91 98450 10001" },
          language,
        });
      } else {
        onAuthenticated({
          authenticated: true,
          user: {
            id: staffType === "supervisor" ? "sup_kavitha" : "asha_anitha",
            name: identifier.trim() || (staffType === "supervisor" ? "Dr. Kavitha Nair" : "Anitha Rao"),
            role: staffType,
          },
          language,
        });
      }
      if (error?.message && !String(error.message).includes("failed")) {
        setErr(error.message);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card">
        <div className="login-top">
          <div className="brand">
            <div className="brand-mark">
              <BrandLogo size={22} />
            </div>
            <div className="brand-text">
              <span className="brand-title">Sahayak</span>
              <span className="brand-sub">{t("brandSub")}</span>
            </div>
          </div>

          <div className="lang-wrap">
            <IconGlobe size={15} />
            <select
              className="lang-select"
              aria-label={t("chooseLang")}
              value={language}
              onChange={(e) => onLanguageChange(e.target.value)}
            >
              {Object.entries(LANG_NAMES).map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="login-hero">
          <span className="summary-chip green" style={{ background: "var(--teal-tint)", color: "var(--teal)" }}>
            {t("loginBadge")}
          </span>
          <h1 style={{ margin: "10px 0 4px", fontSize: "1.6rem", letterSpacing: "-0.025em" }}>
            {t("loginTitle")}
          </h1>
          <p className="muted" style={{ margin: 0, fontSize: "0.92rem" }}>
            {t("loginSubtitle")}
          </p>
        </div>

        {/* Language Quick Pills so patients can tap their script instantly */}
        <div className="chip-row" style={{ marginBottom: 18 }}>
          {Object.entries(LANG_NAMES).map(([code, label]) => (
            <button
              key={code}
              type="button"
              className={`filter-chip${language === code ? " active" : ""}`}
              onClick={() => onLanguageChange(code)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Role Selector */}
        <div className="role-grid">
          <button
            type="button"
            className={`role-card${role === "asha" ? " active" : ""}`}
            onClick={() => setRole("asha")}
          >
            <div className="role-icon">
              <IconStethoscope size={20} />
            </div>
            <div className="role-title">{t("roleAsha")}</div>
            <div className="role-desc">{t("roleAshaDesc")}</div>
          </button>

          <button
            type="button"
            className={`role-card${role === "patient" ? " active" : ""}`}
            onClick={() => setRole("patient")}
          >
            <div className="role-icon patient">
              <IconUsers size={20} />
            </div>
            <div className="role-title">{t("rolePatient")}</div>
            <div className="role-desc">{t("rolePatientDesc")}</div>
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 12 }}>
          {role === "asha" ? (
            <>
              <div>
                <label className="small muted" htmlFor="staff-role-select">{t("workerLabel")}</label>
                <select
                  id="staff-role-select"
                  className="input-clinical"
                  style={{ marginTop: 4 }}
                  value={staffType}
                  onChange={(e) => setStaffType(e.target.value)}
                >
                  <option value="asha">{t("workerAshaOpt")}</option>
                  <option value="supervisor">{t("workerSupOpt")}</option>
                </select>
              </div>
              <div>
                <label className="small muted" htmlFor="worker-id-input">{t("workerIdLabel")}</label>
                <input
                  id="worker-id-input"
                  className="input-clinical"
                  style={{ marginTop: 4 }}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={t("workerIdPlaceholder")}
                />
              </div>
              <button type="submit" className="btn btn-lg" disabled={busy}>
                <IconShieldAlert size={17} /> {t("enterWorkspace")}
              </button>
            </>
          ) : (
            <>
              {patients.length > 0 && (
                <div>
                  <label className="small muted" htmlFor="patient-login-select">{t("patientSelectLabel")}</label>
                  <select
                    id="patient-login-select"
                    className="input-clinical"
                    style={{ marginTop: 4 }}
                    value={selectedPatientId}
                    onChange={(e) => setSelectedPatientId(e.target.value)}
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.village}) {p.phone ? `· ${p.phone}` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div>
                <label className="small muted" htmlFor="patient-login-query">{t("patientPhoneLabel")}</label>
                <input
                  id="patient-login-query"
                  className="input-clinical"
                  style={{ marginTop: 4 }}
                  value={patientQuery}
                  onChange={(e) => setPatientQuery(e.target.value)}
                  placeholder={t("patientPhonePlaceholder")}
                />
              </div>
              <button type="submit" className="btn btn-lg" style={{ background: "var(--indigo-accent)" }} disabled={busy}>
                <IconUsers size={17} /> {t("enterPortal")}
              </button>
            </>
          )}

          {err && (
            <div className="alert-banner error" style={{ marginBottom: 0 }}>
              <span>{err}</span>
            </div>
          )}

          <div className="small muted" style={{ textAlign: "center", marginTop: 4 }}>
            {t("demoNote")}
          </div>
        </form>
      </div>
    </div>
  );
}
