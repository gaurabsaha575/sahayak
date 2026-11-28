import { useEffect, useState } from "react";
import { browserTranslate, checkinPatient, getPatient, previewCarePlan, translateText } from "../api/client.js";
import CarePlanCard from "../components/CarePlanCard.jsx";
import {
  IconCheck,
  IconMapPin,
  IconMic,
  IconPhone,
  IconRx,
  IconShieldAlert,
  IconStop,
  IconStethoscope,
  IconUsers,
  IconVolume,
  IconX,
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
  const [ironStatus, setIronStatus] = useState(null);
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
      const browserResult = await browserTranslate(voiceNote, language, "en");
      if (browserResult) {
        setTranslatedNote(browserResult);
        showToast?.(t("portalMsgReady"));
        return;
      }
      const tr = await translateText(voiceNote, language, "en");
      setTranslatedNote(tr.translated);
      showToast?.(t("portalMsgReady"));
    } catch {
      setTranslatedNote(voiceNote);
    }
  };

  return (
    <div className="pat-shell">
      {/* ── Enterprise Patient Health Header ──────────────────────── */}
      <header className="pat-header">
        <div className="pat-header-top">
          <div className="pat-identity">
            <div className="pat-avatar">
              <IconUsers size={22} />
            </div>
            <div>
              <div className="pat-kicker">
                <span>{t("portalWelcome")}, {patient.name}</span>
                {patient.village && (
                  <span className="pat-village">
                    <IconMapPin size={12} /> {patient.village}
                  </span>
                )}
                {patient.sahayak_id && (
                  <span className="sahayak-id-tag">{patient.sahayak_id}</span>
                )}
              </div>
              <h1 className="pat-title">{t("portalMyStatus")}</h1>
            </div>
          </div>

          <RiskBadge level={level} language={language} />
        </div>

        <p className="pat-guidance-text">
          {guidance || carePlan?.referral_urgency || `${t("nextScheduled")}: ${patient.next_visit}`}
        </p>

        {/* Patient Key Metrics */}
        <div className="pat-kpi-strip">
          <div className="pat-kpi">
            <div className="pat-kpi-lbl">{t("nextVisit")}</div>
            <div className="pat-kpi-val">{patient.next_visit || "—"}</div>
          </div>
          <div className="pat-kpi">
            <div className="pat-kpi-lbl">{t("bloodPressure")}</div>
            <div className="pat-kpi-val">
              {patient.bp_systolic && patient.bp_diastolic
                ? `${patient.bp_systolic}/${patient.bp_diastolic} mmHg`
                : t("notRecorded")}
            </div>
          </div>
          <div className="pat-kpi">
            <div className="pat-kpi-lbl">{t("portalMilestones")}</div>
            <div className="pat-kpi-val">{milestonePct}%</div>
          </div>
        </div>

        {/* Action Bar */}
        <div className="pat-action-bar">
          <button
            type="button"
            className={`btn btn-sm${voice.speaking ? " btn-danger" : ""}`}
            onClick={() => (voice.speaking ? voice.stop() : readStatusAloud())}
          >
            {voice.speaking ? <IconStop size={14} /> : <IconVolume size={15} />}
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
            className="btn-sos pat-sos-btn"
            onClick={() => onOpenSos?.(patient)}
          >
            <IconShieldAlert size={15} /> {t("portalEmergency")}
          </button>
        </div>
      </header>

      <div className="visit-grid">
        {/* Left Column: Daily Adherence + Symptom Check-in + Milestones + Voice Note */}
        <div className="pat-col">
          {/* Daily Iron & Calcium Check-in */}
          <section className="card pat-card">
            <div className="section-heading">
              <h2>{t("portalIronCard")}</h2>
              {patient.adherence_streak > 0 && (
                <span className="status-tag green">
                  {patient.adherence_streak} {t("portalStreak")}
                </span>
              )}
            </div>
            <p className="muted small" style={{ marginTop: 0 }}>{t("portalIronQ")}</p>
            <div className="pat-iron-toggle">
              <button
                type="button"
                className={`pat-toggle-btn${ironStatus === true ? " active-yes" : ""}`}
                onClick={() => handleIronCheckin(true)}
                disabled={busy}
              >
                <IconCheck size={16} /> {t("portalTookToday")}
              </button>
              <button
                type="button"
                className={`pat-toggle-btn${ironStatus === false ? " active-no" : ""}`}
                onClick={() => handleIronCheckin(false)}
                disabled={busy}
              >
                <IconX size={16} /> {t("portalMissedToday")}
              </button>
            </div>
          </section>

          {/* One-Tap Symptom Report */}
          <section className="card pat-card">
            <h2 className="pat-card-title">{t("portalReportSym")}</h2>
            <div className="pat-sym-grid">
              {CHECKIN_SYMPTOMS.map((code) => (
                <button
                  key={code}
                  type="button"
                  className={`pat-sym-chip${selectedSym.includes(code) ? " active" : ""}`}
                  onClick={() => toggleSymptom(code)}
                >
                  {t(`sym_${code}`)}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-accent"
              style={{ width: "100%" }}
              disabled={!selectedSym.length || busy}
              onClick={submitSymptoms}
            >
              {t("portalSendSym")}
            </button>
          </section>

          {/* Milestones Progress */}
          <section className="card pat-card">
            <div className="section-heading">
              <h2>{t("portalMilestones")}</h2>
              <strong className="pat-pct">{milestonePct}%</strong>
            </div>
            <div className="pat-progress-track">
              <div
                className="pat-progress-fill"
                style={{ width: `${milestonePct}%` }}
              />
            </div>
            <p className="small muted" style={{ margin: "10px 0 0" }}>
              {patient.category === "pregnant" && patient.pregnancy_month
                ? `${t("catPregnant")} · ${patient.pregnancy_month}/9`
                : patient.vaccine_due
                ? t("vaccineDue")
                : t("upToDate")}
            </p>
          </section>

          {/* Voice Note / Translator to ASHA */}
          <section className="card pat-card">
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
        <div className="detail-pane pat-col">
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

              <div className="pat-rx-doctor-box">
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
