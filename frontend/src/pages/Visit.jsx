import { useEffect, useRef, useState } from "react";
import {
  confirmVisit,
  correctVisit,
  extractVisit,
  getDemo,
  previewPrescription,
} from "../api/client.js";
import { IconCheck, IconMic, IconStop, IconStethoscope, IconVolume, IconX } from "../components/Icons.jsx";
import { formatCategoryDetail } from "../components/PatientCard.jsx";
import PrescriptionCard from "../components/PrescriptionCard.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import { useT } from "../i18n/translations.js";

const QUICK_PHRASES = [
  "BP 150/95",
  "feet swelling",
  "fever",
  "bleeding",
  "iron missed 2 weeks",
  "vaccine due",
  "vaccine given",
];

export default function Visit({
  language,
  voice,
  activePatient,
  initialTranscript,
  onClearActivePatient,
  onClearInitialTranscript,
  onConfirmOfflineFallback,
  onVisitSaved,
  onGoPatients,
}) {
  const t = useT(language);
  const [text, setText] = useState("");
  const [res, setRes] = useState(null);
  const [liveRx, setLiveRx] = useState(null);
  const [customRxNote, setCustomRxNote] = useState("");
  const [fix, setFix] = useState("");
  const [done, setDone] = useState(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const baseNoteBeforeMicRef = useRef("");

  useEffect(() => {
    if (initialTranscript) {
      setText(initialTranscript);
      onClearInitialTranscript?.();
    } else if (activePatient && !res && !done) {
      setText(`${activePatient.name}, `);
    }
  }, [activePatient, initialTranscript]);

  useEffect(() => {
    if (res) {
      setLiveRx(res.prescription || null);
      return;
    }
    const trimmed = text.trim();
    if (trimmed.length < 4) {
      setLiveRx(null);
      return;
    }
    const timer = setTimeout(() => {
      previewPrescription({ transcript: trimmed, language })
        .then((data) => setLiveRx(data.prescription))
        .catch(() => {});
    }, 350);
    return () => clearTimeout(timer);
  }, [text, language, res]);

  const run = async (fn) => {
    setErr("");
    setBusy(true);
    try {
      return await fn();
    } catch (e) {
      setErr(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const show = (r) => {
    if (!r) return;
    setRes(r);
    setLiveRx(r.prescription || null);
    voice.speak(r.readback, { lang: language, fallbackText: r.summary });
  };

  const extract = async (txt = text) => {
    if (!txt.trim()) return;
    show(await run(() => extractVisit(txt, language)));
  };

  const demo = async () => {
    const d = await run(getDemo);
    if (d) {
      setText(d.transcript);
      extract(d.transcript);
    }
  };

  const correct = async () => {
    if (!fix.trim() || !res) return;
    const updated = await run(() => correctVisit(res.fields, fix, language));
    if (updated) {
      show(updated);
      setFix("");
    }
  };

  const toggleMic = () => {
    if (voice.listening) {
      voice.stopListening();
      if (text.trim().length >= 4) {
        extract(text);
      }
      return;
    }
    baseNoteBeforeMicRef.current = text.trim();
    voice.listen({
      lang: language,
      continuous: true,
      onFinal: (committed) => {
        const prefix = baseNoteBeforeMicRef.current;
        const combined = prefix ? `${prefix} ${committed}` : committed;
        setText(combined);
      },
      onEnd: (committed) => {
        const prefix = baseNoteBeforeMicRef.current;
        const combined = (prefix ? `${prefix} ${committed}` : committed).trim();
        if (combined && combined !== prefix) {
          setText(combined);
          extract(combined);
        }
      },
    });
  };

  const confirm = async () => {
    if (!res) return;
    setErr("");
    setBusy(true);
    const rxPayload = liveRx
      ? { ...liveRx, custom_note: customRxNote || undefined }
      : res.prescription;
    const extra = {
      transcript: text,
      village: activePatient?.village,
      phone: activePatient?.phone,
      prescription: rxPayload,
    };
    try {
      const r = await confirmVisit(res.fields, language, extra);
      setDone({ ...r, offlineQueued: false });
      voice.playChime("ok");
      voice.speak(r.alert_text, { lang: language, fallbackText: r.alert_text });
      onVisitSaved?.();
    } catch (e) {
      if (onConfirmOfflineFallback) {
        onConfirmOfflineFallback({
          fields: res.fields,
          language,
          ...extra,
        });
        setDone({
          offlineQueued: true,
          patient: {
            name: res.fields.patient_name || activePatient?.name || "Patient",
            risk: res.risk,
            next_visit: t("pending"),
          },
          alert_text: res.alert_text,
          reason: res.reason,
          prescription: rxPayload,
        });
      } else {
        setErr(e.message);
      }
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setRes(null);
    setLiveRx(null);
    setCustomRxNote("");
    setDone(null);
    setText("");
    setFix("");
    setErr("");
    onClearActivePatient?.();
  };

  const appendPhrase = (phrase) => {
    setText((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return phrase;
      const sep = trimmed.endsWith(",") ? " " : ", ";
      return `${trimmed}${sep}${phrase}`;
    });
  };

  if (done) {
    return (
      <div className="visit-grid">
        <div className="card">
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: "50%",
                  background: "var(--green-bg)",
                  color: "var(--green-text)",
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <IconCheck size={18} />
              </span>
              <div>
                <h2 style={{ margin: 0, fontSize: "1.2rem" }}>
                  {done.offlineQueued ? t("savedOffline") : t("visitSaved")}
                </h2>
                <div className="small muted">{done.patient.name}</div>
              </div>
            </div>
            <RiskBadge level={done.patient.risk?.level || "green"} language={language} />
          </div>

          <div className="readback-box" style={{ marginTop: 14 }}>
            <div style={{ fontWeight: 600 }}>{done.alert_text}</div>
            {done.reason && <div className="small muted" style={{ marginTop: 4 }}>{done.reason}</div>}
            {done.patient.next_visit && (
              <div className="small muted" style={{ marginTop: 4 }}>{t("nextVisit")}: {done.patient.next_visit}</div>
            )}
          </div>

          <div className="quick-actions">
            <button type="button" className="btn" onClick={reset}>
              <IconStethoscope size={16} /> {t("recordAnother")}
            </button>
            {onGoPatients && (
              <button type="button" className="btn btn-secondary" onClick={onGoPatients}>
                {t("viewPatients")}
              </button>
            )}
          </div>
        </div>

        <PrescriptionCard
          prescription={done.prescription}
          voice={voice}
          language={language}
          customNote={customRxNote}
        />
      </div>
    );
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("visitTitle")}</h1>
          <p className="page-subtitle">{t("visitSubtitle")}</p>
        </div>
      </div>

      {activePatient && (
        <div className="alert-banner info">
          <span>
            <strong>{activePatient.name}</strong> ({activePatient.village} · {formatCategoryDetail(activePatient, t)})
          </span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              onClearActivePatient?.();
              setText("");
            }}
          >
            <IconX size={14} /> {t("clear")}
          </button>
        </div>
      )}

      <div className="visit-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="card">
            <div className="section-heading">
              <h2>{t("captureNotes")}</h2>
              <button type="button" className="btn btn-ghost btn-sm" onClick={demo} disabled={busy}>
                {t("loadDemo")}
              </button>
            </div>

            <div className="mic-studio">
              <button
                type="button"
                className={`mic-btn${voice.listening ? " recording" : ""}`}
                onClick={toggleMic}
              >
                {voice.listening ? <IconStop size={16} /> : <IconMic size={17} />}
                {voice.listening ? t("stopExtract") : t("speakNote")}
              </button>

              {voice.listening ? (
                <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10 }}>
                  <div className="mic-meter-wrap" aria-label="Microphone volume meter">
                    <div className="mic-meter-fill" style={{ width: `${Math.max(10, voice.micLevel)}%` }} />
                  </div>
                  <span className="small" style={{ color: "var(--red-text)", fontWeight: 700 }}>
                    {t("listening")}
                  </span>
                </div>
              ) : (
                <span className="small muted">{t("micHint")}</span>
              )}
            </div>

            <textarea
              className="textarea-clinical"
              rows={4}
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (res) setRes(null);
              }}
              placeholder="Lakshmi 7 months pregnant BP 150/95 feet swelling iron missed 2 weeks"
            />

            {voice.interimText && (
              <div className="interim-preview">
                <strong>{t("hearing")}</strong> {voice.interimText}
              </div>
            )}

            {voice.voiceError && (
              <div className="alert-banner error" style={{ marginTop: 10, marginBottom: 0 }}>
                <span>{voice.voiceError}</span>
              </div>
            )}

            <div style={{ marginTop: 10 }}>
              <div className="small muted" style={{ marginBottom: 6 }}>{t("quickTags")}</div>
              <div className="chip-row">
                {QUICK_PHRASES.map((p) => (
                  <button key={p} type="button" className="filter-chip" onClick={() => appendPhrase(p)}>
                    + {p}
                  </button>
                ))}
              </div>
            </div>

            <div className="quick-actions" style={{ marginTop: 14 }}>
              <button
                type="button"
                className="btn btn-lg"
                onClick={() => extract()}
                disabled={!text.trim() || busy}
              >
                {t("extractRisk")}
              </button>
              {text.trim() && (
                <button type="button" className="btn btn-ghost" onClick={reset}>
                  {t("clear")}
                </button>
              )}
            </div>

            {err && (
              <div className="alert-banner error" style={{ marginTop: 12, marginBottom: 0 }}>
                <span>{err}</span>
              </div>
            )}
          </section>

          {res && (
            <section className={`detail-card triage-${res.risk.level}`}>
              <div className="detail-header">
                <div>
                  <h2 style={{ margin: 0, fontSize: "1.18rem" }}>
                    {res.fields.patient_name || t("catPatient")}
                  </h2>
                  <div className="small muted" style={{ marginTop: 4 }}>
                    {res.fields.pregnancy_month ? `${res.fields.pregnancy_month}m` : ""}
                    {res.fields.child_age_days != null ? ` ${res.fields.child_age_days}d` : ""}
                  </div>
                </div>
                <RiskBadge level={res.risk.level} language={language} />
              </div>

              <div className="readback-box">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 10 }}>
                  <div>
                    <div className="vital-label">{t("voiceReadback")}</div>
                    <p style={{ margin: "4px 0 0", fontWeight: 500 }}>{res.readback}</p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      voice.speak(res.readback, { lang: language, fallbackText: res.summary })
                    }
                  >
                    <IconVolume size={15} /> {t("readBack")}
                  </button>
                </div>
              </div>

              {(res.fields.symptoms?.length > 0 || res.fields.bp_systolic) && (
                <div className="tag-row" style={{ marginBottom: 10 }}>
                  {res.fields.bp_systolic && res.fields.bp_diastolic && (
                    <span className="status-tag">
                      BP {res.fields.bp_systolic}/{res.fields.bp_diastolic}
                    </span>
                  )}
                  {res.fields.symptoms.map((s) => (
                    <span key={s} className={`status-tag ${res.risk.level === "red" ? "urgent" : "warn"}`}>
                      {t(`sym_${s}`) !== `sym_${s}` ? t(`sym_${s}`) : s}
                    </span>
                  ))}
                </div>
              )}

              {res.ask && <div className="prompt-banner">{res.ask}</div>}

              <div style={{ marginTop: 14, paddingTop: 12, borderTop: "1px solid var(--border)" }}>
                <label className="small muted" htmlFor="visit-correction">
                  {t("needCorrect")}
                </label>
                <div style={{ display: "flex", gap: 8, marginTop: 6, flexWrap: "wrap" }}>
                  <input
                    id="visit-correction"
                    className="input-clinical"
                    style={{ flex: 1, minWidth: 180 }}
                    value={fix}
                    onChange={(e) => setFix(e.target.value)}
                    placeholder="BP 150/95"
                  />
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={correct}
                    disabled={!fix.trim() || busy}
                  >
                    {t("applyCorrection")}
                  </button>
                </div>

                <div className="quick-actions" style={{ marginTop: 14 }}>
                  <button
                    type="button"
                    className="btn btn-accent btn-lg"
                    style={{ width: "100%" }}
                    onClick={confirm}
                    disabled={busy}
                  >
                    <IconCheck size={17} /> {t("confirmSaveVisit")}
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>

        <div className="detail-pane">
          <PrescriptionCard
            prescription={liveRx}
            voice={voice}
            language={language}
            customNote={customRxNote}
            onCustomNoteChange={setCustomRxNote}
          />
        </div>
      </div>
    </div>
  );
}
