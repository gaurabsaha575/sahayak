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

const IS_DEMO = import.meta.env.VITE_DEMO_MODE !== "false";

const LANG_LIST = Object.entries(LANG_NAMES);

export default function Login({ language, onLanguageChange, onAuthenticated }) {
  const t = useT(language);
  const [role, setRole] = useState("asha");
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const switchRole = (r) => {
    setRole(r); setPin(""); setErr(""); setOtpSent(false); setDemoOtp("");
  };

  const handleOtp = async () => {
    if (!identifier.trim()) return;
    setErr(""); setBusy(true);
    try {
      const res = await requestOtp(identifier.trim());
      setOtpSent(true);
      if (res.demo_otp) setDemoOtp(res.demo_otp);
    } catch (e) { setErr(e?.message || "Could not send OTP"); }
    finally { setBusy(false); }
  };

  const fillDemo = (r) => {
    switchRole(r);
    if (r === "asha")       { setIdentifier("Anitha Rao"); setPin("1234"); }
    else if (r === "supervisor") { setIdentifier("Dr. Kavitha Nair"); setPin("9999"); }
    else                    { setIdentifier("Lakshmi"); setPin("3101"); }
  };

  const handleSubmit = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const res = await login({
        role,
        identifier: identifier.trim(),
        pin:  role === "patient" ? "" : pin.trim(),
        otp:  role === "patient" ? pin.trim() : "",
        language,
      });
      onAuthenticated(res);
    } catch (e) { setErr(e?.message || "Authentication failed"); }
    finally { setBusy(false); }
  };

  return (
    <div className="login-shell">
      <div className="login-card">

        {/* Brand */}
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

        {/* Hero */}
        <div className="login-hero">
          <span
            className="summary-chip"
            style={{ background: "var(--color-primary-tint)", color: "var(--color-primary)", marginBottom: 10, display: "inline-flex" }}
          >
            {t("loginBadge")}
          </span>
          <h1 style={{ fontSize: "clamp(1.4rem,1.1rem+1vw,1.75rem)", letterSpacing: "-0.025em", margin: "0 0 6px" }}>
            {t("loginTitle")}
          </h1>
          <p className="muted small" style={{ margin: 0 }}>{t("loginSubtitle")}</p>
        </div>

        {/* Language picker */}
        <div
          role="group"
          aria-label={t("chooseLang")}
          style={{ marginBottom: 20 }}
        >
          <label className="small muted" style={{ marginBottom: 8 }}>{t("chooseLang")}</label>
          <div className="chip-row">
            {LANG_LIST.map(([code, label]) => (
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
        </div>

        {/* Role selector */}
        <div style={{ marginBottom: 20 }}>
          <label className="small muted" style={{ marginBottom: 8, display: "block" }}>Sign in as</label>
          <div className="role-grid-3">
            <button
              type="button"
              className={`role-card${role === "asha" ? " active" : ""}`}
              onClick={() => switchRole("asha")}
            >
              <div className="role-icon"><IconStethoscope size={18} /></div>
              <div className="role-title">{t("roleAshaOnly")}</div>
              <div className="role-desc">{t("roleAshaShort")}</div>
            </button>

            <button
              type="button"
              className={`role-card${role === "supervisor" ? " active" : ""}`}
              onClick={() => switchRole("supervisor")}
            >
              <div className="role-icon admin"><IconShieldAlert size={18} /></div>
              <div className="role-title">{t("roleAdmin")}</div>
              <div className="role-desc">{t("roleAdminShort")}</div>
            </button>

            <button
              type="button"
              className={`role-card${role === "patient" ? " active" : ""}`}
              onClick={() => switchRole("patient")}
            >
              <div className="role-icon patient"><IconUsers size={18} /></div>
              <div className="role-title">{t("rolePatient")}</div>
              <div className="role-desc">{t("rolePatientShort")}</div>
            </button>
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {role !== "patient" ? (
            <>
              <div>
                <label htmlFor="login-id" className="small muted">{t("workerIdLabel")}</label>
                <input
                  id="login-id"
                  className="input-clinical"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={role === "supervisor" ? "Dr. Kavitha Nair" : "Anitha Rao"}
                  autoComplete="username"
                  required
                />
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                  <label htmlFor="login-pin" className="small muted" style={{ marginBottom: 0 }}>{t("pinLabel")}</label>
                  <button type="button" className="btn-link-inline" onClick={() => setShowPin(v => !v)}>
                    {showPin ? t("hidePin") : t("showPin")}
                  </button>
                </div>
                <input
                  id="login-pin"
                  type={showPin ? "text" : "password"}
                  inputMode="numeric"
                  className="input-clinical"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder={t("pinPlaceholder")}
                  required
                  autoComplete="current-password"
                />
              </div>

              <button
                type="submit"
                className="btn btn-lg"
                disabled={busy || !pin.trim() || !identifier.trim()}
              >
                <IconShieldAlert size={17} />
                {busy ? "Signing in..." : role === "supervisor" ? t("enterAdmin") : t("enterWorkspace")}
              </button>
            </>
          ) : (
            <>
              <div>
                <label htmlFor="patient-phone" className="small muted">{t("patientPhoneLabel")}</label>
                <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                  <input
                    id="patient-phone"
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
                    onClick={handleOtp}
                    disabled={busy || !identifier.trim()}
                    style={{ flexShrink: 0 }}
                  >
                    {t("sendOtp")}
                  </button>
                </div>
              </div>

              {otpSent && (
                <div className="alert-banner info" style={{ marginBottom: 0 }}>
                  <IconCheck size={15} />
                  <span>
                    {t("otpSentMsg")}
                    {demoOtp ? ` — Demo OTP: ${demoOtp}` : ""}
                  </span>
                </div>
              )}

              <div>
                <label htmlFor="patient-otp" className="small muted">{t("otpLabel")}</label>
                <input
                  id="patient-otp"
                  type="password"
                  inputMode="numeric"
                  className="input-clinical"
                  value={pin}
                  onChange={(e) => setPin(e.target.value)}
                  placeholder={t("otpPlaceholder")}
                  required
                />
              </div>

              <button
                type="submit"
                className="btn btn-lg"
                style={{ background: "var(--color-primary-dark)" }}
                disabled={busy || !identifier.trim() || !pin.trim()}
              >
                <IconUsers size={17} />
                {busy ? "Signing in..." : t("enterPortal")}
              </button>
            </>
          )}

          {err && (
            <div className="alert-banner error" role="alert" style={{ marginBottom: 0 }}>
              <span>{err}</span>
            </div>
          )}

          {IS_DEMO && (
            <div className="demo-box">
              <div className="vital-label" style={{ marginBottom: 8 }}>{t("demoQuickFill")}</div>
              <div className="chip-row">
                <button type="button" className="filter-chip" onClick={() => fillDemo("asha")}>
                  ASHA (1234)
                </button>
                <button type="button" className="filter-chip" onClick={() => fillDemo("supervisor")}>
                  Admin (9999)
                </button>
                <button type="button" className="filter-chip" onClick={() => fillDemo("patient")}>
                  Patient (3101)
                </button>
              </div>
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
