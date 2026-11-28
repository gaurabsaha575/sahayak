import { useEffect, useRef, useState } from "react";
import {
  getAuthConfig,
  googleAuth,
  login,
  registerAccount,
  requestOtp,
} from "../api/client.js";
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

const ROLE_CONFIG = {
  asha: { label: "ASHA Worker", short: "Field Health Worker", icon: "steth", color: "" },
  doctor: { label: "Doctor", short: "OPD & Emergency", icon: "steth", color: "doctor" },
  supervisor: { label: "Admin / PHC", short: "Supervisor & Reports", icon: "shield", color: "admin" },
  patient: { label: "Patient", short: "My Health Portal", icon: "users", color: "patient" },
};

function RoleIcon({ role, size = 18 }) {
  const cfg = ROLE_CONFIG[role];
  if (cfg?.icon === "shield") return <IconShieldAlert size={size} />;
  if (cfg?.icon === "users") return <IconUsers size={size} />;
  return <IconStethoscope size={size} />;
}

export default function Login({ language, onLanguageChange, onAuthenticated }) {
  const t = useT(language);

  // ── auth config (from server) ──────────────────────────────────────────────
  const [authConfig, setAuthConfig] = useState({ demo_mode: IS_DEMO, google_enabled: false, google_client_id: "" });

  // ── ui mode ────────────────────────────────────────────────────────────────
  const [role, setRole] = useState("asha");
  const [mode, setMode] = useState("signin"); // "signin" | "register"
  const [showPin, setShowPin] = useState(false);

  // ── shared fields ──────────────────────────────────────────────────────────
  const [identifier, setIdentifier] = useState("");
  const [pin, setPin] = useState("");

  // ── registration-only fields ───────────────────────────────────────────────
  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPin, setRegPin] = useState("");
  const [regPinShow, setRegPinShow] = useState(false);
  const [adminCode, setAdminCode] = useState("");
  const [village, setVillage] = useState("Hosahalli");
  const [category, setCategory] = useState("pregnant");
  const [specialty, setSpecialty] = useState(SPECIALTIES[0]);
  const [hospital, setHospital] = useState("Hosahalli Block PHC");

  // ── OTP state ──────────────────────────────────────────────────────────────
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [demoOtp, setDemoOtp] = useState("");

  // ── feedback state ─────────────────────────────────────────────────────────
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [registered, setRegistered] = useState(null); // { sahayak_id, name, role }

  // ── Google Sign-In refs ────────────────────────────────────────────────────
  const googleBtnRef = useRef(null);
  const googleRegBtnRef = useRef(null);

  // ── Load auth config once ──────────────────────────────────────────────────
  useEffect(() => {
    getAuthConfig()
      .then((cfg) => setAuthConfig(cfg))
      .catch(() => {}); // graceful fallback
  }, []);

  // ── Render Google Sign-In button ───────────────────────────────────────────
  useEffect(() => {
    if (!authConfig?.google_client_id) return;
    if (!window.google?.accounts?.id) return;
    window.google.accounts.id.initialize({
      client_id: authConfig.google_client_id,
      callback: handleGoogleCredential,
    });
    if (googleBtnRef.current) {
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        text: "signin_with",
        width: "100%",
      });
    }
    if (googleRegBtnRef.current) {
      window.google.accounts.id.renderButton(googleRegBtnRef.current, {
        theme: "outline",
        size: "large",
        text: "signup_with",
        width: "100%",
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authConfig?.google_client_id, mode, role]);

  // ── Helpers ────────────────────────────────────────────────────────────────
  const switchRole = (r) => {
    setRole(r);
    setErr("");
    setOtpSent(false);
    setDemoOtp("");
    setOtp("");
    setPin("");
    setIdentifier("");
    setRegistered(null);
  };

  const switchMode = (m) => {
    setMode(m);
    setErr("");
    setOtpSent(false);
    setDemoOtp("");
    setOtp("");
    setPin("");
    setRegistered(null);
  };

  // ── Google credential callback ─────────────────────────────────────────────
  const handleGoogleCredential = async ({ credential }) => {
    setErr("");
    setBusy(true);
    try {
      const payload = {
        credential,
        role,
        language,
        specialty: role === "doctor" ? specialty : "",
        hospital: role === "doctor" || role === "asha" ? hospital : "",
        phone: "",
        admin_code: role === "supervisor" ? adminCode : "",
      };
      const res = await googleAuth(payload);
      if (res.sahayak_id) {
        setRegistered({ sahayak_id: res.sahayak_id, name: res.user?.name, role, isGoogle: true });
        setTimeout(() => onAuthenticated(res), 2000);
      } else {
        onAuthenticated(res);
      }
    } catch (e) {
      setErr(e?.message || "Google Sign-In failed");
    } finally {
      setBusy(false);
    }
  };

  // ── OTP request ────────────────────────────────────────────────────────────
  const handleOtp = async () => {
    if (!identifier.trim()) return;
    setErr("");
    setBusy(true);
    try {
      const res = await requestOtp(identifier.trim(), role);
      setOtpSent(true);
      if (res.demo_otp) setDemoOtp(res.demo_otp);
    } catch (e) {
      setErr(e?.message || "Could not send OTP");
    } finally {
      setBusy(false);
    }
  };

  // ── Sign-in submit ─────────────────────────────────────────────────────────
  const handleSignIn = async (e) => {
    e.preventDefault();
    setErr("");
    setBusy(true);
    try {
      const isPatient = role === "patient";
      const res = await login({
        role,
        identifier: identifier.trim(),
        pin: isPatient ? "" : pin.trim(),
        otp: isPatient ? (otp.trim() || pin.trim()) : "",
        language,
      });
      onAuthenticated(res);
    } catch (e) {
      setErr(e?.message || "Authentication failed");
    } finally {
      setBusy(false);
    }
  };

  // ── Registration submit ────────────────────────────────────────────────────
  const handleRegister = async (e) => {
    e.preventDefault();
    setErr("");
    if (regPin.length < 4) {
      setErr("PIN must be at least 4 characters");
      return;
    }
    setBusy(true);
    try {
      const res = await registerAccount({
        role,
        name: regName.trim(),
        phone: regPhone.trim(),
        email: regEmail.trim(),
        pin: regPin.trim(),
        specialty: role === "doctor" ? specialty : "",
        hospital: role === "doctor" || role === "asha" || role === "supervisor" ? hospital : "",
        village: role === "patient" ? village : "",
        category: role === "patient" ? category : "",
        age: null,
        admin_code: role === "supervisor" ? adminCode : "",
        language,
      });
      setRegistered({ sahayak_id: res.sahayak_id, name: res.user?.name, role });
      // Auto-login after 3 seconds
      setTimeout(() => onAuthenticated(res), 3000);
    } catch (e) {
      setErr(e?.message || "Registration failed");
    } finally {
      setBusy(false);
    }
  };

  // ── Demo quick-fill ────────────────────────────────────────────────────────
  const fillDemo = (r) => {
    switchRole(r);
    setMode("signin");
    if (r === "asha") {
      setIdentifier("Anitha Rao");
      setPin("1234");
    } else if (r === "doctor") {
      setIdentifier("SHK-D-1001");
      setPin("5678");
    } else if (r === "supervisor") {
      setIdentifier("Dr. Kavitha Nair");
      setPin("9999");
    } else {
      setIdentifier("SHK-P-0001");
      setOtpSent(true);
      setDemoOtp("3101");
      setOtp("3101");
    }
  };

  const googleEnabled = authConfig?.google_enabled && authConfig?.google_client_id;

  // ── Sahayak ID success card ────────────────────────────────────────────────
  if (registered) {
    return (
      <div className="login-shell">
        <div className="login-card" style={{ maxWidth: 480 }}>
          <div style={{ textAlign: "center", padding: "20px 0 10px" }}>
            <div style={{
              width: 60, height: 60, borderRadius: "50%",
              background: "var(--color-green-bg)", border: "2px solid var(--color-green-border)",
              display: "flex", alignItems: "center", justifyContent: "center", margin: "0 auto 16px",
            }}>
              <IconCheck size={28} color="var(--color-green-text)" />
            </div>
            <h2 style={{ margin: "0 0 6px", color: "var(--color-green-text)" }}>
              {registered.isGoogle ? "Signed in with Google!" : "Account Created!"}
            </h2>
            <p className="muted small" style={{ margin: "0 0 20px" }}>
              {registered.isGoogle ? "Welcome back" : "Welcome to Sahayak,"} <strong>{registered.name}</strong>
            </p>
          </div>

          <div style={{
            padding: "16px 20px", borderRadius: 12, background: "var(--color-green-bg)",
            border: "1px solid var(--color-green-border)", textAlign: "center", marginBottom: 20,
          }}>
            <div className="vital-label" style={{ marginBottom: 6 }}>Your Sahayak ID</div>
            <div style={{ fontSize: "1.6rem", fontWeight: 800, letterSpacing: "0.06em", color: "var(--color-primary)" }}>
              {registered.sahayak_id}
            </div>
            <p className="small muted" style={{ margin: "8px 0 0" }}>
              📌 Save this ID — use it to sign in anytime
            </p>
          </div>

          <div style={{ background: "#f8f9fa", borderRadius: 10, padding: "12px 16px", marginBottom: 16 }}>
            <p className="small" style={{ margin: 0, color: "#555" }}>
              ✅ <strong>Write it down</strong> or screenshot your Sahayak ID.<br />
              Signing in next time: use this ID or your phone number.
            </p>
          </div>

          <p className="small muted" style={{ textAlign: "center", margin: 0 }}>
            Entering your dashboard in a moment…
          </p>
        </div>
      </div>
    );
  }

  // ── Main Login UI ──────────────────────────────────────────────────────────
  return (
    <div className="login-shell">
      <div className="login-card" style={{ maxWidth: 480 }}>

        {/* Brand */}
        <div className="login-top">
          <div className="brand">
            <div className="brand-mark"><BrandLogo size={22} /></div>
            <div className="brand-text">
              <span className="brand-title">Sahayak</span>
              <span className="brand-sub">{t("brandSub")}</span>
            </div>
          </div>
        </div>

        {/* Hero */}
        <div className="login-hero">
          <span className="summary-chip" style={{
            background: "var(--color-primary-tint)", color: "var(--color-primary)",
            marginBottom: 10, display: "inline-flex",
          }}>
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
              <button key={code} type="button" className={`filter-chip${language === code ? " active" : ""}`}
                onClick={() => onLanguageChange(code)}>
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Role selector */}
        <div style={{ marginBottom: 18 }}>
          <label className="small muted" style={{ marginBottom: 8, display: "block" }}>Sign in as</label>
          <div className="role-grid-4">
            {Object.entries(ROLE_CONFIG).map(([r, cfg]) => (
              <button key={r} type="button" className={`role-card${role === r ? " active" : ""}`}
                onClick={() => switchRole(r)}>
                <div className={`role-icon${cfg.color ? " " + cfg.color : ""}`}>
                  <RoleIcon role={r} size={18} />
                </div>
                <div className="role-title">{cfg.label}</div>
                <div className="role-desc">{cfg.short}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Sign In / Register tabs (all roles support both) */}
        <div className="chip-row" style={{ marginBottom: 16 }}>
          <button type="button" className={`filter-chip${mode === "signin" ? " active" : ""}`}
            onClick={() => switchMode("signin")}>
            Sign In
          </button>
          <button type="button" className={`filter-chip${mode === "register" ? " active" : ""}`}
            onClick={() => switchMode("register")}>
            + Register &amp; Get Sahayak ID
          </button>
        </div>

        {/* ── SIGN IN FORM ── */}
        {mode === "signin" && (
          <form onSubmit={handleSignIn} style={{ display: "flex", flexDirection: "column", gap: 14 }}>

            {role === "patient" ? (
              <>
                {/* Patient: OTP-based */}
                <div>
                  <label htmlFor="patient-id" className="small muted">
                    Patient Sahayak ID, Name, or Mobile
                  </label>
                  <div style={{ display: "flex", gap: 8, marginTop: 6 }}>
                    <input id="patient-id" className="input-clinical" style={{ flex: 1 }}
                      value={identifier} onChange={(e) => setIdentifier(e.target.value)}
                      placeholder="SHK-P-0001 or Lakshmi or 9845023101"
                      required autoComplete="username" />
                    <button type="button" className="btn btn-secondary" onClick={handleOtp}
                      disabled={busy || !identifier.trim()} style={{ flexShrink: 0 }}>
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
                  <input id="patient-otp" type="password" inputMode="numeric"
                    className="input-clinical" value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    placeholder={t("otpPlaceholder")} />
                </div>

                <button type="submit" className="btn btn-lg"
                  style={{ background: "var(--color-primary-dark)" }}
                  disabled={busy || !identifier.trim() || !otp.trim()}>
                  <IconUsers size={17} />
                  {busy ? "Signing in…" : t("enterPortal")}
                </button>
              </>
            ) : (
              <>
                {/* Staff/Doctor/Admin: ID + PIN */}
                <div>
                  <label htmlFor="login-id" className="small muted">
                    {role === "doctor"
                      ? "Doctor Sahayak ID, Name, Email, or Phone"
                      : role === "supervisor"
                      ? "Admin Name, Sahayak ID, or Email"
                      : "ASHA Name, Sahayak ID, or Phone"}
                  </label>
                  <input id="login-id" className="input-clinical" value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder={
                      role === "doctor" ? "SHK-D-1001 or Dr. Meera Iyer"
                        : role === "supervisor" ? "Dr. Kavitha Nair or SHK-S-1001"
                        : "Anitha Rao or SHK-A-1001"}
                    autoComplete="username" required />
                </div>

                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                    <label htmlFor="login-pin" className="small muted" style={{ marginBottom: 0 }}>
                      {t("pinLabel")}
                    </label>
                    <button type="button" className="btn-link-inline" onClick={() => setShowPin(v => !v)}>
                      {showPin ? t("hidePin") : t("showPin")}
                    </button>
                  </div>
                  <input id="login-pin" type={showPin ? "text" : "password"} inputMode="numeric"
                    className="input-clinical" value={pin} onChange={(e) => setPin(e.target.value)}
                    placeholder={t("pinPlaceholder")} required autoComplete="current-password" />
                </div>

                <button type="submit" className="btn btn-lg"
                  disabled={busy || !pin.trim() || !identifier.trim()}>
                  <IconShieldAlert size={17} />
                  {busy ? "Signing in…"
                    : role === "doctor" ? "Enter Doctor Panel"
                    : role === "supervisor" ? t("enterAdmin")
                    : t("enterWorkspace")}
                </button>
              </>
            )}

            {/* Google Sign-In button */}
            {googleEnabled && (
              <div style={{ marginTop: 4 }}>
                <div style={{ textAlign: "center", color: "var(--muted)", fontSize: "0.78rem", marginBottom: 8 }}>
                  — or sign in with —
                </div>
                <div ref={googleBtnRef} style={{ display: "flex", justifyContent: "center" }} />
              </div>
            )}

            {err && (
              <div className="alert-banner error" role="alert" style={{ marginBottom: 0 }}>
                <span>{err}</span>
              </div>
            )}

            {/* Demo Quick-Fill */}
            {(IS_DEMO || authConfig?.demo_mode) && (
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
                    Patient (SHK-P-0001)
                  </button>
                </div>
              </div>
            )}
          </form>
        )}

        {/* ── REGISTRATION FORM ── */}
        {mode === "register" && (
          <form onSubmit={handleRegister} style={{ display: "flex", flexDirection: "column", gap: 14 }}>

            {/* Name */}
            <div>
              <label htmlFor="reg-name" className="small muted">Full Name *</label>
              <input id="reg-name" className="input-clinical" value={regName}
                onChange={(e) => setRegName(e.target.value)}
                placeholder={
                  role === "doctor" ? "Dr. Priya Sharma"
                    : role === "supervisor" ? "Dr. Kavitha Nair"
                    : role === "asha" ? "Anitha Rao"
                    : "Lakshmi Devi"}
                required minLength={2} />
            </div>

            {/* Phone */}
            <div>
              <label htmlFor="reg-phone" className="small muted">Mobile Number *</label>
              <input id="reg-phone" className="input-clinical" type="tel" inputMode="tel"
                value={regPhone} onChange={(e) => setRegPhone(e.target.value)}
                placeholder="+91 98450 00000" required />
            </div>

            {/* Email */}
            <div>
              <label htmlFor="reg-email" className="small muted">Email (optional)</label>
              <input id="reg-email" className="input-clinical" type="email"
                value={regEmail} onChange={(e) => setRegEmail(e.target.value)}
                placeholder="you@example.com" />
            </div>

            {/* Role-specific fields */}
            {role === "doctor" && (
              <>
                <div>
                  <label htmlFor="reg-spec" className="small muted">Medical Specialty *</label>
                  <select id="reg-spec" className="input-clinical" value={specialty}
                    onChange={(e) => setSpecialty(e.target.value)}>
                    {SPECIALTIES.map(sp => <option key={sp} value={sp}>{sp}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="reg-hosp" className="small muted">Hospital / PHC</label>
                  <input id="reg-hosp" className="input-clinical" value={hospital}
                    onChange={(e) => setHospital(e.target.value)} placeholder="Hosahalli Block PHC" />
                </div>
              </>
            )}

            {role === "asha" && (
              <div>
                <label htmlFor="reg-hosp-asha" className="small muted">PHC / Health Sub-Centre</label>
                <input id="reg-hosp-asha" className="input-clinical" value={hospital}
                  onChange={(e) => setHospital(e.target.value)} placeholder="Hosahalli Block PHC" />
              </div>
            )}

            {role === "supervisor" && (
              <>
                <div>
                  <label htmlFor="reg-hosp-sup" className="small muted">PHC / Hospital</label>
                  <input id="reg-hosp-sup" className="input-clinical" value={hospital}
                    onChange={(e) => setHospital(e.target.value)} placeholder="Hosahalli Block PHC" />
                </div>
                <div>
                  <label htmlFor="reg-admin-code" className="small muted">
                    PHC Admin Authorization Code *
                  </label>
                  <input id="reg-admin-code" className="input-clinical" type="password"
                    value={adminCode} onChange={(e) => setAdminCode(e.target.value)}
                    placeholder="Provided by your PHC administrator" required />
                  <p className="small muted" style={{ margin: "4px 0 0" }}>
                    Contact your PHC in-charge for the supervisor authorization code.
                  </p>
                </div>
              </>
            )}

            {role === "patient" && (
              <>
                <div>
                  <label htmlFor="reg-village" className="small muted">Village / Area</label>
                  <input id="reg-village" className="input-clinical" value={village}
                    onChange={(e) => setVillage(e.target.value)} placeholder="Hosahalli" />
                </div>
                <div>
                  <label htmlFor="reg-category" className="small muted">Health Category *</label>
                  <select id="reg-category" className="input-clinical" value={category}
                    onChange={(e) => setCategory(e.target.value)}>
                    <option value="pregnant">Pregnant Woman</option>
                    <option value="infant">Infant / Child</option>
                    <option value="elderly">Elderly / Senior</option>
                  </select>
                </div>
              </>
            )}

            {/* PIN */}
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <label htmlFor="reg-pin" className="small muted" style={{ marginBottom: 0 }}>
                  Create Login PIN / Password * (min 4 chars)
                </label>
                <button type="button" className="btn-link-inline" onClick={() => setRegPinShow(v => !v)}>
                  {regPinShow ? "Hide" : "Show"}
                </button>
              </div>
              <input id="reg-pin" type={regPinShow ? "text" : "password"}
                className="input-clinical" value={regPin}
                onChange={(e) => setRegPin(e.target.value)}
                placeholder="Choose a 4+ digit PIN or password"
                required minLength={4} maxLength={32} />
            </div>

            {/* Google Sign-Up */}
            {googleEnabled && (
              <div style={{ marginTop: 4 }}>
                <div style={{ textAlign: "center", color: "var(--muted)", fontSize: "0.78rem", marginBottom: 8 }}>
                  — or register with Google instead —
                </div>
                {role === "supervisor" && (
                  <p className="small muted" style={{ marginBottom: 8, textAlign: "center" }}>
                    Fill the Admin Code above first, then click Google.
                  </p>
                )}
                <div ref={googleRegBtnRef} style={{ display: "flex", justifyContent: "center" }} />
              </div>
            )}

            {err && (
              <div className="alert-banner error" role="alert" style={{ marginBottom: 0 }}>
                <span>{err}</span>
              </div>
            )}

            <button type="submit" className="btn btn-lg"
              disabled={busy || regName.trim().length < 2 || regPin.length < 4 || !regPhone.trim()}>
              {busy ? "Creating Account…" : `Create ${ROLE_CONFIG[role]?.label} Account`}
            </button>

            <p className="small muted" style={{ textAlign: "center", margin: "4px 0 0" }}>
              After registration you&apos;ll receive a unique{" "}
              <strong>Sahayak ID</strong> — keep it safe for future logins.
            </p>
          </form>
        )}

      </div>
    </div>
  );
}
