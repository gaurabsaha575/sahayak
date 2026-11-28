import { useEffect, useRef, useState } from "react";
import {
  getAuthConfig,
  googleAuth,
  login,
  registerAccount,
  requestOtp,
} from "../api/client.js";
import {
  IconCheck,
  IconGlobe,
  IconShieldAlert,
  IconStethoscope,
  IconSun,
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

// Static styles only — labels come from t() at render time
const ROLE_STYLES = {
  asha:       { Icon: IconSun,         gradient: "linear-gradient(135deg,#0b6e5d,#0e9079)", glow: "rgba(11,110,93,.35)",   accent: "#0b6e5d" },
  doctor:     { Icon: IconStethoscope, gradient: "linear-gradient(135deg,#0369a1,#0ea5e9)", glow: "rgba(3,105,161,.35)",   accent: "#0369a1" },
  supervisor: { Icon: IconShieldAlert, gradient: "linear-gradient(135deg,#b45309,#d97706)", glow: "rgba(180,83,9,.35)",   accent: "#b45309" },
  patient:    { Icon: IconUsers,       gradient: "linear-gradient(135deg,#7c3aed,#a855f7)", glow: "rgba(124,58,237,.35)", accent: "#7c3aed" },
};
const ROLE_IDS = ["asha", "doctor", "supervisor", "patient"];

// ── Tiny inline SVG icons ─────────────────────────────────────────
const EyeIcon = ({ open }) =>
  open ? (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
      <circle cx="12" cy="12" r="3"/>
    </svg>
  ) : (
    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
      <path d="M17.94 17.94A10.07 10.07 0 0112 20c-7 0-11-8-11-8a18.45 18.45 0 015.06-5.94"/>
      <path d="M9.9 4.24A9.12 9.12 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19"/>
      <line x1="1" y1="1" x2="23" y2="23"/>
    </svg>
  );

const CheckIcon = () => (
  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
    <polyline points="20 6 9 17 4 12"/>
  </svg>
);

const SendIcon = () => (
  <svg width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
    <line x1="22" y1="2" x2="11" y2="13"/>
    <polygon points="22 2 15 22 11 13 2 9 22 2"/>
  </svg>
);

const SpinnerIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"
    style={{ animation: "loginSpin .7s linear infinite" }}>
    <circle cx="12" cy="12" r="10" strokeOpacity=".25"/>
    <path d="M12 2a10 10 0 0110 10" stroke="currentColor"/>
  </svg>
);

