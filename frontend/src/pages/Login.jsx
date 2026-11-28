import { useState } from "react";
import { login, requestOtp } from "../api/client.js";
import {
  BrandLogo,
  IconCheck,
  IconShieldAlert,
  IconStethoscope,
  IconUsers,
} from "../components/Icons.jsx";
import { LANG_NAMES, useT } from "../i18n/translations.js";

const IS_DEMO_MODE = import.meta.env.VITE_DEMO_MODE !== "false";

export default function Login({ language, onLanguageChange, onAuthenticated }) {
  const t = useT(language);
  const [role, setRole] = useState("asha"); // "asha" | "supervisor" | "patient"
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [otpRequested, setOtpRequested] = useState(false);
  const [demoOtpHint, setDemoOtpHint] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const switchRole = (nextRole) => {
    setRole(nextRole);
    setPin("");
    setErr("");
    setOtpRequested(false);
    setDemoOtpHint("");
  };

  const handleRequestOtp = async () => {
    if (!identifier.trim()) {
      setErr(t("patientPhonePlaceholder"));
      return;
    }
    setErr("");
    setBusy(true);
    try {
      const res = await requestOtp(identifier.trim());
      setOtpRequested(true);
      if (res.demo_otp) {
        setDemoOtpHint(res.demo_otp);
      }
    } catch (error) {
      setErr(error?.message || "Could not send OTP");
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (targetRole) => {
    setRole(targetRole);
    setErr("");
    setOtpRequested(false);
    setDemoOtpHint("");
    if (targetRole === "asha") {
      setIdentifier("Anitha Rao");
      setPin("1234");
    } else if (targetRole === "supervisor") {
      setIdentifier("Dr. Kavitha Nair");
      setPin("9999");
    } else {
      setIdentifier("Lakshmi");
      setPin("3101");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await login({
        role,
        identifier: identifier.trim(),
        pin: role === "patient" ? "" : pin.trim(),
        otp: role === "patient" ? pin.trim() : "",
        language,
      });
      onAuthenticated(res);
    } catch (error) {
      setErr(error?.message || "Authentication failed");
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

        {/* Single Language Selector */}
        <div className="chip-row" style={{ marginBottom: 18 }} role="group" aria-label={t("chooseLang")}>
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

        {/* Role Selector (ASHA, Admin/Supervisor, Patient) */}
        <div className="role-grid-3">
          <button
            type="button"
            className={`role-card${role === "asha" ? " active" : ""}`}
            onClick={() => switchRole("asha")}
          >
            <div className="role-icon">
              <IconStethoscope size={19} />
            </div>
            <div className="role-title">{t("roleAshaOnly")}</div>
            <div className="role-desc">{t("roleAshaShort")}</div>
          </button>

          <button
            type="button"
            className={`role-card${role === "supervisor" ? " active" : ""}`}
            onClick={() => switchRole("supervisor")}
          >
            <div className="role-icon admin">
              <IconShieldAlert size={19} />
            </div>
            <div className="role-title">{t("roleAdmin")}</div>
            <div className="role-desc">{t("roleAdminShort")}</div>
          </button>

          <button
            type="button"
            className={`role-card${role === "patient" ? " active" : ""}`}
            onClick={() => switchRole("patient")}
          >
            <div className="role-icon patient">
              <IconUsers size={19} />
            </div>
            <div className="role-title">{t("rolePatient")}</div>
            <div className="role-desc">{t("rolePatientShort")}</div>
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ marginTop: 18, display: "flex", flexDirection: "column", gap: 12 }}>
          {role !== "patient" ? (
            <>
              <div>
                <label className="small muted" htmlFor="worker-id-input">{t("workerIdLabel")}</label>
                <input
                  id="worker-id-input"
                  className="input-clinical"
                  style={{ marginTop: 4 }}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={role === "supervisor" ? "Dr. Kavitha Nair" : "Anitha Rao"}
                  autoComplete="username"
                />
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <label className="small muted" htmlFor="worker-pin-input">{t("pinLabel")}</label>
                  <button
                    type="button"
                    className="btn-link-inline"
                    onClick={() => setShowPin((v) => !v)}
                  >
                    {showPin ? t("hidePin") : t("showPin")}
                  </button>
                </div>
                <input
                  id="worker-pin-input"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  className="input-clinical"
                  style={{ marginTop: 4 }}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder={t("pinPlaceholder")}
                  required
                  autoComplete="current-password"
                />
              </div>

              <button type="submit" className="btn btn-lg" disabled={busy || !pin.trim()}>
                <IconShieldAlert size={17} /> {role === "supervisor" ? t("enterAdmin") : t("enterWorkspace")}
              </button>
            </>
          ) : (
            <>
              <div>
                <label className="small muted" htmlFor="patient-login-query">{t("patientPhoneLabel")}</label>
                <div style={{ display: "flex", gap: 8, marginTop: 4 }}>
                  <input
                    id="patient-login-query"
                    className="input-clinical"
                    style={{ flex: 1 }}
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={t("patientPhonePlaceholder")}
                    required
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={handleRequestOtp}
                    disabled={busy || !identifier.trim()}
                  >
                    {t("sendOtp")}
                  </button>
                </div>
              </div>

              {otpRequested && (
                <div className="alert-banner info" style={{ marginBottom: 0 }}>
                  <span>
                    <IconCheck size={15} /> {t("otpSentMsg")}
                    {demoOtpHint ? ` (Demo OTP: ${demoOtpHint})` : ""}
                  </span>
                </div>
              )}

              <div>
                <label className="small muted" htmlFor="patient-otp-input">{t("otpLabel")}</label>
                <input
                  id="patient-otp-input"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  className="input-clinical"
                  style={{ marginTop: 4 }}
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder={t("otpPlaceholder")}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-lg"
                style={{ background: "var(--indigo-accent)" }}
                disabled={busy || !identifier.trim() || !pin.trim()}
              >
                <IconUsers size={17} /> {t("enterPortal")}
              </button>
            </>
          )}

          {err && (
            <div className="alert-banner error" role="alert" style={{ marginBottom: 0 }}>
              <span>{err}</span>
            </div>
          )}

          {IS_DEMO_MODE && (
            <div className="demo-box">
              <div className="vital-label" style={{ marginBottom: 6 }}>{t("demoQuickFill")}</div>
              <div className="chip-row">
                <button type="button" className="filter-chip" onClick={() => fillDemo("asha")}>
                  ASHA (PIN 1234)
                </button>
                <button type="button" className="filter-chip" onClick={() => fillDemo("supervisor")}>
                  Admin (PIN 9999)
                </button>
                <button type="button" className="filter-chip" onClick={() => fillDemo("patient")}>
                  Lakshmi (3101)
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
