import { useEffect, useState } from "react";
import { getMyContactMessages, sendContactMessage } from "../api/client.js";
import { IconCheck, IconMail, IconPhone, IconShieldAlert } from "../components/Icons.jsx";
import { useT } from "../i18n/translations.js";

const ROLE_THEMES = {
  doctor:  { gradient: "linear-gradient(135deg, #0b4f6c 0%, #0369a1 60%, #0284c7 100%)", accent: "#0369a1", badge: "Doctor" },
  asha:    { gradient: "linear-gradient(135deg, #074e42 0%, #0b6e5d 60%, #0e9079 100%)", accent: "#0b6e5d", badge: "ASHA Worker" },
  patient: { gradient: "linear-gradient(135deg, #5b21b6 0%, #7c3aed 60%, #9333ea 100%)", accent: "#7c3aed", badge: "Patient" },
};

const CATEGORIES = [
  { id: "general",   labelKey: "contactCatGeneral" },
  { id: "clinical",  labelKey: "contactCatClinical" },
  { id: "account",   labelKey: "contactCatAccount" },
  { id: "technical", labelKey: "contactCatTechnical" },
];

export default function Contact({ user, language = "en", showToast }) {
  const t = useT(language);
  const role = (user?.role || "patient").toLowerCase();
  const theme = ROLE_THEMES[role] || ROLE_THEMES.asha;

  const [category, setCategory] = useState("general");
  const [priority, setPriority] = useState("normal");
  const [replyEmail, setReplyEmail] = useState(user?.email || "");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sentSuccess, setSentSuccess] = useState(false);
  const [history, setHistory] = useState([]);
  const [loadingHist, setLoadingHist] = useState(true);

  const loadHistory = () => {
    setLoadingHist(true);
    getMyContactMessages()
      .then((res) => setHistory(res?.messages || []))
      .catch(() => {})
      .finally(() => setLoadingHist(false));
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErr("");
    setSentSuccess(false);
    setBusy(true);
    try {
      await sendContactMessage({
        subject: subject.trim(),
        category,
        priority,
        message: message.trim(),
        reply_email: replyEmail.trim(),
      });
      setSubject("");
      setMessage("");
      setPriority("normal");
      setSentSuccess(true);
      showToast?.(t("contactSentToast"));
      loadHistory();
    } catch (e2) {
      setErr(e2?.message || "Could not send message");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {/* Hero Header */}
      <div
        style={{
          background: theme.gradient,
          color: "#fff",
          borderRadius: "var(--radius-xl)",
          padding: "28px 28px 24px",
          boxShadow: "var(--shadow-lg)",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 18,
        }}
      >
        <div style={{ maxWidth: 600 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 6,
                padding: "4px 12px",
                borderRadius: 999,
                background: "rgba(255,255,255,0.16)",
                border: "1px solid rgba(255,255,255,0.28)",
                fontSize: "0.75rem",
                fontWeight: 700,
                letterSpacing: "0.04em",
                textTransform: "uppercase",
              }}
            >
              <IconMail size={14} /> {t("contactBadge")}
            </span>
            {user?.sahayak_id && (
              <span className="sahayak-id-tag light" style={{ marginTop: 0 }}>
                {user.sahayak_id}
              </span>
            )}
          </div>
          <h1 style={{ fontSize: "clamp(1.35rem, 1.1rem + 1vw, 1.8rem)", margin: "0 0 6px", color: "#fff" }}>
            {t("contactTitle")}
          </h1>
          <p style={{ margin: 0, color: "rgba(255,255,255,0.85)", fontSize: "0.94rem", lineHeight: 1.5 }}>
            {t("contactSubtitle")}
          </p>
        </div>

        {/* Quick Helpdesk Info Pills */}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <div
            style={{
              background: "rgba(255,255,255,0.14)",
              border: "1px solid rgba(255,255,255,0.24)",
              borderRadius: 12,
              padding: "10px 14px",
              minWidth: 160,
            }}
          >
            <div style={{ fontSize: "0.7rem", opacity: 0.8, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              {t("contactHelpdeskLabel")}
            </div>
            <div style={{ fontWeight: 700, fontSize: "0.9rem", marginTop: 2, display: "flex", alignItems: "center", gap: 6 }}>
              <IconPhone size={14} /> +91 80 4120 1080
            </div>
          </div>
          <div
            style={{
              background: "rgba(255,255,255,0.14)",
              border: "1px solid rgba(255,255,255,0.24)",
              borderRadius: 12,
              padding: "10px 14px",
              minWidth: 160,
            }}
          >
            <div style={{ fontSize: "0.7rem", opacity: 0.8, textTransform: "uppercase", letterSpacing: "0.05em" }}>
              {t("contactEmailLabel")}
            </div>
            <div style={{ fontWeight: 700, fontSize: "0.9rem", marginTop: 2 }}>
              support@sahayak.phc.in
            </div>
          </div>
        </div>
      </div>

      {/* Main 2-column grid */}
      <div className="contact-grid">
        {/* Left: Compose Message / Mail */}
        <section className="card" style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, marginBottom: 18 }}>
            <div>
              <h2 style={{ margin: "0 0 4px", fontSize: "1.15rem" }}>{t("contactComposeTitle")}</h2>
              <p className="small muted" style={{ margin: 0 }}>
                {t("contactSenderInfo")}: <strong>{user?.name}</strong>{" "}
                {user?.sahayak_id ? `(${user.sahayak_id})` : ""}
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Category chips */}
            <div>
              <label className="small muted" style={{ display: "block", marginBottom: 8 }}>
                {t("contactCategoryLabel")}
              </label>
              <div className="chip-row">
                {CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    className={`filter-chip${category === c.id ? " active" : ""}`}
                    style={category === c.id ? { background: theme.accent, borderColor: theme.accent, color: "#fff" } : {}}
                    onClick={() => setCategory(c.id)}
                  >
                    {t(c.labelKey)}
                  </button>
                ))}
              </div>
            </div>

            {/* Priority & Reply Email */}
            <div className="form-row">
              <div>
                <label htmlFor="contact-email" className="small muted">{t("contactReplyEmailLabel")}</label>
                <input
                  id="contact-email"
                  type="email"
                  className="input-clinical"
                  value={replyEmail}
                  onChange={(e) => setReplyEmail(e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
              <div>
                <label htmlFor="contact-priority" className="small muted">{t("contactPriorityLabel")}</label>
                <select
                  id="contact-priority"
                  className="input-clinical"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value)}
                >
                  <option value="normal">{t("contactPriorityNormal")}</option>
                  <option value="urgent">{t("contactPriorityUrgent")}</option>
                </select>
              </div>
            </div>

            {/* Subject */}
            <div>
              <label htmlFor="contact-subject" className="small muted">{t("contactSubjectLabel")} *</label>
              <input
                id="contact-subject"
                className="input-clinical"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder={t("contactSubjectPlaceholder")}
                required
                minLength={2}
                maxLength={140}
              />
            </div>

            {/* Message */}
            <div>
              <label htmlFor="contact-msg" className="small muted">{t("contactMessageLabel")} *</label>
              <textarea
                id="contact-msg"
                className="input-clinical"
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t("contactMessagePlaceholder")}
                required
                minLength={4}
                maxLength={2000}
                style={{ resize: "vertical", minHeight: 120 }}
              />
            </div>

            {err && (
              <div className="alert-banner error" role="alert" style={{ marginBottom: 0 }}>
                <IconShieldAlert size={16} />
                <span>{err}</span>
              </div>
            )}

            {sentSuccess && (
              <div className="alert-banner info" role="status" style={{ marginBottom: 0 }}>
                <IconCheck size={16} />
                <span>{t("contactSentBanner")}</span>
              </div>
            )}

            <button
              type="submit"
              className="btn btn-lg"
              style={{ background: theme.gradient, borderColor: "transparent", color: "#fff" }}
              disabled={busy || subject.trim().length < 2 || message.trim().length < 4}
            >
              <IconMail size={17} />
              {busy ? t("contactSending") : t("contactSendBtn")}
            </button>
          </form>
        </section>

        {/* Right: Sent Messages & Admin Replies */}
        <section className="card" style={{ padding: 24 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 16 }}>
            <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
              {t("contactHistoryTitle")} ({history.length})
            </h2>
          </div>

          {loadingHist ? (
            <div className="skeleton" style={{ height: 90 }} />
          ) : history.length === 0 ? (
            <div
              style={{
                padding: "28px 18px",
                textAlign: "center",
                borderRadius: 12,
                background: "var(--surface-subtle)",
                border: "1px dashed var(--border-strong)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "center", marginBottom: 8, color: "var(--ink-muted)" }}>
                <IconMail size={28} />
              </div>
              <p className="small muted" style={{ margin: 0 }}>{t("contactNoHistory")}</p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {history.map((m) => {
                const isResolved = m.status === "resolved";
                return (
                  <div
                    key={m.id}
                    style={{
                      padding: 14,
                      borderRadius: 12,
                      border: "1px solid var(--border)",
                      background: isResolved ? "var(--surface-subtle)" : "#fff",
                      borderLeft: `4px solid ${isResolved ? "var(--color-green)" : m.priority === "urgent" ? "var(--color-red)" : theme.accent}`,
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                      <strong style={{ fontSize: "0.95rem" }}>{m.subject}</strong>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        {m.priority === "urgent" && (
                          <span className="status-tag urgent">{t("contactPriorityUrgent")}</span>
                        )}
                        <span className={`status-tag ${isResolved ? "green" : "warn"}`}>
                          {isResolved ? t("resolved") : t("open")}
                        </span>
                      </div>
                    </div>
                    <p className="small" style={{ margin: "0 0 8px", whiteSpace: "pre-wrap", color: "var(--ink-secondary)" }}>
                      {m.message}
                    </p>
                    <div className="small muted" style={{ fontSize: "0.75rem" }}>
                      {new Date(m.created_at).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                      {m.sender_email ? ` · ${m.sender_email}` : ""}
                    </div>

                    {m.admin_reply && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "10px 12px",
                          borderRadius: 8,
                          background: "var(--color-green-bg)",
                          border: "1px solid var(--color-green-border)",
                          color: "var(--color-green-text)",
                          fontSize: "0.84rem",
                        }}
                      >
                        <div style={{ fontWeight: 700, marginBottom: 2 }}>
                          {t("contactAdminReplyLabel")} ({m.resolved_by || "PHC Admin"}):
                        </div>
                        <div>{m.admin_reply}</div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
