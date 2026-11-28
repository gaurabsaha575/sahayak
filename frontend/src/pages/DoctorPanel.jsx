import { useEffect, useRef, useState } from "react";
import {
  getDoctorQueue,
  lookupPatientBySahayakId,
  saveDoctorPrescription,
  updateDoctorQueueItem,
} from "../api/client.js";
import {
  IconCheck,
  IconMapPin,
  IconMic,
  IconPhone,
  IconRx,
  IconSearch,
  IconShieldAlert,
  IconStop,
  IconStethoscope,
} from "../components/Icons.jsx";
import { formatCategoryDetail } from "../components/PatientCard.jsx";
import RiskBadge from "../components/RiskBadge.jsx";
import { useT } from "../i18n/translations.js";

function formatTimestamp(iso) {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export default function DoctorPanel({
  user,
  language = "en",
  voice,
  refreshTick,
  showToast,
}) {
  const t = useT(language);
  const [queueData, setQueueData] = useState({ queue: [], counts: {} });
  const [scope, setScope] = useState("mine");
  const [filterPriority, setFilterPriority] = useState("all");
  const [filterStatus, setFilterStatus] = useState("active");
  const [lookupQuery, setLookupQuery] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [activeAssignment, setActiveAssignment] = useState(null);
  const [consultNote, setConsultNote] = useState("");
  const [prescribedMeds, setPrescribedMeds] = useState("");
  const [dictatingField, setDictatingField] = useState(null);
  const [lookupBusy, setLookupBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [err, setErr] = useState("");

  const baseTextRef = useRef("");

  const syncFieldsFromSelection = (patient, assignment) => {
    setActiveAssignment(assignment || null);
    setConsultNote(
      assignment?.doctor_note || patient?.latest_doctor_prescription?.doctor_note || ""
    );
    setPrescribedMeds(
      assignment?.prescribed_medicines ||
        patient?.latest_doctor_prescription?.prescribed_medicines ||
        ""
    );
  };

  const loadQueue = () => {
    setErr("");
    getDoctorQueue({ mine: scope === "mine" })
      .then((data) => {
        setQueueData(data);
        if (!selectedPatient && data.queue?.length) {
          const top = data.queue[0];
          lookupPatientBySahayakId(top.sahayak_id || top.patient_id)
            .then((res) => {
              setSelectedPatient(res.patient);
              syncFieldsFromSelection(res.patient, top);
            })
            .catch(() => {});
        }
      })
      .catch((e) => setErr(e.message));
  };

  useEffect(() => {
    loadQueue();
  }, [scope, refreshTick]);

  const handleLookup = async (e) => {
    e?.preventDefault();
    const q = lookupQuery.trim();
    if (!q) return;
    setErr("");
    setLookupBusy(true);
    try {
      const res = await lookupPatientBySahayakId(q);
      setSelectedPatient(res.patient);
      const matchingQueue = (queueData.queue || []).find(
        (item) => item.patient_id === res.patient.id && item.status !== "completed"
      );
      syncFieldsFromSelection(res.patient, matchingQueue || null);
    } catch (e) {
      setErr(e.message);
    } finally {
      setLookupBusy(false);
    }
  };

  const openFromQueue = async (item) => {
    setErr("");
    try {
      const res = await lookupPatientBySahayakId(item.sahayak_id || item.patient_id);
      setSelectedPatient(res.patient);
      syncFieldsFromSelection(res.patient, item);
    } catch (e) {
      setErr(e.message);
    }
  };

  const toggleDictation = (field) => {
    if (!voice) return;
    if (voice.listening) {
      voice.stopListening();
      setDictatingField(null);
      return;
    }
    const existing = (field === "note" ? consultNote : prescribedMeds).trim();
    baseTextRef.current = existing;
    setDictatingField(field);
    voice.listen({
      lang: language,
      continuous: true,
      onInterim: (committed, interim) => {
        const prefix = baseTextRef.current;
        const spoken = [committed, interim].filter(Boolean).join(" ").trim();
        const combined = prefix ? (spoken ? `${prefix} ${spoken}` : prefix) : spoken;
        if (field === "note") setConsultNote(combined);
        else setPrescribedMeds(combined);
      },
      onFinal: (committed) => {
        const prefix = baseTextRef.current;
        const combined = prefix ? `${prefix} ${committed}`.trim() : committed;
        if (field === "note") setConsultNote(combined);
        else setPrescribedMeds(combined);
      },
      onEnd: (finalText) => {
        setDictatingField(null);
        const prefix = baseTextRef.current;
        const clean = (finalText || "").trim();
        if (clean) {
          const combined = prefix ? `${prefix} ${clean}`.trim() : clean;
          if (field === "note") setConsultNote(combined);
          else setPrescribedMeds(combined);
        }
      },
    });
  };

  const handleSaveConsult = async (nextStatus) => {
    if (!selectedPatient) return;
    setSaveBusy(true);
    setErr("");
    try {
      if (activeAssignment) {
        const res = await updateDoctorQueueItem(activeAssignment.id, {
          status: nextStatus,
          doctor_note: consultNote,
          prescribed_medicines: prescribedMeds,
        });
        setActiveAssignment(res.assignment);
      } else {
        const res = await saveDoctorPrescription(selectedPatient.id, {
          doctor_note: consultNote,
          prescribed_medicines: prescribedMeds,
          status: nextStatus,
        });
        setActiveAssignment(res.assignment);
        if (res.patient) setSelectedPatient(res.patient);
      }
      showToast?.(
        nextStatus === "completed"
          ? t("docRxSentToast")
          : t("docDraftSaved")
      );
      loadQueue();
      lookupPatientBySahayakId(selectedPatient.sahayak_id || selectedPatient.id)
        .then((d) => setSelectedPatient(d.patient))
        .catch(() => {});
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaveBusy(false);
    }
  };

  const counts = queueData.counts || {};
  const visibleQueue = (queueData.queue || []).filter((item) => {
    if (filterPriority !== "all" && item.priority !== filterPriority) return false;
    if (filterStatus === "active" && item.status === "completed") return false;
    if (filterStatus === "completed" && item.status !== "completed") return false;
    return true;
  });

  return (
    <div className="doc-shell">
      {/* ── Doctor Workspace Header ───────────────────────────────── */}
      <header className="doc-header">
        <div className="doc-header-inner">
          <div className="doc-header-identity">
            <div className="doc-avatar">
              <IconStethoscope size={22} />
            </div>
            <div>
              <div className="doc-header-role">{t("docQueueTitle")}</div>
              <h1 className="doc-header-name">{user?.name || t("roleDoctor")}</h1>
              <div className="doc-header-meta">
                <span>{user?.specialty || t("docSpecialtyDefault")}</span>
                {user?.hospital && <><span className="doc-sep">·</span><span>{user.hospital}</span></>}
              </div>
            </div>
          </div>

          <div className="doc-header-right">
            <div className="doc-id-badge">
              <span className="doc-id-label">{t("rxDoctorId")}</span>
              <span className="doc-id-value">{user?.sahayak_id || user?.id || "SHK-D"}</span>
            </div>
            <form onSubmit={handleLookup} className="doc-lookup-form">
              <div className="doc-search-wrap">
                <IconSearch size={15} />
                <input
                  type="search"
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder={t("docLookupPlaceholder")}
                  className="doc-search-input"
                  aria-label={t("docLookupBtn")}
                />
              </div>
              <button
                type="submit"
                className="btn btn-sm"
                disabled={lookupBusy || !lookupQuery.trim()}
              >
                {lookupBusy ? t("syncing") : t("docLookupBtn")}
              </button>
            </form>
          </div>
        </div>

        {/* KPI strip */}
        <div className="doc-kpi-strip">
          <div className="doc-kpi doc-kpi-red">
            <div className="doc-kpi-val">{counts.emergency_waiting ?? 0}</div>
            <div className="doc-kpi-lbl">{t("docEmergencyCount")}</div>
          </div>
          <div className="doc-kpi doc-kpi-amber">
            <div className="doc-kpi-val">{counts.total_waiting ?? 0}</div>
            <div className="doc-kpi-lbl">{t("docWaitingCount")}</div>
          </div>
          <div className="doc-kpi">
            <div className="doc-kpi-val">{counts.in_consultation ?? 0}</div>
            <div className="doc-kpi-lbl">{t("docInConsultCount")}</div>
          </div>
          <div className="doc-kpi doc-kpi-green">
            <div className="doc-kpi-val">{counts.completed ?? 0}</div>
            <div className="doc-kpi-lbl">{t("docCompletedCount")}</div>
          </div>
        </div>
      </header>

      {err && (
        <div className="alert-banner error" style={{ margin: "0 0 16px" }}>
          <span>{err}</span>
        </div>
      )}

      {/* ── Master-Detail workspace ───────────────────────────────── */}
      <div className="doc-workspace">
        {/* Queue panel */}
        <aside className="doc-queue-panel">
          <div className="doc-panel-head">
            <h2 className="doc-panel-title">
              {t("docPriorityQueue")}
              <span className="doc-count-badge">{visibleQueue.length}</span>
            </h2>
            <div className="doc-scope-toggle">
              <button
                type="button"
                className={`doc-scope-btn${scope === "mine" ? " active" : ""}`}
                onClick={() => setScope("mine")}
              >
                {t("docMyPatients")}
              </button>
              <button
                type="button"
                className={`doc-scope-btn${scope === "all" ? " active" : ""}`}
                onClick={() => setScope("all")}
              >
                {t("docAllPatients")}
              </button>
            </div>
          </div>

          <div className="doc-filter-bar">
            {[
              ["all", t("filterAll")],
              ["emergency", t("docEmergencyBadge")],
              ["routine", t("docRoutineBadge")],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`filter-chip${filterPriority === val ? " active" : ""}`}
                onClick={() => setFilterPriority(val)}
              >
                {label}
              </button>
            ))}
            <span className="doc-filter-sep" />
            {[
              ["active", t("docWaitingCount")],
              ["completed", t("docCompletedCount")],
            ].map(([val, label]) => (
              <button
                key={val}
                type="button"
                className={`filter-chip${filterStatus === val ? " active" : ""}`}
                onClick={() => setFilterStatus(val)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="doc-queue-list">
            {visibleQueue.length === 0 ? (
              <div className="doc-empty-state">
                <div className="doc-empty-icon"><IconStethoscope size={28} /></div>
                <p className="doc-empty-title">{t("docNoPatients")}</p>
                <p className="doc-empty-sub">{t("docSelectPrompt")}</p>
              </div>
            ) : (
              visibleQueue.map((item) => {
                const isEmergency = item.priority === "emergency";
                const isSelected =
                  activeAssignment?.id === item.id ||
                  selectedPatient?.id === item.patient_id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`doc-queue-item${isEmergency ? " emergency" : ""}${isSelected ? " selected" : ""}`}
                    onClick={() => openFromQueue(item)}
                  >
                    <div className="doc-queue-item-top">
                      <div className="doc-queue-item-info">
                        <span className="doc-queue-name">{item.patient_name}</span>
                        <span className="sahayak-id-tag">{item.sahayak_id}</span>
                      </div>
                      <span className={`doc-priority-pill${isEmergency ? " red" : " green"}`}>
                        {isEmergency ? <IconShieldAlert size={10} /> : null}
                        {isEmergency ? t("docEmergencyBadge") : t("docRoutineBadge")}
                      </span>
                    </div>
                    <div className="doc-queue-item-meta">
                      <span><IconMapPin size={11} /> {item.village || "—"}</span>
                      <span>·</span>
                      <span>{item.specialty}</span>
                      <span>·</span>
                      <span className="doc-status-label">{item.status.replace("_", " ")}</span>
                    </div>
                    {(item.bp_systolic || (item.reason_codes || []).length > 0) && (
                      <div className="doc-queue-tags">
                        {item.bp_systolic && item.bp_diastolic && (
                          <span className="status-tag">BP {item.bp_systolic}/{item.bp_diastolic}</span>
                        )}
                        {(item.reason_codes || []).map((code) => (
                          <span key={code} className={`status-tag ${isEmergency ? "red" : "amber"}`}>
                            {t(`sym_${code}`) !== `sym_${code}` ? t(`sym_${code}`) : code}
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="doc-queue-time">
                      {t("docAllottedLabel")}: {formatTimestamp(item.created_at)}
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Detail pane */}
        <main className="doc-detail-pane">
          {!selectedPatient ? (
            <div className="doc-no-selection">
              <div className="doc-no-sel-icon"><IconStethoscope size={36} /></div>
              <h3>{t("docSelectPatientTitle")}</h3>
              <p>{t("docSelectPrompt")}</p>
            </div>
          ) : (
            <div className="doc-detail-content">
              {/* Patient Identity Bar */}
              <div className={`doc-patient-bar triage-${selectedPatient.risk?.level || "green"}`}>
                <div className="doc-patient-bar-left">
                  <div className="doc-patient-name-row">
                    <h2>{selectedPatient.name}</h2>
                    <span className="sahayak-id-tag">{selectedPatient.sahayak_id}</span>
                  </div>
                  <div className="doc-patient-meta-row">
                    <span><IconMapPin size={13} /> {selectedPatient.village || "—"}</span>
                    <span>·</span>
                    <span>{formatCategoryDetail(selectedPatient, t)}</span>
                    {selectedPatient.phone && (
                      <>
                        <span>·</span>
                        <a href={`tel:${selectedPatient.phone.replace(/\s+/g, "")}`} className="doc-phone-link">
                          <IconPhone size={13} /> {selectedPatient.phone}
                        </a>
                      </>
                    )}
                  </div>
                </div>
                <RiskBadge level={selectedPatient.risk?.level || "green"} language={language} />
              </div>

              {/* Vitals Grid */}
              <section className="doc-section">
                <h3 className="doc-section-title">{t("vitalsTitle")}</h3>
                <div className="doc-vitals-grid">
                  <div className="doc-vital-card">
                    <div className="doc-vital-label">{t("bloodPressure")}</div>
                    <div className="doc-vital-value">
                      {selectedPatient.bp_systolic && selectedPatient.bp_diastolic
                        ? `${selectedPatient.bp_systolic}/${selectedPatient.bp_diastolic} mmHg`
                        : t("notRecorded")}
                    </div>
                  </div>
                  <div className="doc-vital-card">
                    <div className="doc-vital-label">{t("lastVisit")}</div>
                    <div className="doc-vital-value">{selectedPatient.last_visit || "—"}</div>
                  </div>
                  <div className="doc-vital-card">
                    <div className="doc-vital-label">{t("ironAdherence")}</div>
                    <div className="doc-vital-value">
                      {selectedPatient.iron_missed_weeks
                        ? t("missedWeeks", { n: selectedPatient.iron_missed_weeks })
                        : t("onTrack")}
                    </div>
                  </div>
                  <div className="doc-vital-card">
                    <div className="doc-vital-label">{t("immunization")}</div>
                    <div className="doc-vital-value">
                      {selectedPatient.vaccine_due ? t("vaccineDue") : t("upToDate")}
                    </div>
                  </div>
                </div>
              </section>

              {/* Active Risk Flags */}
              <section className="doc-section">
                <h3 className="doc-section-title">{t("activeRiskFlags")}</h3>
                <div className="tag-row">
                  {(selectedPatient.risk?.rules || []).length === 0 &&
                  (selectedPatient.symptoms || []).length === 0 ? (
                    <span className="status-tag green">{t("noRiskFlags")}</span>
                  ) : (
                    (selectedPatient.risk?.rules || []).map((rule) => (
                      <span
                        key={rule.id}
                        className={`status-tag ${selectedPatient.risk?.level === "red" ? "red" : "amber"}`}
                      >
                        {rule.id}: {rule.reason}
                      </span>
                    ))
                  )}
                </div>
              </section>

              {/* Clinical Consultation & Prescription */}
              <section className="doc-section doc-rx-section">
                <div className="doc-rx-header">
                  <div className="doc-rx-title-row">
                    <IconRx size={18} />
                    <h3 className="doc-section-title" style={{ margin: 0 }}>{t("docConsultRxTitle")}</h3>
                    {activeAssignment && (
                      <span className={`doc-priority-pill${activeAssignment.priority === "emergency" ? " red" : " green"}`}>
                        {activeAssignment.priority === "emergency" ? t("docEmergencyBadge") : t("docRoutineBadge")}
                      </span>
                    )}
                  </div>
                  {activeAssignment && (
                    <div className="doc-rx-meta">
                      {t("docAllottedLabel")}: <strong>{formatTimestamp(activeAssignment.created_at)}</strong>
                      {activeAssignment.specialty && <> · {activeAssignment.specialty}</>}
                    </div>
                  )}
                </div>

                <div className="doc-rx-fields">
                  {/* Clinical Assessment */}
                  <div className="doc-field-group">
                    <div className="doc-field-label-row">
                      <label htmlFor="doc-consult-note" className="doc-field-label">
                        {t("docClinicalAssess")}
                      </label>
                      {voice && (
                        <button
                          type="button"
                          className={`btn btn-sm${voice.listening && dictatingField === "note" ? " btn-danger" : " btn-secondary"}`}
                          onClick={() => toggleDictation("note")}
                        >
                          {voice.listening && dictatingField === "note" ? <IconStop size={12} /> : <IconMic size={12} />}
                          {voice.listening && dictatingField === "note" ? t("docStopDictateBtn") : t("docSpeakBtn")}
                        </button>
                      )}
                    </div>
                    {voice?.listening && dictatingField === "note" && (
                      <div className="doc-mic-row">
                        <div className="mic-meter-wrap"><div className="mic-meter-fill" style={{ width: `${Math.max(10, voice.micLevel)}%` }} /></div>
                        <span className="doc-listening-label">{t("listening")}</span>
                      </div>
                    )}
                    <textarea
                      id="doc-consult-note"
                      className="textarea-clinical"
                      style={{ minHeight: 90 }}
                      value={consultNote}
                      onChange={(e) => setConsultNote(e.target.value)}
                      placeholder={t("docAssessPlaceholder")}
                    />
                  </div>

                  {/* Prescribed Medicines */}
                  <div className="doc-field-group">
                    <div className="doc-field-label-row">
                      <label htmlFor="doc-rx-meds" className="doc-field-label">
                        {t("docPrescribedMeds")}
                      </label>
                      {voice && (
                        <button
                          type="button"
                          className={`btn btn-sm${voice.listening && dictatingField === "meds" ? " btn-danger" : " btn-secondary"}`}
                          onClick={() => toggleDictation("meds")}
                        >
                          {voice.listening && dictatingField === "meds" ? <IconStop size={12} /> : <IconMic size={12} />}
                          {voice.listening && dictatingField === "meds" ? t("docStopDictateBtn") : t("docSpeakRxBtn")}
                        </button>
                      )}
                    </div>
                    {voice?.listening && dictatingField === "meds" && (
                      <div className="doc-mic-row">
                        <div className="mic-meter-wrap"><div className="mic-meter-fill" style={{ width: `${Math.max(10, voice.micLevel)}%` }} /></div>
                        <span className="doc-listening-label">{t("listening")}</span>
                      </div>
                    )}
                    <textarea
                      id="doc-rx-meds"
                      className="textarea-clinical"
                      style={{ minHeight: 90 }}
                      value={prescribedMeds}
                      onChange={(e) => setPrescribedMeds(e.target.value)}
                      placeholder={t("docMedsPlaceholder")}
                    />
                  </div>
                </div>

                <div className="doc-rx-actions">
                  {activeAssignment && activeAssignment.status === "waiting" && (
                    <button
                      type="button"
                      className="btn btn-secondary"
                      disabled={saveBusy}
                      onClick={() => handleSaveConsult("in_consultation")}
                    >
                      {t("docSaveDraft")}
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn"
                    disabled={saveBusy || (!consultNote.trim() && !prescribedMeds.trim())}
                    onClick={() => handleSaveConsult("completed")}
                  >
                    <IconCheck size={15} />
                    {saveBusy ? t("docSaving") : t("docSaveSendBtn")}
                  </button>
                </div>
              </section>

              {/* Longitudinal Visit History */}
              <section className="doc-section">
                <h3 className="doc-section-title">
                  {t("docVisitHistory")}
                  <span className="doc-count-badge">{(selectedPatient.visit_history || []).length}</span>
                </h3>
                {(selectedPatient.visit_history || []).length === 0 ? (
                  <p className="small muted">{t("docNoVisits")}</p>
                ) : (
                  <div className="doc-history-list">
                    {selectedPatient.visit_history.map((v, idx) => (
                      <div className="doc-history-row" key={`${v.date}-${idx}`}>
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div className="doc-history-date">
                            {v.date}
                            {v.bp_systolic && v.bp_diastolic ? ` · BP ${v.bp_systolic}/${v.bp_diastolic}` : ""}
                          </div>
                          {v.transcript && (
                            <div className="doc-history-note">&quot;{v.transcript}&quot;</div>
                          )}
                          {(v.symptoms || []).length > 0 && (
                            <div className="doc-history-symptoms">
                              {t("symptomsLabel")}: {v.symptoms.map((s) => (t(`sym_${s}`) !== `sym_${s}` ? t(`sym_${s}`) : s)).join(", ")}
                            </div>
                          )}
                        </div>
                        <RiskBadge level={v.level || "green"} language={language} />
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Previous Doctor Consultations */}
              {(selectedPatient.doctor_consultations || []).some((c) => c.doctor_note || c.prescribed_medicines) && (
                <section className="doc-section">
                  <h3 className="doc-section-title">{t("docPrevConsults")}</h3>
                  <div className="doc-history-list">
                    {selectedPatient.doctor_consultations
                      .filter((c) => c.doctor_note || c.prescribed_medicines)
                      .map((c) => (
                        <div className="doc-history-row" key={c.id}>
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="doc-history-date">{c.doctor_name} · {c.specialty}</div>
                            {c.doctor_note && (
                              <div className="small" style={{ marginTop: 3 }}>
                                <strong>{t("rxDoctorAssessment")}:</strong> {c.doctor_note}
                              </div>
                            )}
                            {c.prescribed_medicines && (
                              <div className="small" style={{ marginTop: 3, color: "var(--color-primary-dark)" }}>
                                <strong>Rx:</strong> {c.prescribed_medicines}
                              </div>
                            )}
                            <div className="small muted" style={{ marginTop: 3 }}>
                              {formatTimestamp(c.updated_at || c.created_at)}
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </section>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