// ── Left decorative panel ─────────────────────────────────────────
function HeroPanel({ role, t }) {
  const rs = ROLE_STYLES[role] || ROLE_STYLES.asha;
  const ActiveRoleIcon = rs.Icon;
  const stats = [
    { label: t("statPatients"), value: "12,400+", Icon: IconUsers },
    { label: t("statVillages"), value: "340+",    Icon: IconGlobe },
    { label: t("statAsha"),     value: "280+",    Icon: IconStethoscope },
    { label: t("statResponse"), value: "< 2 min", Icon: IconShieldAlert },
  ];
  return (
    <div className="lp-hero" style={{ background: rs.gradient }}>
      <div className="lp-hero-noise" />
      <div className="lp-hero-content">
        <div className="lp-hero-brand">
          <div className="lp-hero-logo">
            <svg width="28" height="28" viewBox="0 0 64 64" fill="none">
              <path d="M32 10v44M10 32h44" stroke="#fff" strokeWidth="9" strokeLinecap="round"/>
            </svg>
          </div>
          <span className="lp-hero-brand-name">Sahayak</span>
        </div>
        <div className="lp-hero-tagline">
          <div
            style={{
              width: 52, height: 52, borderRadius: 14,
              background: "rgba(255,255,255,0.16)", border: "1px solid rgba(255,255,255,0.28)",
              display: "grid", placeItems: "center", color: "#fff", marginBottom: 4,
            }}
          >
            <ActiveRoleIcon size={26} />
          </div>
          <h2 className="lp-hero-title">{t("heroTitle")}</h2>
          <p className="lp-hero-subtitle">{t("heroSubtitle")}</p>
        </div>
        <div className="lp-hero-stats">
          {stats.map((s) => {
            const StatIcon = s.Icon;
            return (
              <div key={s.label} className="lp-stat">
                <div className="lp-stat-icon" style={{ color: "rgba(255,255,255,0.85)" }}>
                  <StatIcon size={18} />
                </div>
                <div className="lp-stat-val">{s.value}</div>
                <div className="lp-stat-label">{s.label}</div>
              </div>
            );
          })}
        </div>
        <div className="lp-hero-badges">
          <span className="lp-badge">{t("badgeBest")}</span>
          <span className="lp-badge">{t("badgeBharat")}</span>
          <span className="lp-badge">{t("badgeHipaa")}</span>
        </div>
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────
export default function Login({ language, onLanguageChange, onAuthenticated }) {
  const t = useT(language);

  const [authConfig, setAuthConfig] = useState({ demo_mode: IS_DEMO, google_enabled: false, google_client_id: "" });
  const [role, setRole]   = useState("asha");
  const [mode, setMode]   = useState("signin");
  const [showPin,    setShowPin]    = useState(false);
  const [showRegPin, setShowRegPin] = useState(false);

  // signin fields
  const [identifier, setIdentifier] = useState("");
  const [pin,        setPin]        = useState("");

  // registration fields
  const [regName,  setRegName]  = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPin,   setRegPin]   = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [village,  setVillage]  = useState("Hosahalli");
  const [category, setCategory] = useState("pregnant");
  const [specialty, setSpecialty] = useState(SPECIALTIES[0]);
  const [hospital,  setHospital]  = useState("Hosahalli Block PHC");

  // OTP
  const [otpSent, setOtpSent] = useState(false);
  const [otp,     setOtp]     = useState("");
  const [demoOtp, setDemoOtp] = useState("");

  // ui
  const [busy,       setBusy]       = useState(false);
  const [err,        setErr]        = useState("");
  const [registered, setRegistered] = useState(null);
  const [showDemo,   setShowDemo]   = useState(false);

  const googleSignInRef = useRef(null);
  const googleRegRef    = useRef(null);

  useEffect(() => { getAuthConfig().then(setAuthConfig).catch(() => {}); }, []);

  useEffect(() => {
    if (!authConfig?.google_client_id || !window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: authConfig.google_client_id,
      callback: handleGoogleCredential,
    });
    [googleSignInRef, googleRegRef].forEach((ref) => {
      if (ref.current) {
        window.google.accounts.id.renderButton(ref.current, {
          theme: "outline", size: "large", width: "100%",
          text: mode === "register" ? "signup_with" : "signin_with",
        });
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authConfig?.google_client_id, mode, role]);

  const rs = ROLE_STYLES[role] || ROLE_STYLES.asha;

  const roleLabel = {
    asha:       t("roleAshaOnly"),
    doctor:     t("roleDoctor"),
    supervisor: t("roleAdmin"),
    patient:    t("rolePatient"),
  };
  const roleDesc = {
    asha:       t("roleAshaShort"),
    doctor:     t("roleDoctorShort"),
    supervisor: t("roleAdminShort"),
    patient:    t("rolePatientShort"),
  };

  const resetForm = () => {
    setErr(""); setOtpSent(false); setDemoOtp("");
    setOtp(""); setPin(""); setIdentifier(""); setRegistered(null);
  };
  const switchRole = (r) => { setRole(r); resetForm(); };
  const switchMode = (m) => { setMode(m); resetForm(); };

  const handleGoogleCredential = async ({ credential }) => {
    setErr(""); setBusy(true);
    try {
      const res = await googleAuth({
        credential, role, language,
        specialty: role === "doctor" ? specialty : "",
        hospital: ["doctor", "asha", "supervisor"].includes(role) ? hospital : "",
        phone: "", admin_code: role === "supervisor" ? adminCode : "",
      });
      if (res.sahayak_id) {
        setRegistered({ sahayak_id: res.sahayak_id, name: res.user?.name, role, isGoogle: true, _res: res });
      } else onAuthenticated(res);
    } catch (e) { setErr(e?.message || "Google Sign-In failed"); }
    finally { setBusy(false); }
  };

  const handleOtp = async () => {
    if (!identifier.trim()) return;
    setErr(""); setBusy(true);
    try {
      const res = await requestOtp(identifier.trim(), role);
      setOtpSent(true);
      if (res.demo_otp) setDemoOtp(res.demo_otp);
    } catch (e) { setErr(e?.message || "Could not send OTP"); }
    finally { setBusy(false); }
  };

  const handleSignIn = async (e) => {
    e.preventDefault(); setErr(""); setBusy(true);
    try {
      const isPatient = role === "patient";
      const res = await login({
        role, identifier: identifier.trim(),
        pin: isPatient ? "" : pin.trim(),
        otp: isPatient ? (otp.trim() || pin.trim()) : "",
        language,
      });
      onAuthenticated(res);
    } catch (e) { setErr(e?.message || "Authentication failed"); }
    finally { setBusy(false); }
  };

  const handleRegister = async (e) => {
    e.preventDefault(); setErr("");
    if (regPin.length < 4) { setErr(`${t("pinLabel")} — ${t("pinTooShort")}`); return; }
    setBusy(true);
    try {
      const res = await registerAccount({
        role, name: regName.trim(), phone: regPhone.trim(),
        email: regEmail.trim(), pin: regPin.trim(),
        specialty: role === "doctor" ? specialty : "",
        hospital: ["doctor", "asha", "supervisor"].includes(role) ? hospital : "",
        village: role === "patient" ? village : "",
        category: role === "patient" ? category : "",
        age: null, admin_code: role === "supervisor" ? adminCode : "", language,
      });
      setRegistered({ sahayak_id: res.sahayak_id, name: res.user?.name, role, _res: res });
    } catch (e) { setErr(e?.message || "Registration failed"); }
    finally { setBusy(false); }
  };

  const fillDemo = (r) => {
    switchRole(r); setMode("signin"); setShowDemo(false);
    if (r === "asha")            { setIdentifier("Anitha Rao");       setPin("1234"); }
    else if (r === "doctor")     { setIdentifier("SHK-D-1001");       setPin("5678"); }
    else if (r === "supervisor") { setIdentifier("Dr. Kavitha Nair"); setPin("9999"); }
    else { setIdentifier("SHK-P-0001"); setOtpSent(true); setDemoOtp("3101"); setOtp("3101"); }
  };

  const googleEnabled = authConfig?.google_enabled && authConfig?.google_client_id;

  // ── Success screen ────────────────────────────────────────────
  if (registered) {
    return (
      <div className="lp-shell">
        <div className="lp-success">
          <div className="lp-success-ring" style={{ background: rs.gradient }}>
            <CheckIcon />
          </div>
          <h2 className="lp-success-title">
            {registered.isGoogle ? t("googleSignedInTitle") : t("accountCreatedTitle")}
          </h2>
          <p className="lp-success-sub">{t("portalWelcome")}, <strong>{registered.name}</strong></p>
          <div className="lp-id-card" style={{ borderColor: rs.accent }}>
            <div className="lp-id-label">{t("yourSahayakId")}</div>
            <div className="lp-id-value" style={{ color: rs.accent }}>{registered.sahayak_id}</div>
            <p className="lp-id-hint">{t("sahayakIdHint")}</p>
          </div>
          <button className="lp-btn-primary" style={{ background: rs.gradient }}
            onClick={() => onAuthenticated(registered._res)}>
            {t("enterDashboard")}
          </button>
        </div>
      </div>
    );
  }

  // ── Main layout ───────────────────────────────────────────────
  return (
    <div className="lp-shell">
      <div className="lp-layout">

        {/* Left hero panel */}
        <HeroPanel role={role} t={t} />

        {/* Right form panel */}
        <div className="lp-form-panel">

          {/* Language chips */}
          <div className="lp-lang-row" role="group" aria-label={t("chooseLang")}>
            {LANG_LIST.map(([code, label]) => (
              <button key={code} type="button"
                className={`lp-lang-chip${language === code ? " active" : ""}`}
                style={language === code ? { background: rs.accent, borderColor: rs.accent, color: "#fff" } : {}}
                onClick={() => onLanguageChange(code)}>
                {label}
              </button>
            ))}
          </div>

          {/* Mobile brand (hidden on desktop) */}
          <div className="lp-mobile-brand">
            <div className="lp-mobile-logo" style={{ background: rs.gradient }}>
              <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
                <path d="M32 10v44M10 32h44" stroke="#fff" strokeWidth="9" strokeLinecap="round"/>
              </svg>
            </div>
            <span className="lp-mobile-name">Sahayak</span>
          </div>

          {/* Heading */}
          <h1 className="lp-form-title">
            {mode === "register" ? t("registerTitle") : t("loginTitle")}
          </h1>
          <p className="lp-form-sub">
            {mode === "register" ? t("registerSubtitle") : t("loginSubtitle")}
          </p>

          {/* Role selector */}
          <div className="lp-role-grid">
            {ROLE_IDS.map((r) => {
              const s = ROLE_STYLES[r];
              const RoleIco = s.Icon;
              return (
                <button key={r} type="button"
                  className={`lp-role-btn${role === r ? " active" : ""}`}
                  style={role === r ? {
                    background: s.gradient,
                    borderColor: "transparent",
                    boxShadow: `0 6px 20px -4px ${s.glow}`,
                  } : {}}
                  onClick={() => switchRole(r)}>
                  <span className="lp-role-emoji" style={{ display: "inline-flex", marginBottom: 2 }}>
                    <RoleIco size={20} />
                  </span>
                  <span className="lp-role-name">{roleLabel[r]}</span>
                  <span className="lp-role-desc">{roleDesc[r]}</span>
                </button>
              );
            })}
          </div>

          {/* Sign In / Register toggle */}
          <div className="lp-mode-toggle">
            <button type="button" className={`lp-mode-btn${mode === "signin" ? " active" : ""}`}
              style={mode === "signin" ? { background: rs.gradient, color: "#fff", borderColor: "transparent" } : {}}
              onClick={() => switchMode("signin")}>
              {t("signInTab")}
            </button>
            <button type="button" className={`lp-mode-btn${mode === "register" ? " active" : ""}`}
              style={mode === "register" ? { background: rs.gradient, color: "#fff", borderColor: "transparent" } : {}}
              onClick={() => switchMode("register")}>
              + {t("registerTab")}
            </button>
          </div>

          {/* ── SIGN IN FORM ── */}
          {mode === "signin" && (
            <form onSubmit={handleSignIn} className="lp-form">
              {role === "patient" ? (
                <>
                  <div className="lp-field">
                    <label className="lp-label">{t("patientPhoneLabel")}</label>
                    <div className="lp-input-with-btn">
                      <input className="lp-input" value={identifier}
                        onChange={(e) => setIdentifier(e.target.value)}
                        placeholder={t("patientPhonePlaceholder")}
                        autoComplete="username" required />
                      <button type="button" className="lp-inline-btn"
                        style={{ background: rs.gradient }}
                        onClick={handleOtp} disabled={busy || !identifier.trim()}>
                        {busy ? <SpinnerIcon /> : <><SendIcon /> {t("sendOtp")}</>}
                      </button>
                    </div>
                  </div>

                  {otpSent && (
                    <div className="lp-otp-banner">
                      <span className="lp-otp-icon"><IconCheck size={16} /></span>
                      <span>
                        {t("otpSentMsg")}
                        {demoOtp ? <> — <strong>OTP: {demoOtp}</strong></> : ""}
                      </span>
                    </div>
                  )}

                  <div className="lp-field">
                    <label className="lp-label">{t("otpLabel")}</label>
                    <input className="lp-input" type="password" inputMode="numeric"
                      value={otp} onChange={(e) => setOtp(e.target.value)}
                      placeholder={t("otpPlaceholder")} />
                  </div>

                  <button type="submit" className="lp-btn-primary"
                    style={{ background: rs.gradient }}
                    disabled={busy || !identifier.trim() || !otp.trim()}>
                    {busy ? <SpinnerIcon /> : t("enterPortal")}
                  </button>
                </>
              ) : (
                <>
                  <div className="lp-field">
                    <label className="lp-label">{t("workerIdLabel")}</label>
                    <input className="lp-input" value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={
                        role === "doctor"      ? "SHK-D-1001  •  Dr. Meera Iyer"
                        : role === "supervisor"? "Dr. Kavitha Nair  •  SHK-S-1001"
                        : "Anitha Rao  •  SHK-A-1001"}
                      autoComplete="username" required />
                  </div>

                  <div className="lp-field">
                    <div className="lp-label-row">
                      <label className="lp-label" style={{ marginBottom: 0 }}>{t("pinLabel")}</label>
                      <button type="button" className="lp-toggle-vis" onClick={() => setShowPin((v) => !v)}>
                        <EyeIcon open={showPin} /> {showPin ? t("hidePin") : t("showPin")}
                      </button>
                    </div>
                    <input className="lp-input" type={showPin ? "text" : "password"}
                      inputMode="numeric" value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder={t("pinPlaceholder")} required autoComplete="current-password" />
                  </div>

                  <button type="submit" className="lp-btn-primary"
                    style={{ background: rs.gradient }}
                    disabled={busy || !pin.trim() || !identifier.trim()}>
                    {busy ? <SpinnerIcon /> : (
                      role === "doctor" ? t("enterDoctor")
                      : role === "supervisor" ? t("enterAdmin")
                      : t("enterWorkspace")
                    )}
                  </button>
                </>
              )}

              {/* Google Sign-In */}
              {googleEnabled && (
                <div className="lp-divider-wrap">
                  <div className="lp-divider"><span>{t("orContinueWith")}</span></div>
                  <div ref={googleSignInRef} className="lp-google-btn-wrap" />
                </div>
              )}

              {err && <div className="lp-error-banner" style={{ display: "flex", alignItems: "center", gap: 8 }}><IconShieldAlert size={16} /> {err}</div>}

              {/* Demo accounts section */}
              {(IS_DEMO || authConfig?.demo_mode) && (
                <div className="lp-demo-section">
                  <button type="button" className="lp-demo-toggle"
                    onClick={() => setShowDemo((v) => !v)}>
                    {showDemo ? "▲" : "▼"} {t("demoAccounts")}
                  </button>
                  {showDemo && (
                    <div className="lp-demo-grid">
                      {ROLE_IDS.map((r) => {
                        const s = ROLE_STYLES[r];
                        const DemoIco = s.Icon;
                        return (
                          <button key={r} type="button" className="lp-demo-chip"
                            style={{ borderColor: s.accent, color: s.accent }}
                            onClick={() => fillDemo(r)}>
                            <DemoIco size={15} />
                            <span>{roleLabel[r]}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </form>
          )}

          {/* ── REGISTER FORM ── */}
          {mode === "register" && (
            <form onSubmit={handleRegister} className="lp-form">
              <div className="lp-field-row">
                <div className="lp-field">
                  <label className="lp-label">{t("patientName")} *</label>
                  <input className="lp-input" value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder={
                      role === "doctor" ? "Dr. Priya Sharma"
                      : role === "supervisor" ? "Dr. Kavitha Nair"
                      : role === "asha" ? "Anitha Rao" : "Lakshmi Devi"}
                    required minLength={2} />
                </div>
                <div className="lp-field">
                  <label className="lp-label">{t("phoneNum")} *</label>
                  <input className="lp-input" type="tel" inputMode="tel"
                    value={regPhone} onChange={(e) => setRegPhone(e.target.value)}
                    placeholder="+91 98450 00000" required />
                </div>
              </div>

              <div className="lp-field">
                <label className="lp-label">{t("regEmailLabel")}</label>
                <input className="lp-input" type="email" value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="you@example.com" />
              </div>

              {/* Role-specific fields */}
              {role === "doctor" && (
                <div className="lp-field-row">
                  <div className="lp-field">
                    <label className="lp-label">{t("regSpecialtyLabel")}</label>
                    <select className="lp-input" value={specialty}
                      onChange={(e) => setSpecialty(e.target.value)}>
                      {SPECIALTIES.map((sp) => <option key={sp} value={sp}>{sp}</option>)}
                    </select>
                  </div>
                  <div className="lp-field">
                    <label className="lp-label">{t("regHospitalLabel")}</label>
                    <input className="lp-input" value={hospital}
                      onChange={(e) => setHospital(e.target.value)}
                      placeholder="Hosahalli Block PHC" />
                  </div>
                </div>
              )}

              {role === "asha" && (
                <div className="lp-field">
                  <label className="lp-label">{t("regPhcLabel")}</label>
                  <input className="lp-input" value={hospital}
                    onChange={(e) => setHospital(e.target.value)}
                    placeholder="Hosahalli Block PHC" />
                </div>
              )}

              {role === "supervisor" && (
                <>
                  <div className="lp-field">
                    <label className="lp-label">{t("regHospitalLabel")}</label>
                    <input className="lp-input" value={hospital}
                      onChange={(e) => setHospital(e.target.value)}
                      placeholder="Hosahalli Block PHC" />
                  </div>
                  <div className="lp-field">
                    <label className="lp-label">{t("regAdminCodeLabel")}</label>
                    <input className="lp-input" type="password" value={adminCode}
                      onChange={(e) => setAdminCode(e.target.value)}
                      placeholder={t("regAdminCodePlaceholder")} required />
                    <span className="lp-hint">{t("regAdminCodeHint")}</span>
                  </div>
                </>
              )}

              {role === "patient" && (
                <div className="lp-field-row">
                  <div className="lp-field">
                    <label className="lp-label">{t("villageWard")}</label>
                    <input className="lp-input" value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      placeholder="Hosahalli" />
                  </div>
                  <div className="lp-field">
                    <label className="lp-label">{t("category")} *</label>
                    <select className="lp-input" value={category}
                      onChange={(e) => setCategory(e.target.value)}>
                      <option value="pregnant">{t("catPregnant")}</option>
                      <option value="infant">{t("catInfant")}</option>
                      <option value="elderly">{t("catElderly")}</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="lp-field">
                <div className="lp-label-row">
                  <label className="lp-label" style={{ marginBottom: 0 }}>{t("pinLabel")} * (min 4)</label>
                  <button type="button" className="lp-toggle-vis" onClick={() => setShowRegPin((v) => !v)}>
                    <EyeIcon open={showRegPin} /> {showRegPin ? t("hidePin") : t("showPin")}
                  </button>
                </div>
                <input className="lp-input" type={showRegPin ? "text" : "password"}
                  value={regPin} onChange={(e) => setRegPin(e.target.value)}
                  placeholder={t("pinPlaceholder")} required minLength={4} maxLength={32} />
                <div className="lp-pin-strength">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="lp-pin-bar"
                      style={{ background: regPin.length >= i * 2
                        ? (regPin.length >= 8 ? rs.accent : "#d97706")
                        : "var(--border)" }} />
                  ))}
                  <span className="lp-pin-label">
                    {regPin.length === 0 ? ""
                      : regPin.length < 4 ? t("pinTooShort")
                      : regPin.length < 6 ? t("pinFair")
                      : regPin.length < 8 ? t("pinGood")
                      : t("pinStrong")}
                  </span>
                </div>
              </div>

              {googleEnabled && (
                <div className="lp-divider-wrap">
                  <div className="lp-divider"><span>{t("orSignUpWith")}</span></div>
                  <div ref={googleRegRef} className="lp-google-btn-wrap" />
                </div>
              )}

              {err && <div className="lp-error-banner" style={{ display: "flex", alignItems: "center", gap: 8 }}><IconShieldAlert size={16} /> {err}</div>}

              <button type="submit" className="lp-btn-primary"
                style={{ background: rs.gradient }}
                disabled={busy || regName.trim().length < 2 || regPin.length < 4 || !regPhone.trim()}>
                {busy ? <SpinnerIcon /> : t("createAccountBtn", { role: roleLabel[role] })}
              </button>

              <p className="lp-reg-note">{t("regSahayakIdNote")}</p>
            </form>
          )}

          <p className="lp-footer-note">
            {t("termsPrefix")}{" "}
            <a href="#" style={{ color: rs.accent }}>{t("termsOfService")}</a> &amp;{" "}
            <a href="#" style={{ color: rs.accent }}>{t("privacyPolicy")}</a>
          </p>
        </div>
      </div>
    </div>
  );
}
