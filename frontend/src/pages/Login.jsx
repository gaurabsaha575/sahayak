import { useEffect, useRef, useState } from "react";
import {
  getAuthConfig,
  googleAuth,
  login,
  registerAccount,
  requestOtp,
} from "../api/client.js";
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

const ROLES = [
  {
    id: "asha",
    label: "ASHA Worker",
    desc: "Field Health Worker",
    emoji: "🌿",
    gradient: "linear-gradient(135deg,#0b6e5d,#0e9079)",
    glow: "rgba(11,110,93,.35)",
    accent: "#0b6e5d",
  },
  {
    id: "doctor",
    label: "Doctor",
    desc: "OPD & Emergency",
    emoji: "🩺",
    gradient: "linear-gradient(135deg,#0369a1,#0ea5e9)",
    glow: "rgba(3,105,161,.35)",
    accent: "#0369a1",
  },
  {
    id: "supervisor",
    label: "Admin / PHC",
    desc: "Supervisor & Reports",
    emoji: "🛡️",
    gradient: "linear-gradient(135deg,#b45309,#d97706)",
    glow: "rgba(180,83,9,.35)",
    accent: "#b45309",
  },
  {
    id: "patient",
    label: "Patient",
    desc: "My Health Portal",
    emoji: "❤️",
    gradient: "linear-gradient(135deg,#7c3aed,#a855f7)",
    glow: "rgba(124,58,237,.35)",
    accent: "#7c3aed",
  },
];

// ── Tiny Icon SVGs (inline, no dep) ──────────────────────────────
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
function HeroPanel({ role }) {
  const r = ROLES.find(x => x.id === role) || ROLES[0];
  const stats = [
    { label: "Patients Served", value: "12,400+", icon: "👥" },
    { label: "Villages Covered", value: "340+", icon: "🏘️" },
    { label: "ASHA Workers", value: "280+", icon: "💚" },
    { label: "Avg Response", value: "< 2 min", icon: "⚡" },
  ];
  return (
    <div className="lp-hero" style={{ background: r.gradient }}>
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
          <span className="lp-hero-emoji">{r.emoji}</span>
          <h2 className="lp-hero-title">
            Voice-first clinical assistant for India's frontline health workers
          </h2>
          <p className="lp-hero-subtitle">
            AI-powered care plans · Real-time alerts · Multilingual support
          </p>
        </div>
        <div className="lp-hero-stats">
          {stats.map(s => (
            <div key={s.label} className="lp-stat">
              <div className="lp-stat-icon">{s.icon}</div>
              <div className="lp-stat-val">{s.value}</div>
              <div className="lp-stat-label">{s.label}</div>
            </div>
          ))}
        </div>
        <div className="lp-hero-badges">
          <span className="lp-badge">🏆 Best Health-Tech 2025</span>
          <span className="lp-badge">🇮🇳 Made for Bharat</span>
          <span className="lp-badge">🔒 HIPAA-Aligned</span>
        </div>
      </div>
    </div>
  );
}

