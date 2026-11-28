import { useState } from "react";
import { login, registerDoctor, requestOtp } from "../api/client.js";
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

const SPECIALTIES = [
  "Obstetrics & Gynecology",
  "Pediatrics & Neonatology",
  "General & Emergency Medicine",
  "Cardiology & Hypertension",
  "Community Medicine",
];

export default function Login({ language, onLanguageChange, onAuthenticated }) {
  const t = useT(language);
  const [role, setRole] = useState("asha"); // "asha" | "doctor" | "supervisor" | "patient"
  const [docMode, setDocMode] = useState("signin"); // "signin" | "register"
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");
  const [showPin, setShowPin] = useState(false);

  // Doctor registration fields
  const [docName, setDocName] = useState("");
  const [docSpecialty, setDocSpecialty] = useState(SPECIALTIES[0]);
  const [docHospital, setDocHospital] = useState("Hosahalli Block PHC");
  const [docPhone, setDocPhone] = useState("");
  const [docPin, setDocPin] = useState("");
  const [registeredDoc, setRegisteredDoc] = useState(null);

  const [otpSent, setOtpSent] = useState(false);
  const [demoOtp, setDemoOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  const switchRole = (r) => {
    setRole(r);
    setPin("");
    setErr("");
    setOtpSent(false);
    setDemoOtp("");
    setRegisteredDoc(null);
  };

  const handleOtp = async () => {
    if (!identifier.trim()) return;
    setErr("");
    setBusy(true);
    try {
      const res = await requestOtp(identifier.trim());
      setOtpSent(true);
      if (res.demo_otp) setDemoOtp(res.demo_otp);
    } catch (e) {
      setErr(e?.message || "Could not send OTP");
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (r) => {
    switchRole(r);
    if (r === "asha") {
      setIdentifier("Anitha Rao");
      setPin("1234");
    } else if (r === "doctor") {
      setDocMode("signin");
      setIdentifier("SHK-D-1001");
      setPin("5678");
    } else if (r === "supervisor") {
      setIdentifier("Dr. Kavitha Nair");
      setPin("9999");
    } else {
      setIdentifier("SHK-P-0001");
      setPin("3101");
    }
  };

  const handleDoctorRegister = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const res = await registerDoctor({
        name: docName.trim(),
        specialty: docSpecialty,
        hospital: docHospital.trim() || "Hosahalli Block PHC",
        phone: docPhone.trim(),
        pin: docPin.trim(),
      });
      setRegisteredDoc(res);
    } catch (e) {
      setErr(e?.message || "Doctor registration failed");
    } finally {
      setBusy(false);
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
    } catch (e) {
      setErr(e?.message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="login-shell">
      <div className="login-card" style={{ maxWidth: 480 }}>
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
            style={{
              background: "var(--color-primary-tint)",
              color: "var(--color-primary)",
              marginBottom: 10,
              display: "inline-flex",
            }}
          >
            {t("loginBadge")}
          </span>
          <h1 style={{ fontSize: "clamp(1.35rem,1.1rem+1vw,1.7rem)", letterSpacing: "-0.025em", margin: "0 0 6px" }}>
            {t("loginTitle")}
          </h1>
          <p className="muted small" style={{ margin: 0 }}>{t("loginSubtitle")}</p>
        </div>

        {/* Language picker */}
        <div role="group" aria-label={t("chooseLang")} style={{ marginBottom: 18 }}>
          <label className="small muted" style={{ marginBottom: 6 }}>{t("chooseLang")}</label>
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

        {/* Role selector (4 roles: ASHA, Doctor, Admin, Patient) */}
        <div style={{ marginBottom: 18 }}>
          <label className="small muted" style={{ marginBottom: 8, display: "block" }}>Sign in as</label>
          <div className="role-grid-4">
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
              className={`role-card${role === "doctor" ? " active" : ""}`}
              onClick={() => switchRole("doctor")}
            >
              <div className="role-icon doctor"><IconStethoscope size={18} /></div>
              <div className="role-title">Doctor</div>
              <div className="role-desc">OPD &amp; Emergency</div>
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

        {/* Doctor Sign In / Register Switcher */}
        {role === "doctor" && (
          <div className="chip-row" style={{ marginBottom: 14 }}>
            <button
              type="button"
              className={`filter-chip${docMode === "signin" ? " active" : ""}`}
              onClick={() => { setDocMode("signin"); setErr(""); setRegisteredDoc(null); }}
            >
              Doctor Sign In
            </button>
            <button
              type="button"
              className={`filter-chip${docMode === "register" ? " active" : ""}`}
              onClick={() => { setDocMode("register"); setErr(""); setRegisteredDoc(null); }}
            >
              + Register &amp; Create Sahayak ID
            </button>
          </div>
        )}

        {/* Doctor Registration Success Card */}
        {role === "doctor" && docMode === "register" && registeredDoc ? (
          <div className="card card-compact" style={{ background: "var(--color-green-bg)", borderColor: "var(--color-green-border)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8, color: "var(--color-green-text)", fontWeight: 700 }}>
              <IconCheck size={18} /> Doctor Registered Successfully
            </div>
            <p className="small" style={{ margin: "0 0 10px" }}>
              Save your <strong>Doctor Sahayak ID</strong> to sign in next time:
            </p>
            <div style={{ padding: "10px 14px", borderRadius: 10, background: "#fff", border: "1px solid var(--border)", marginBottom: 12 }}>
              <div className="vital-label">Your Doctor Sahayak ID</div>
              <div style={{ fontSize: "1.35rem", fontWeight: 800, letterSpacing: "0.04em", color: "var(--color-primary)" }}>
                {registeredDoc.sahayak_id}
              </div>
              <div className="small muted" style={{ marginTop: 4 }}>
                {registeredDoc.user?.name} · {registeredDoc.user?.specialty}
              </div>
            </div>
            <button
              type="button"
              className="btn btn-lg"
              style={{ width: "100%" }}
              onClick={() => onAuthenticated({ ...registeredDoc, language })}
            >
              Enter Doctor Panel
            </button>
          </div>
        ) : role === "doctor" && docMode === "register" ? (
          <form onSubmit={handleDoctorRegister} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div>
              <label htmlFor="doc-reg-name" className="small muted">Doctor Full Name</label>
              <input
                id="doc-reg-name"
                className="input-clinical"
                value={docName}
                onChange={(e) => setDocName(e.target.value)}
                placeholder="Dr. Priya Sharma"
                required
              />
            </div>

            <div>
              <label htmlFor="doc-reg-spec" className="small muted">Medical Specialty</label>
              <select
                id="doc-reg-spec"
                className="input-clinical"
                value={docSpecialty}
                onChange={(e) => setDocSpecialty(e.target.value)}
              >
                {SPECIALTIES.map((sp) => (
                  <option key={sp} value={sp}>{sp}</option>
                ))}
              </select>
            </div>

            <div className="form-row">
              <div>
                <label htmlFor="doc-reg-hosp" className="small muted">Hospital / PHC</label>
                <input
                  id="doc-reg-hosp"
                  className="input-clinical"
                  value={docHospital}
                  onChange={(e) => setDocHospital(e.target.value)}
                  placeholder="Hosahalli Block PHC"
                />
              </div>
              <div>
                <label htmlFor="doc-reg-phone" className="small muted">Phone</label>
                <input
                  id="doc-reg-phone"
                  className="input-clinical"
                  value={docPhone}
                  onChange={(e) => setDocPhone(e.target.value)}
                  placeholder="+91 98450..."
                />
              </div>
            </div>

            <div>
              <label htmlFor="doc-reg-pin" className="small muted">Create Login PIN (4-8 digits)</label>
              <input
                id="doc-reg-pin"
                type="password"
                inputMode="numeric"
                className="input-clinical"
                value={docPin}
                onChange={(e) => setDocPin(e.target.value)}
                placeholder="Choose a 4+ digit PIN"
                required
                minLength={4}
              />
            </div>

            {err && (
              <div className="alert-banner error" role="alert" style={{ marginBottom: 0 }}>
                <span>{err}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-lg"
              disabled={busy || !docName.trim() || docPin.trim().length < 4}
            >
              {busy ? "Creating Sahayak ID..." : "Create Doctor Sahayak ID"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            {role !== "patient" ? (
              <>
                <div>
                  <label htmlFor="login-id" className="small muted">
                    {role === "doctor" ? "Doctor Sahayak ID or Full Name" : t("workerIdLabel")}
                  </label>
                  <input
                    id="login-id"
                    className="input-clinical"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      role === "doctor"
                        ? "SHK-D-1001 or Dr. Meera Iyer"
                        : role === "supervisor"
                        ? "Dr. Kavitha Nair"
                        : "Anitha Rao"
                    }
                    autoComplete="username"
                    required
                  />
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <label htmlFor="login-pin" className="small muted" style={{ marginBottom: 0 }}>{t("pinLabel")}</label>
                    <button type="button" className="btn-link-inline" onClick={() => setShowPin((v) => !v)}>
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
                  {busy
                    ? "Signing in..."
                    : role === "doctor"
                    ? "Enter Doctor Panel"
                    : role === "supervisor"
                    ? t("enterAdmin")
                    : t("enterWorkspace")}
                </button>
              </>
            ) : (
              <>
                <div>
                  <label htmlFor="patient-phone" className="small muted">
                    Patient Sahayak ID, Name, or Mobile
                  </label>
                  <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                    <input
                      id="patient-phone"
                      className="input-clinical"
                      style={{ flex: 1 }}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="SHK-P-0001 or Lakshmi"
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
                  <button type="button" className="filter-chip" onClick={() => fillDemo("doctor")}>
                    Doctor (SHK-D-1001 · 5678)
                  </button>
                  <button type="button" className="filter-chip" onClick={() => fillDemo("supervisor")}>
                    Admin (9999)
                  </button>
                  <button type="button" className="filter-chip" onClick={() => fillDemo("patient")}>
                    Patient (SHK-P-0001 · 3101)
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
