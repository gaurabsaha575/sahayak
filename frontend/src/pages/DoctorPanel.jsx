import { useEffect, useState } from "react";
import {
  getDoctorQueue,
  lookupPatientBySahayakId,
  updateDoctorQueueItem,
} from "../api/client.js";
import {
  IconCheck,
  IconMapPin,
  IconPhone,
  IconSearch,
  IconShieldAlert,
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
  refreshTick,
  showToast,
}) {
  const t = useT(language);
  const [queueData, setQueueData] = useState({ queue: [], counts: {} });
  const [scope, setScope] = useState("mine"); // "mine" | "all"
  const [filterPriority, setFilterPriority] = useState("all"); // "all" | "emergency" | "routine"
  const [filterStatus, setFilterStatus] = useState("active"); // "active" | "completed" | "all"
  const [lookupQuery, setLookupQuery] = useState("");
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [activeAssignment, setActiveAssignment] = useState(null);
  const [consultNote, setConsultNote] = useState("");
  const [lookupBusy, setLookupBusy] = useState(false);
  const [saveBusy, setSaveBusy] = useState(false);
  const [err, setErr] = useState("");

  const loadQueue = () => {
    setErr("");
    getDoctorQueue({ mine: scope === "mine" })
      .then((data) => {
        setQueueData(data);
        // Auto-select top priority patient if nothing selected yet
        if (!selectedPatient && data.queue?.length) {
          const top = data.queue[0];
          setActiveAssignment(top);
          setConsultNote(top.doctor_note || "");
          lookupPatientBySahayakId(top.sahayak_id || top.patient_id)
            .then((res) => setSelectedPatient(res.patient))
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
      setActiveAssignment(matchingQueue || null);
      setConsultNote(matchingQueue?.doctor_note || "");
    } catch (e) {
      setErr(e.message);
    } finally {
      setLookupBusy(false);
    }
  };

  const openFromQueue = async (item) => {
    setErr("");
    setActiveAssignment(item);
    setConsultNote(item.doctor_note || "");
    try {
      const res = await lookupPatientBySahayakId(item.sahayak_id || item.patient_id);
      setSelectedPatient(res.patient);
    } catch (e) {
      setErr(e.message);
    }
  };

  const handleStatusUpdate = async (assignmentId, nextStatus) => {
    setSaveBusy(true);
    setErr("");
    try {
      const res = await updateDoctorQueueItem(assignmentId, {
        status: nextStatus,
        doctor_note: consultNote,
      });
      setActiveAssignment(res.assignment);
      showToast?.(
        nextStatus === "completed"
          ? "Consultation marked completed"
          : "Consultation updated"
      );
      loadQueue();
      if (selectedPatient?.id) {
        lookupPatientBySahayakId(selectedPatient.sahayak_id || selectedPatient.id)
          .then((d) => setSelectedPatient(d.patient))
          .catch(() => {});
      }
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
    <div>
      {/* Doctor Header Banner */}
      <section className="doctor-banner">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
          <div>
            <div className="briefing-kicker">
              <IconStethoscope size={14} /> DOCTOR CONSULTATION PANEL
            </div>
            <h1 style={{ margin: "6px 0 4px", fontSize: "clamp(1.35rem, 1rem + 1vw, 1.75rem)", color: "#fff" }}>
              {user?.name || "Doctor"}
            </h1>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", color: "rgba(255,255,255,.85)", fontSize: "0.88rem" }}>
              <span>{user?.specialty || "General Medicine"}</span>
              {user?.hospital && (
                <>
                  <span>·</span>
                  <span>{user.hospital}</span>
                </>
              )}
            </div>
          </div>

          <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 6 }}>
            <span className="sahayak-id-tag light">
              Doctor ID: {user?.sahayak_id || user?.id || "SHK-D"}
            </span>
          </div>
        </div>

        {/* Sahayak ID Instant Lookup Bar */}
        <form onSubmit={handleLookup} className="doctor-lookup-form">
          <div className="search-box" style={{ flex: 1, background: "#fff", color: "var(--ink)" }}>
            <IconSearch size={16} />
            <input
              className="search-input"
              type="search"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Enter Patient Sahayak ID (e.g. SHK-P-0001), name, or phone..."
              aria-label="Lookup Patient by Sahayak ID"
            />
          </div>
          <button
            type="submit"
            className="btn"
            style={{ background: "#064e41", border: "1px solid rgba(255,255,255,.3)" }}
            disabled={lookupBusy || !lookupQuery.trim()}
          >
            {lookupBusy ? "Searching..." : "Open Medical Record"}
          </button>
        </form>
      </section>

      {/* KPI Strip */}
      <div className="kpi-row" style={{ marginBottom: 20 }}>
        <div className="kpi-card red">
          <div className="kpi-label">Emergency Priority</div>
          <div className="kpi-value">{counts.emergency_waiting ?? 0}</div>
        </div>
        <div className="kpi-card amber">
          <div className="kpi-label">Waiting Queue</div>
          <div className="kpi-value">{counts.total_waiting ?? 0}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">In Consultation</div>
          <div className="kpi-value">{counts.in_consultation ?? 0}</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-label">Completed</div>
          <div className="kpi-value">{counts.completed ?? 0}</div>
        </div>
      </div>

      {err && (
        <div className="alert-banner error">
          <span>{err}</span>
        </div>
      )}

      {/* Master-Detail: Priority Patient Queue + Full Medical History */}
      <div className="master-detail">
        {/* Left: Priority Patient Queue */}
        <div>
          <div className="section-heading">
            <h2>Patient Queue ({visibleQueue.length})</h2>
            <div className="chip-row">
              <button
                type="button"
                className={`filter-chip${scope === "mine" ? " active" : ""}`}
                onClick={() => setScope("mine")}
              >
                My Specialty
              </button>
              <button
                type="button"
                className={`filter-chip${scope === "all" ? " active" : ""}`}
                onClick={() => setScope("all")}
              >
                All Hospital
              </button>
            </div>
          </div>

          <div className="chip-row" style={{ marginBottom: 14 }}>
            {[
              ["all", "All"],
              ["emergency", "Emergency First"],
              ["routine", "Routine Visits"],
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
            <span className="muted" style={{ padding: "0 2px" }}>|</span>
            {[
              ["active", "Active"],
              ["completed", "Completed"],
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

          {visibleQueue.length === 0 ? (
            <div className="card empty-state">
              <h3>No patients in this queue</h3>
              <p className="small muted">Use the Sahayak ID search above to pull up any patient record.</p>
            </div>
          ) : (
            <div className="patient-list">
              {visibleQueue.map((item) => {
                const isEmergency = item.priority === "emergency";
                const isSelected =
                  activeAssignment?.id === item.id ||
                  selectedPatient?.id === item.patient_id;
                return (
                  <article
                    key={item.id}
                    className={`patient-card triage-${isEmergency ? "red" : "green"}${isSelected ? " selected" : ""}`}
                  >
                    <button
                      type="button"
                      className="queue-card-btn"
                      onClick={() => openFromQueue(item)}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, width: "100%" }}>
                        <div style={{ minWidth: 0, textAlign: "left" }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                            <strong style={{ fontSize: "1.02rem" }}>{item.patient_name}</strong>
                            <span className="sahayak-id-tag">{item.sahayak_id}</span>
                          </div>
                          <div className="patient-meta" style={{ marginTop: 4 }}>
                            <span><IconMapPin size={12} /> {item.village || "—"}</span>
                            <span>·</span>
                            <span>{item.specialty}</span>
                          </div>
                          <div className="small muted" style={{ marginTop: 4 }}>
                            Allotted: {formatTimestamp(item.created_at)}
                          </div>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4, flexShrink: 0 }}>
                          {isEmergency ? (
                            <span className="status-tag red">
                              <IconShieldAlert size={11} /> EMERGENCY
                            </span>
                          ) : (
                            <span className="status-tag green">ROUTINE</span>
                          )}
                          <span className="small muted" style={{ fontSize: "0.7rem", textTransform: "uppercase", fontWeight: 700 }}>
                            {item.status.replace("_", " ")}
                          </span>
                        </div>
                      </div>

                      {(item.bp_systolic || (item.reason_codes || []).length > 0) && (
                        <div className="tag-row" style={{ marginTop: 10, marginBottom: 0 }}>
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
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Complete Medical History & Doctor Consultation */}
        <div className="detail-pane">
          {!selectedPatient ? (
            <div className="card empty-state">
              <h3>Select a patient or enter a Sahayak ID</h3>
              <p className="small muted">
                Full vitals, ASHA visit timeline, and clinical alerts will appear here.
              </p>
            </div>
          ) : (
            <section className={`detail-card triage-${selectedPatient.risk?.level || "green"}`}>
              <div className="detail-header">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <h2 style={{ margin: 0, fontSize: "1.3rem" }}>{selectedPatient.name}</h2>
                    <span className="sahayak-id-tag">{selectedPatient.sahayak_id}</span>
                  </div>
                  <div className="patient-meta" style={{ marginTop: 6 }}>
                    <span><IconMapPin size={13} /> {selectedPatient.village || "—"}</span>
                    <span>·</span>
                    <span>{formatCategoryDetail(selectedPatient, t)}</span>
                    {selectedPatient.phone && (
                      <>
                        <span>·</span>
                        <a href={`tel:${selectedPatient.phone.replace(/\s+/g, "")}`} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <IconPhone size={13} /> {selectedPatient.phone}
                        </a>
                      </>
                    )}
                  </div>
                </div>
                <RiskBadge level={selectedPatient.risk?.level || "green"} language={language} />
              </div>

              {/* Vitals */}
              <div className="vitals-grid">
                <div className="vital-box">
                  <div className="vital-label">{t("bloodPressure")}</div>
                  <div className="vital-value">
                    {selectedPatient.bp_systolic && selectedPatient.bp_diastolic
                      ? `${selectedPatient.bp_systolic}/${selectedPatient.bp_diastolic} mmHg`
                      : t("notRecorded")}
                  </div>
                </div>
                <div className="vital-box">
                  <div className="vital-label">{t("lastVisit")}</div>
                  <div className="vital-value">{selectedPatient.last_visit || "—"}</div>
                </div>
                <div className="vital-box">
                  <div className="vital-label">{t("ironAdherence")}</div>
                  <div className="vital-value">
                    {selectedPatient.iron_missed_weeks
                      ? t("missedWeeks", { n: selectedPatient.iron_missed_weeks })
                      : t("onTrack")}
                  </div>
                </div>
                <div className="vital-box">
                  <div className="vital-label">{t("immunization")}</div>
                  <div className="vital-value">
                    {selectedPatient.vaccine_due ? t("vaccineDue") : t("upToDate")}
                  </div>
                </div>
              </div>

              {/* Active Risk Flags */}
              <div style={{ marginTop: 12 }}>
                <div className="vital-label">{t("activeRiskFlags")}</div>
                <div className="tag-row" style={{ marginTop: 6 }}>
                  {(selectedPatient.risk?.rules || []).length === 0 &&
                  (selectedPatient.symptoms || []).length === 0 ? (
                    <span className="status-tag green">{t("noRiskFlags")}</span>
                  ) : (
                    <>
                      {(selectedPatient.risk?.rules || []).map((rule) => (
                        <span
                          key={rule.id}
                          className={`status-tag ${selectedPatient.risk?.level === "red" ? "red" : "amber"}`}
                        >
                          {rule.id}: {rule.reason}
                        </span>
                      ))}
                    </>
                  )}
                </div>
              </div>

              {/* Doctor Consultation Box (when opened from queue or active assignment exists) */}
              {activeAssignment && (
                <div
                  className="card card-compact"
                  style={{
                    marginTop: 16,
                    background: "var(--surface-subtle)",
                    boxShadow: "none",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 8 }}>
                    <div className="vital-label" style={{ margin: 0 }}>
                      Doctor Consultation · {activeAssignment.specialty}
                    </div>
                    <span className={`status-tag ${activeAssignment.priority === "emergency" ? "red" : "green"}`}>
                      {activeAssignment.priority.toUpperCase()}
                    </span>
                  </div>
                  <div className="small muted" style={{ marginBottom: 8 }}>
                    Visiting / Allotted Time: <strong>{formatTimestamp(activeAssignment.created_at)}</strong>
                  </div>

                  <label htmlFor="doc-consult-note" className="small muted">
                    Clinical Assessment, Diagnosis &amp; Orders
                  </label>
                  <textarea
                    id="doc-consult-note"
                    className="textarea-clinical"
                    style={{ minHeight: 80, marginBottom: 10 }}
                    value={consultNote}
                    onChange={(e) => setConsultNote(e.target.value)}
                    placeholder="Record clinical findings, prescribed treatment, or referral instructions..."
                  />

                  <div className="quick-actions">
                    {activeAssignment.status === "waiting" && (
                      <button
                        type="button"
                        className="btn btn-secondary"
                        disabled={saveBusy}
                        onClick={() => handleStatusUpdate(activeAssignment.id, "in_consultation")}
                      >
                        Start Consultation
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn"
                      disabled={saveBusy}
                      onClick={() => handleStatusUpdate(activeAssignment.id, "completed")}
                    >
                      <IconCheck size={15} /> Complete Consultation
                    </button>
                  </div>
                </div>
              )}

              {/* Longitudinal Visit History */}
              <div style={{ marginTop: 18 }}>
                <div className="vital-label" style={{ marginBottom: 8 }}>
                  Medical &amp; ASHA Visit History ({(selectedPatient.visit_history || []).length})
                </div>
                {(selectedPatient.visit_history || []).length === 0 ? (
                  <p className="small muted">No recorded visits yet.</p>
                ) : (
                  <div className="kv-list">
                    {selectedPatient.visit_history.map((v, idx) => (
                      <div className="kv-row" key={`${v.date}-${idx}`}>
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: "0.9rem" }}>
                            {v.date} {v.bp_systolic && v.bp_diastolic ? `· BP ${v.bp_systolic}/${v.bp_diastolic}` : ""}
                          </div>
                          {v.transcript && (
                            <div className="small muted" style={{ marginTop: 2 }}>
                              &quot;{v.transcript}&quot;
                            </div>
                          )}
                          {(v.symptoms || []).length > 0 && (
                            <div className="small muted" style={{ marginTop: 2 }}>
                              Symptoms: {v.symptoms.join(", ")}
                            </div>
                          )}
                        </div>
                        <RiskBadge level={v.level || "green"} language={language} />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Previous Doctor Notes */}
              {(selectedPatient.doctor_consultations || []).some((c) => c.doctor_note) && (
                <div style={{ marginTop: 16 }}>
                  <div className="vital-label" style={{ marginBottom: 8 }}>
                    Previous Doctor Notes
                  </div>
                  <div className="kv-list">
                    {selectedPatient.doctor_consultations
                      .filter((c) => c.doctor_note)
                      .map((c) => (
                        <div className="kv-row" key={c.id}>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: "0.88rem" }}>
                              {c.doctor_name} ({c.specialty})
                            </div>
                            <div className="small" style={{ marginTop: 2 }}>{c.doctor_note}</div>
                            <div className="small muted" style={{ marginTop: 2 }}>
                              {formatTimestamp(c.updated_at || c.created_at)}
                            </div>
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