// ── Main export ───────────────────────────────────────────────────
export default function Login({ language, onLanguageChange, onAuthenticated }) {
  const t = useT(language);

  const [authConfig, setAuthConfig] = useState({ demo_mode: IS_DEMO, google_enabled: false, google_client_id: "" });
  const [role, setRole] = useState("asha");
  const [mode, setMode] = useState("signin");
  const [showPin, setShowPin] = useState(false);
  const [showRegPin, setShowRegPin] = useState(false);

  // signin fields
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");

  // registration fields
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPin, setRegPin] = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [village, setVillage] = useState("Hosahalli");
  const [category, setCategory] = useState("pregnant");
  const [specialty, setSpecialty] = useState(SPECIALTIES[0]);
  const [hospital, setHospital] = useState("Hosahalli Block PHC");

  // OTP
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState("");

  // ui state
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [registered, setRegistered] = useState(null);
  const [showDemo, setShowDemo] = useState(false);

  const googleSignInRef = useRef(null);
  const googleRegRef = useRef(null);

  useEffect(() => {
    getAuthConfig().then(setAuthConfig).catch(() => {});
  }, []);

  useEffect(() => {
    if (!authConfig?.google_client_id || !window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: authConfig.google_client_id,
      callback: handleGoogleCredential,
    });
    [googleSignInRef, googleRegRef].forEach(ref => {
      if (ref.current) {
        window.google.accounts.id.renderButton(ref.current, {
          theme: "outline", size: "large", width: "100%",
          text: mode === "register" ? "signup_with" : "signin_with",
        });
      }
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authConfig?.google_client_id, mode, role]);

  const activeRole = ROLES.find(r => r.id === role) || ROLES[0];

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
        hospital: ["doctor","asha","supervisor"].includes(role) ? hospital : "",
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
    if (regPin.length < 4) { setErr("PIN must be at least 4 characters"); return; }
    setBusy(true);
    try {
      const res = await registerAccount({
        role, name: regName.trim(), phone: regPhone.trim(),
        email: regEmail.trim(), pin: regPin.trim(),
        specialty: role === "doctor" ? specialty : "",
        hospital: ["doctor","asha","supervisor"].includes(role) ? hospital : "",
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
    if (r === "asha")       { setIdentifier("Anitha Rao"); setPin("1234"); }
    else if (r === "doctor") { setIdentifier("SHK-D-1001"); setPin("5678"); }
    else if (r === "supervisor") { setIdentifier("Dr. Kavitha Nair"); setPin("9999"); }
    else { setIdentifier("SHK-P-0001"); setOtpSent(true); setDemoOtp("3101"); setOtp("3101"); }
  };

  const googleEnabled = authConfig?.google_enabled && authConfig?.google_client_id;

  // ── Success screen ────────────────────────────────────────────
  if (registered) {
    return (
      <div className="lp-shell">
        <div className="lp-success">
          <div className="lp-success-ring" style={{ background: activeRole.gradient }}>
            <CheckIcon />
          </div>
          <h2 className="lp-success-title">
            {registered.isGoogle ? "Signed in with Google!" : "Account Created! 🎉"}
          </h2>
          <p className="lp-success-sub">Welcome, <strong>{registered.name}</strong></p>
          <div className="lp-id-card" style={{ borderColor: activeRole.accent }}>
            <div className="lp-id-label">Your Sahayak ID</div>
            <div className="lp-id-value" style={{ color: activeRole.accent }}>
              {registered.sahayak_id}
            </div>
            <p className="lp-id-hint">📌 Screenshot or write this down — use it to sign in anytime</p>
          </div>
          <button className="lp-btn-primary" style={{ background: activeRole.gradient }}
            onClick={() => onAuthenticated(registered._res)}>
            Enter Dashboard →
          </button>
        </div>
      </div>
    );
  }

  // ── Main layout ───────────────────────────────────────────────
  return (
    <div className="lp-shell">
      <div className="lp-layout">
        {/* Left panel — decorative hero */}
        <HeroPanel role={role} />

        {/* Right panel — auth form */}
        <div className="lp-form-panel">
          {/* Language chips */}
          <div className="lp-lang-row">
            {LANG_LIST.map(([code, label]) => (
              <button key={code} type="button"
                className={`lp-lang-chip${language === code ? " active" : ""}`}
                style={language === code ? { background: activeRole.accent, borderColor: activeRole.accent, color:"#fff" } : {}}
                onClick={() => onLanguageChange(code)}>
                {label}
              </button>
            ))}
          </div>

          {/* Mobile brand */}
          <div className="lp-mobile-brand">
            <div className="lp-mobile-logo" style={{ background: activeRole.gradient }}>
              <svg width="20" height="20" viewBox="0 0 64 64" fill="none">
                <path d="M32 10v44M10 32h44" stroke="#fff" strokeWidth="9" strokeLinecap="round"/>
              </svg>
            </div>
            <span className="lp-mobile-name">Sahayak</span>
          </div>

          <h1 className="lp-form-title">
            {mode === "register" ? "Create Your Account" : "Welcome Back"}
          </h1>
          <p className="lp-form-sub">
            {mode === "register"
              ? "Register to get your Sahayak ID and access the platform"
              : "Sign in to continue to your Sahayak dashboard"}
          </p>

          {/* Role selector */}
          <div className="lp-role-grid">
            {ROLES.map(r => (
              <button key={r.id} type="button"
                className={`lp-role-btn${role === r.id ? " active" : ""}`}
                style={role === r.id ? {
                  background: r.gradient,
                  borderColor: "transparent",
                  boxShadow: `0 6px 20px -4px ${r.glow}`,
                } : {}}
                onClick={() => switchRole(r.id)}>
                <span className="lp-role-emoji">{r.emoji}</span>
                <span className="lp-role-name">{r.label}</span>
                <span className="lp-role-desc">{r.desc}</span>
              </button>
            ))}
          </div>

          {/* Sign In / Register toggle */}
          <div className="lp-mode-toggle">
            <button type="button" className={`lp-mode-btn${mode === "signin" ? " active" : ""}`}
              style={mode === "signin" ? { background: activeRole.gradient, color:"#fff", borderColor:"transparent" } : {}}
              onClick={() => switchMode("signin")}>
              Sign In
            </button>
            <button type="button" className={`lp-mode-btn${mode === "register" ? " active" : ""}`}
              style={mode === "register" ? { background: activeRole.gradient, color:"#fff", borderColor:"transparent" } : {}}
              onClick={() => switchMode("register")}>
              Register
            </button>
          </div>

          {/* ── SIGN IN FORM ── */}
          {mode === "signin" && (
            <form onSubmit={handleSignIn} className="lp-form">
              {role === "patient" ? (
                <>
                  <div className="lp-field">
                    <label className="lp-label">Patient ID, Name, or Mobile Number</label>
                    <div className="lp-input-with-btn">
                      <input className="lp-input" value={identifier}
                        onChange={e => setIdentifier(e.target.value)}
                        placeholder="SHK-P-0001  •  Lakshmi  •  9845023101"
                        autoComplete="username" required />
                      <button type="button" className="lp-inline-btn"
                        style={{ background: activeRole.gradient }}
                        onClick={handleOtp} disabled={busy || !identifier.trim()}>
                        {busy ? <SpinnerIcon /> : <><SendIcon /> OTP</>}
                      </button>
                    </div>
                  </div>

                  {otpSent && (
                    <div className="lp-otp-banner">
                      <span className="lp-otp-icon">✅</span>
                      <span>OTP sent! {demoOtp ? <><strong>Demo OTP: {demoOtp}</strong></> : "Check your SMS."}</span>
                    </div>
                  )}

                  <div className="lp-field">
                    <label className="lp-label">Enter OTP</label>
                    <input className="lp-input" type="password" inputMode="numeric"
                      value={otp} onChange={e => setOtp(e.target.value)}
                      placeholder="6-digit OTP" />
                  </div>

                  <button type="submit" className="lp-btn-primary"
                    style={{ background: activeRole.gradient }}
                    disabled={busy || !identifier.trim() || !otp.trim()}>
                    {busy ? <SpinnerIcon /> : "Enter Patient Portal →"}
                  </button>
                </>
              ) : (
                <>
                  <div className="lp-field">
                    <label className="lp-label">
                      {role === "doctor" ? "Sahayak ID, Name, Email or Phone"
                        : role === "supervisor" ? "Admin Name, Sahayak ID or Email"
                        : "ASHA Name, Sahayak ID or Phone"}
                    </label>
                    <input className="lp-input" value={identifier}
                      onChange={e => setIdentifier(e.target.value)}
                      placeholder={
                        role === "doctor" ? "SHK-D-1001  •  Dr. Meera Iyer"
                          : role === "supervisor" ? "Dr. Kavitha Nair  •  SHK-S-1001"
                          : "Anitha Rao  •  SHK-A-1001"}
                      autoComplete="username" required />
                  </div>

                  <div className="lp-field">
                    <div className="lp-label-row">
                      <label className="lp-label" style={{ marginBottom: 0 }}>PIN / Password</label>
                      <button type="button" className="lp-toggle-vis" onClick={() => setShowPin(v => !v)}>
                        <EyeIcon open={showPin} /> {showPin ? "Hide" : "Show"}
                      </button>
                    </div>
                    <input className="lp-input" type={showPin ? "text" : "password"}
                      inputMode="numeric" value={pin}
                      onChange={e => setPin(e.target.value)}
                      placeholder="Enter your PIN" required autoComplete="current-password" />
                  </div>

                  <button type="submit" className="lp-btn-primary"
                    style={{ background: activeRole.gradient }}
                    disabled={busy || !pin.trim() || !identifier.trim()}>
                    {busy ? <SpinnerIcon /> : (
                      role === "doctor" ? "Enter Doctor Panel →"
                        : role === "supervisor" ? "Enter Admin Dashboard →"
                        : "Enter Workspace →"
                    )}
                  </button>
                </>
              )}

              {/* Google Sign-In */}
              {googleEnabled && (
                <div className="lp-divider-wrap">
                  <div className="lp-divider"><span>or continue with</span></div>
                  <div ref={googleSignInRef} className="lp-google-btn-wrap" />
                </div>
              )}

              {err && <div className="lp-error-banner">⚠️ {err}</div>}

              {/* Demo section */}
              {(IS_DEMO || authConfig?.demo_mode) && (
                <div className="lp-demo-section">
                  <button type="button" className="lp-demo-toggle"
                    onClick={() => setShowDemo(v => !v)}>
                    {showDemo ? "▲ Hide" : "▼ Show"} Judge Demo Accounts
                  </button>
                  {showDemo && (
                    <div className="lp-demo-grid">
                      {ROLES.map(r => (
                        <button key={r.id} type="button" className="lp-demo-chip"
                          style={{ borderColor: r.accent, color: r.accent }}
                          onClick={() => fillDemo(r.id)}>
                          <span>{r.emoji}</span>
                          <span>{r.label}</span>
                        </button>
                      ))}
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
                  <label className="lp-label">Full Name *</label>
                  <input className="lp-input" value={regName}
                    onChange={e => setRegName(e.target.value)}
                    placeholder={
                      role === "doctor" ? "Dr. Priya Sharma"
                        : role === "supervisor" ? "Dr. Kavitha Nair"
                        : role === "asha" ? "Anitha Rao" : "Lakshmi Devi"}
                    required minLength={2} />
                </div>
                <div className="lp-field">
                  <label className="lp-label">Mobile Number *</label>
                  <input className="lp-input" type="tel" inputMode="tel"
                    value={regPhone} onChange={e => setRegPhone(e.target.value)}
                    placeholder="+91 98450 00000" required />
                </div>
              </div>

              <div className="lp-field">
                <label className="lp-label">Email (optional)</label>
                <input className="lp-input" type="email" value={regEmail}
                  onChange={e => setRegEmail(e.target.value)}
                  placeholder="you@example.com" />
              </div>

              {/* Role-specific fields */}
              {role === "doctor" && (
                <div className="lp-field-row">
                  <div className="lp-field">
                    <label className="lp-label">Medical Specialty *</label>
                    <select className="lp-input" value={specialty}
                      onChange={e => setSpecialty(e.target.value)}>
                      {SPECIALTIES.map(sp => <option key={sp} value={sp}>{sp}</option>)}
                    </select>
                  </div>
                  <div className="lp-field">
                    <label className="lp-label">Hospital / PHC</label>
                    <input className="lp-input" value={hospital}
                      onChange={e => setHospital(e.target.value)}
                      placeholder="Hosahalli Block PHC" />
                  </div>
                </div>
              )}

              {role === "asha" && (
                <div className="lp-field">
                  <label className="lp-label">PHC / Sub-Centre</label>
                  <input className="lp-input" value={hospital}
                    onChange={e => setHospital(e.target.value)}
                    placeholder="Hosahalli Block PHC" />
                </div>
              )}

              {role === "supervisor" && (
                <>
                  <div className="lp-field">
                    <label className="lp-label">PHC / Hospital</label>
                    <input className="lp-input" value={hospital}
                      onChange={e => setHospital(e.target.value)}
                      placeholder="Hosahalli Block PHC" />
                  </div>
                  <div className="lp-field">
                    <label className="lp-label">Admin Authorization Code *</label>
                    <input className="lp-input" type="password" value={adminCode}
                      onChange={e => setAdminCode(e.target.value)}
                      placeholder="Provided by PHC administrator" required />
                    <span className="lp-hint">Contact your PHC in-charge for this code.</span>
                  </div>
                </>
              )}

              {role === "patient" && (
                <div className="lp-field-row">
                  <div className="lp-field">
                    <label className="lp-label">Village / Area</label>
                    <input className="lp-input" value={village}
                      onChange={e => setVillage(e.target.value)}
                      placeholder="Hosahalli" />
                  </div>
                  <div className="lp-field">
                    <label className="lp-label">Health Category *</label>
                    <select className="lp-input" value={category}
                      onChange={e => setCategory(e.target.value)}>
                      <option value="pregnant">Pregnant Woman</option>
                      <option value="infant">Infant / Child</option>
                      <option value="elderly">Elderly / Senior</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="lp-field">
                <div className="lp-label-row">
                  <label className="lp-label" style={{ marginBottom: 0 }}>Create PIN / Password *</label>
                  <button type="button" className="lp-toggle-vis" onClick={() => setShowRegPin(v => !v)}>
                    <EyeIcon open={showRegPin} /> {showRegPin ? "Hide" : "Show"}
                  </button>
                </div>
                <input className="lp-input" type={showRegPin ? "text" : "password"}
                  value={regPin} onChange={e => setRegPin(e.target.value)}
                  placeholder="Minimum 4 characters"
                  required minLength={4} maxLength={32} />
                <div className="lp-pin-strength">
                  {[1,2,3,4].map(i => (
                    <div key={i} className="lp-pin-bar"
                      style={{ background: regPin.length >= i * 2
                        ? (regPin.length >= 8 ? activeRole.accent : "#d97706")
                        : "var(--border)" }} />
                  ))}
                  <span className="lp-pin-label">
                    {regPin.length === 0 ? "Enter PIN"
                      : regPin.length < 4 ? "Too short"
                      : regPin.length < 6 ? "Fair"
                      : regPin.length < 8 ? "Good"
                      : "Strong"}
                  </span>
                </div>
              </div>

              {googleEnabled && (
                <div className="lp-divider-wrap">
                  <div className="lp-divider"><span>or sign up with Google</span></div>
                  <div ref={googleRegRef} className="lp-google-btn-wrap" />
                </div>
              )}

              {err && <div className="lp-error-banner">⚠️ {err}</div>}

              <button type="submit" className="lp-btn-primary"
                style={{ background: activeRole.gradient }}
                disabled={busy || regName.trim().length < 2 || regPin.length < 4 || !regPhone.trim()}>
                {busy ? <SpinnerIcon /> : `Create ${activeRole.label} Account →`}
              </button>

              <p className="lp-reg-note">
                You'll receive a unique <strong>Sahayak ID</strong> after registration — keep it safe.
              </p>
            </form>
          )}

          <p className="lp-footer-note">
            By continuing you agree to Sahayak's{" "}
            <a href="#" style={{ color: activeRole.accent }}>Terms of Service</a> &amp;{" "}
            <a href="#" style={{ color: activeRole.accent }}>Privacy Policy</a>
          </p>
        </div>
      </div>
    </div>
  );
}
