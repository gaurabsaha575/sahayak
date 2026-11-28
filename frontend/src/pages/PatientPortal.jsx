import { useEffect, useState } from "react";
import { browserTranslate, checkinPatient, getPatient, previewCarePlan, translateText } from "../api/client.js";
import CarePlanCard from "../components/CarePlanCard.jsx";
import {
  IconCheck,
  IconMic,
  IconPhone,
  IconRx,
  IconShieldAlert,
  IconStop,
  IconStethoscope,
  IconVolume,
} from "../components/Icons.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import { useT } from "../i18n/translations.js";

const CHECKIN_SYMPTOMS = ["high_bp", "swelling", "headache", "fever", "bleeding", "reduced_movement"];

export default function PatientPortal({
  initialPatient,
  ashaContact,
  language,
  voice,
  onOpenSos,
  showToast,
}) {
  const t = useT(language);
  const [patient, setPatient] = useState(initialPatient);
  const [carePlan, setCarePlan] = useState(initialPatient?.last_care_plan || null);
  const [guidance, setGuidance] = useState("");
  const [selectedSym, setSelectedSym] = useState([]);
  const [ironStatus, setIronStatus] = useState(null); // true | false | null
  const [voiceNote, setVoiceNote] = useState("");
  const [translatedNote, setTranslatedNote] = useState("");
  const [translatedRx, setTranslatedRx] = useState({ note: "", meds: "" });
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const rxObj = patient?.latest_doctor_prescription;
    if (!rxObj || language === "en") {
      setTranslatedRx({
        note: rxObj?.doctor_note || "",
        meds: rxObj?.prescribed_medicines || "",
      });
      return;
    }
    let cancelled = false;
    Promise.all([
      rxObj.doctor_note ? browserTranslate(rxObj.doctor_note, "en", language) : null,
      rxObj.prescribed_medicines ? browserTranslate(rxObj.prescribed_medicines, "en", language) : null,
    ]).then(([trNote, trMeds]) => {
      if (cancelled) return;
      setTranslatedRx({
        note: trNote || rxObj.doctor_note || "",
        meds: trMeds || rxObj.prescribed_medicines || "",
      });
    });
    return () => {
      cancelled = true;
    };
  }, [patient?.latest_doctor_prescription, language]);

  useEffect(() => {
    if (!initialPatient?.id) return;
    getPatient(initialPatient.id)
      .then((p) => {
        setPatient(p);
        if (p.last_care_plan) setCarePlan(p.last_care_plan);
      })
      .catch(() => {});
  }, [initialPatient?.id]);

  useEffect(() => {
    if (!patient) return;
    previewCarePlan({ fields: patient, language })
      .then((d) => setCarePlan(d.care_plan))
      .catch(() => {});
  }, [patient?.id, patient?.risk?.level, language]);

  if (!patient) return null;

  const level = patient.risk?.level || "green";
  const milestonePct =
    patient.category === "pregnant" && patient.pregnancy_month
      ? Math.min(100, Math.round((patient.pregnancy_month / 9) * 100))
      : patient.category === "infant"
      ? (patient.vaccine_due ? 60 : 100)
      : 80;

  const readStatusAloud = () => {
    const statusText = guidance || carePlan?.spoken_summary || `${patient.name}. ${t("nextVisit")}: ${patient.next_visit}.`;
    voice.speak(statusText, { lang: language, fallbackText: statusText });
  };

  const handleIronCheckin = async (taken) => {
    setIronStatus(taken);
    setBusy(true);
    try {
      const res = await checkinPatient(patient.id, { iron_taken: taken, language });
      setPatient(res.patient);
      setCarePlan(res.care_plan);
      setGuidance(res.guidance);
      voice.playChime("ok");
      showToast?.(taken ? t("portalTookToday") : t("portalMissedToday"));
    } catch {
      showToast?.(taken ? t("portalTookToday") : t("portalMissedToday"));
    } finally {
      setBusy(false);
    }
  };

  const toggleSymptom = (code) => {
    setSelectedSym((prev) => (prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code]));
  };

  const submitSymptoms = async () => {
    if (!selectedSym.length) return;
    setBusy(true);
    try {
      const res = await checkinPatient(patient.id, {
        symptoms: selectedSym,
        note: voiceNote || undefined,
        language,
      });
      setPatient(res.patient);
      setCarePlan(res.care_plan);
      setGuidance(res.guidance);
      setSelectedSym([]);
      voice.playChime(res.patient.risk?.level === "red" ? "alert" : "ok");
      voice.speak(res.guidance, { lang: language, fallbackText: res.guidance });
      showToast?.(t("portalSendSym"));
    } finally {
      setBusy(false);
    }
  };

  const sendMessageToAsha = async () => {
    if (!voiceNote.trim()) return;
    try {
      // Try browser-side translation first (more reliable, no backend network dependency)
      const browserResult = await browserTranslate(voiceNote, language, "en");
      if (browserResult) {
        setTranslatedNote(browserResult);
        showToast?.("Message ready for ASHA worker");
        return;
      }
      // Fallback to backend
      const tr = await translateText(voiceNote, language, "en");
      setTranslatedNote(tr.translated);
      showToast?.("Message ready for ASHA worker");
    } catch {
      setTranslatedNote(voiceNote);
    }
  };

  return (
    <div>
      {/* Patient Hero Status Studio */}
      <section className="briefing-studio" style={{ marginBottom: 20 }}>
        <div className="briefing-studio-head">
          <div>
            <div className="briefing-kicker" style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
              <span>{t("portalWelcome")}, {patient.name} · {patient.village}</span>
              {patient.sahayak_id && (
                <span className="sahayak-id-tag light" style={{ marginTop: 0, padding: "2px 8px", fontSize: "0.72rem" }}>
                  {patient.sahayak_id}
                </span>
              )}
            </div>
            <h1 style={{ margin: "6px 0 0", fontSize: "clamp(1.3rem, 1rem + 1vw, 1.65rem)", color: "#fff" }}>
              {t("portalMyStatus")}
            </h1>
          </div>
          <RiskBadge level={level} language={language} />
        </div>

        <p className="briefing-text-hero">
          {guidance || carePlan?.referral_urgency || `${t("nextScheduled")}: ${patient.next_visit}`}
        </p>

        <div className="briefing-player-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`audio-btn${voice.speaking ? " playing" : ""}`}
              onClick={() => (voice.speaking ? voice.stop() : readStatusAloud())}
            >
              {voice.speaking ? <IconStop size={14} /> : <IconVolume size={17} />}
              {voice.speaking ? t("stopAudio") : t("portalReadSummary")}
            </button>

            <a
              className="btn btn-secondary btn-sm"
              href={`tel:${(ashaContact?.phone || "+919845010001").replace(/\s+/g, "")}`}
            >
              <IconPhone size={14} /> {t("portalCallAsha")}
            </a>

            <button
              type="button"
              className="btn-sos"
              style={{ height: 34, padding: "0 12px" }}
              onClick={() => onOpenSos?.(patient)}
            >
              <IconShieldAlert size={15} /> {t("portalEmergency")}
            </button>
          </div>

          <div style={{ fontSize: "0.82rem", color: "#d7f5ee" }}>
            {t("nextVisit")}: <strong>{patient.next_visit}</strong>
            {patient.bp_systolic && patient.bp_diastolic && (
              <> · BP <strong>{patient.bp_systolic}/{patient.bp_diastolic}</strong></>
            )}
          </div>
        </div>
      </section>

      <div className="visit-grid">
        {/* Left Column: Daily Adherence + Symptom Check-in + Voice Message */}
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {/* Daily Iron & Calcium Check-in */}
          <section className="card">
            <div className="section-heading">
              <h2>{t("portalIronCard")}</h2>
              {patient.adherence_streak > 0 && (
                <span className="summary-chip green" style={{ background: "var(--green-bg)", color: "var(--green-text)" }}>
                  {patient.adherence_streak} {t("portalStreak")}
                </span>
              )}
            </div>
            <p className="muted small" style={{ marginTop: 0 }}>{t("portalIronQ")}</p>
            <div className="quick-actions" style={{ flexWrap: "wrap" }}>
              <button
                type="button"
                className={`btn ${ironStatus === true ? "" : "btn-secondary"}`}
                onClick={() => handleIronCheckin(true)}
                disabled={busy}
              >
                <IconCheck size={16} /> {t("portalTookToday")}
              </button>
              <button
                type="button"
                className={`btn ${ironStatus === false ? "btn-danger" : "btn-secondary"}`}
                onClick={() => handleIronCheckin(false)}
                disabled={busy}
              >
                {t("portalMissedToday")}
              </button>
            </div>
          </section>

          {/* One-Tap Symptom Report */}
          <section className="card">
            <h2 style={{ margin: "0 0 10px", fontSize: "1.05rem" }}>{t("portalReportSym")}</h2>
            <div className="chip-row" style={{ marginBottom: 12 }}>
              {CHECKIN_SYMPTOMS.map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`filter-chip${selectedSym.includes(code) ? " active" : ""}`}
                  onClick={() => toggleSymptom(code)}
                >
                  {t(`sym_${code}`)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-accent"
              disabled={!selectedSym.length || busy}
              onClick={submitSymptoms}
            >
              {t("portalSendSym")}
            </button>
          </section>

          {/* Milestones Progress */}
          <section className="card">
            <div className="section-heading">
              <h2>{t("portalMilestones")}</h2>
              <strong>{milestonePct}%</strong>
            </div>
            <div className="mic-meter-wrap" style={{ height: 10 }}>
              <div
                className="mic-meter-fill"
                style={{ width: `${milestonePct}%`, background: "var(--teal)" }}
              />
            </div>
            <p className="small muted" style={{ margin: "8px 0 0" }}>
              {patient.category === "pregnant" && patient.pregnancy_month
                ? `${t("catPregnant")} · ${patient.pregnancy_month}/9`
                : patient.vaccine_due
                ? t("vaccineDue")
                : t("upToDate")}
            </p>
          </section>

          {/* Voice Note / Translator to ASHA */}
          <section className="card">
            <div className="section-heading">
              <h2>{t("portalAskAsha")}</h2>
              <button
                type="button"
                className={`btn btn-sm${voice.listening ? " btn-danger" : ""}`}
                onClick={() =>
                  voice.listen({
                    lang: language,
                    continuous: false,
                    onFinal: (txt) => setVoiceNote(txt),
                  })
                }
              >
                {voice.listening ? <IconStop size={14} /> : <IconMic size={15} />}
                {voice.listening ? t("stopAudio") : t("speakBtn")}
              </button>
            </div>
            <textarea
              className="textarea-clinical"
              style={{ minHeight: 74 }}
              value={voiceNote}
              onChange={(e) => setVoiceNote(e.target.value)}
              placeholder={t("hearing")}
            />
            <div className="quick-actions" style={{ marginTop: 10 }}>
              <button
                type="button"
                className="btn btn-sm"
                onClick={sendMessageToAsha}
                disabled={!voiceNote.trim()}
              >
                {t("translateToAsha")}
              </button>
            </div>
            {translatedNote && (
              <div className="readback-box" style={{ marginBottom: 0 }}>
                <div className="vital-label">ASHA (EN)</div>
                <div style={{ fontWeight: 600, marginTop: 2 }}>{translatedNote}</div>
              </div>
            )}
          </section>
        </div>

        {/* Right Column: Doctor Prescription + Patient's Care Plan */}
        <div className="detail-pane" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {patient.latest_doctor_prescription && (
            <section className="rx-sheet triage-green" aria-label="Doctor Prescription">
              <div className="rx-header">
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <div className="rx-symbol">
                    <IconRx size={19} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "1.05rem" }}>{t("rxCardTitle")}</h3>
                    <div className="small muted">
                      {new Date(patient.latest_doctor_prescription.timestamp).toLocaleString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: true,
                      })}
                    </div>
                  </div>
                </div>
                <span className="status-tag green">{t("rxDoctorVerified")}</span>
              </div>

              <div
                style={{
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "var(--surface-subtle)",
                  border: "1px solid var(--border)",
                  marginBottom: 12,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6, fontWeight: 700, fontSize: "0.95rem" }}>
                  <IconStethoscope size={15} /> {patient.latest_doctor_prescription.doctor_name}
                </div>
                <div className="small muted" style={{ marginTop: 2 }}>
                  {patient.latest_doctor_prescription.specialty}
                  {patient.latest_doctor_prescription.hospital
                    ? ` · ${patient.latest_doctor_prescription.hospital}`
                    : ""}
                </div>
                {patient.latest_doctor_prescription.doctor_id && (
                  <div className="sahayak-id-tag" style={{ marginTop: 6 }}>
                    {t("rxDoctorId")}: {patient.latest_doctor_prescription.doctor_id}
                  </div>
                )}
              </div>

              {patient.latest_doctor_prescription.doctor_note && (
                <div style={{ marginBottom: 12 }}>
                  <div className="vital-label">{t("rxDoctorAssessment")}</div>
                  <p style={{ margin: "4px 0 0", fontSize: "0.95rem", lineHeight: 1.55 }}>
                    {translatedRx.note || patient.latest_doctor_prescription.doctor_note}
                  </p>
                </div>
              )}

              {patient.latest_doctor_prescription.prescribed_medicines && (
                <div className="rx-med-card" style={{ marginBottom: 12 }}>
                  <div className="vital-label">{t("rxPrescribedMeds")}</div>
                  <p style={{ margin: "4px 0 0", fontWeight: 600, fontSize: "0.95rem", whiteSpace: "pre-line" }}>
                    {translatedRx.meds || patient.latest_doctor_prescription.prescribed_medicines}
                  </p>
                </div>
              )}

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  const rxObj = patient.latest_doctor_prescription;
                  const noteTxt = translatedRx.note || rxObj.doctor_note || "";
                  const medsTxt = translatedRx.meds || rxObj.prescribed_medicines || "";
                  const txt = `${rxObj.doctor_name}, ${rxObj.specialty}. ${noteTxt}. ${medsTxt}`;
                  voice?.speaking
                    ? voice.stop()
                    : voice?.speak(txt, { lang: language, fallbackText: txt });
                }}
              >
                {voice?.speaking ? <IconStop size={14} /> : <IconVolume size={15} />}
                {voice?.speaking ? t("stopAudio") : t("readRxAloud")}
              </button>
            </section>
          )}

          <CarePlanCard carePlan={carePlan} voice={voice} language={language} />
        </div>
      </div>
    </div>
  );
}
