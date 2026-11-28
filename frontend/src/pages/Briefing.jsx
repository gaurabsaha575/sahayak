import { useEffect, useMemo, useState } from "react";
import { getBriefing } from "../api/client.js";
import { IconGlobe, IconStop, IconSun, IconVolume } from "../components/Icons.jsx";
import PatientCard from "../components/PatientCard.jsx";
import PatientDetail from "../components/PatientDetail.jsx";
import { LANG_NAMES, useT } from "../i18n/translations.js";

export default function Briefing({ language, voice, onStartVisit, onCall, onOpenSos, refreshTick }) {
  const t = useT(language);
  const [listenerLang, setListenerLang] = useState(language);
  const [b, setB] = useState(null);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState("all");
  const [selectedId, setSelectedId] = useState(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  useEffect(() => { setListenerLang(language); }, [language]);

  useEffect(() => {
    setErr("");
    getBriefing(listenerLang)
      .then((data) => {
        setB(data);
        if (data.visits?.length) {
          setSelectedId((prev) => data.visits.some((v) => v.id === prev) ? prev : data.visits[0].id);
        }
      })
      .catch((e) => setErr(e.message));
  }, [listenerLang, refreshTick]);

  const visits = b?.visits || [];
  const filteredVisits = useMemo(() => {
    if (filter === "all") return visits;
    return visits.filter((p) => p.risk?.level === filter);
  }, [visits, filter]);

  const selectedPatient = useMemo(
    () => filteredVisits.find((p) => p.id === selectedId) || filteredVisits[0] || null,
    [filteredVisits, selectedId]
  );

  const counts = {
    total: visits.length,
    red:   visits.filter((p) => p.risk?.level === "red").length,
    amber: visits.filter((p) => p.risk?.level === "amber").length,
    green: visits.filter((p) => p.risk?.level === "green").length,
    vaccine_due: (b?.vaccine_due || []).length,
  };

  const todayFormatted = new Date().toLocaleDateString(
    listenerLang === "en" ? "en-IN" : `${listenerLang}-IN`,
    { weekday: "long", day: "numeric", month: "long" }
  );

  const togglePlay = () => {
    if (voice.speaking) { voice.stop(); return; }
    voice.speak(b.text, {
      lang: listenerLang,
      romanText: b.text_roman,
      fallbackText: b.text_en || b.text,
    });
  };

  if (err) return (
    <div className="alert-banner error"><span>{err}</span></div>
  );

  if (!b) return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className="skeleton" style={{ height: 180 }} />
      <div className="skeleton" style={{ height: 70 }} />
      <div className="skeleton" style={{ height: 70 }} />
    </div>
  );

  return (
    <div>
      {/* Audio Briefing Studio */}
      <section className="briefing-studio" aria-label={t("dailyBriefing")}>
        <div className="briefing-studio-head">
          <div className="briefing-kicker">
            <IconSun size={14} /> {t("dailyBriefing")} · {todayFormatted}
          </div>

          <label className="listener-pill">
            <IconGlobe size={13} />
            <span style={{ fontSize: "0.78rem", fontWeight: 600, opacity: .8 }}>{t("briefingVoice")}</span>
            <select
              className="listener-select"
              aria-label={t("briefingVoice")}
              value={listenerLang}
              onChange={(e) => { voice.stop(); setListenerLang(e.target.value); }}
            >
              {Object.entries(LANG_NAMES).map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </label>
        </div>

        <p className="briefing-text-hero">{b.text}</p>
        {listenerLang !== "en" && b.text_roman && (
          <p style={{ margin: "8px 0 0", fontSize: "0.84rem", color: "rgba(255,255,255,.55)", fontStyle: "italic" }}>
            {b.text_roman}
          </p>
        )}

        <div className="briefing-player-bar">
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap", flex: 1 }}>
            <button
              type="button"
              className={`audio-btn${voice.speaking ? " playing" : ""}`}
              onClick={togglePlay}
              aria-pressed={voice.speaking}
            >
              {voice.speaking ? (
                <>
                  <span className="eq-bars" aria-hidden="true"><span /><span /><span /></span>
                  <IconStop size={13} /> {t("stopAudio")}
                </>
              ) : (
                <><IconVolume size={16} /> {t("readAloud")}</>
              )}
            </button>

            <div className="speed-group" role="group" aria-label="Playback speed">
              {[0.85, 1.0, 1.2].map((spd) => (
                <button
                  key={spd}
                  type="button"
                  className={`speed-btn${voice.rate === spd ? " active" : ""}`}
                  onClick={() => voice.setRate(spd)}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>

          <div style={{ fontSize: "0.78rem", color: "rgba(255,255,255,.6)", flexShrink: 0 }}>
            {voice.speaking
              ? t("speakingBriefing")
              : voice.hasNativeVoice?.(listenerLang)
              ? `${t("voiceReady")} (${listenerLang.toUpperCase()})`
              : t("voiceFallback")}
          </div>
        </div>

        {(voice.voiceError || voice.voiceNotice) && (
          <div style={{ marginTop: 10, padding: "7px 12px", borderRadius: 8, background: "rgba(255,255,255,.12)", fontSize: "0.8rem", color: "#fef3c7" }}>
            {voice.voiceError || voice.voiceNotice}
          </div>
        )}

        {/* Summary pills */}
        <div className="briefing-pills" style={{ marginTop: 16 }}>
          {counts.red > 0 && (
            <span className="summary-chip" style={{ background: "rgba(220,38,38,.22)", color: "#fca5a5", border: "1px solid rgba(252,165,165,.3)" }}>
              {counts.red} {t("redUrgent")}
            </span>
          )}
          {counts.amber > 0 && (
            <span className="summary-chip" style={{ background: "rgba(217,119,6,.2)", color: "#fcd34d", border: "1px solid rgba(252,211,77,.25)" }}>
              {counts.amber} {t("amberFollowup")}
            </span>
          )}
          {counts.green > 0 && (
            <span className="summary-chip" style={{ background: "rgba(255,255,255,.12)", color: "rgba(255,255,255,.8)", border: "1px solid rgba(255,255,255,.15)" }}>
              {counts.green} {t("routine")}
            </span>
          )}
          {counts.vaccine_due > 0 && (
            <span className="summary-chip" style={{ background: "rgba(217,119,6,.2)", color: "#fcd34d", border: "1px solid rgba(252,211,77,.25)" }}>
              {counts.vaccine_due} {t("vaccineDue")}
            </span>
          )}

          {visits[0] && (
            <button
              type="button"
              className="btn btn-sm"
              style={{ background: "rgba(255,255,255,.18)", border: "1px solid rgba(255,255,255,.35)", color: "#fff", marginLeft: "auto" }}
              onClick={() => onStartVisit?.(visits[0])}
            >
              {t("startPriorityVisit")} — {visits[0].name}
            </button>
          )}
        </div>
      </section>

      {/* Visit list + detail */}
      <div className="master-detail">
        <div className={mobileDetailOpen ? "hide-on-mobile-when-detail" : ""}>
          <div className="section-heading">
            <h2>{t("todaysVisits")} ({visits.length})</h2>
            <div className="chip-row">
              {[
                ["all",   t("filterAll")],
                ["red",   t("filterRed")],
                ["amber", t("filterAmber")],
                ["green", t("filterRoutine")],
              ].map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  className={`filter-chip${filter === key ? " active" : ""}`}
                  onClick={() => setFilter(key)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {filteredVisits.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon"><IconSun size={24} /></div>
              <h3>{t("noVisitsMatch")}</h3>
              <p className="small muted">Try a different filter.</p>
            </div>
          ) : (
            <div className="patient-list">
              {filteredVisits.map((p) => (
                <PatientCard
                  key={p.id}
                  patient={p}
                  language={language}
                  selected={selectedPatient?.id === p.id}
                  showNextVisit
                  onSelect={(pt) => { setSelectedId(pt.id); setMobileDetailOpen(true); }}
                  onCall={onCall}
                  onStartVisit={onStartVisit}
                />
              ))}
            </div>
          )}
        </div>

        <div className={`detail-pane${mobileDetailOpen ? "" : " hide-on-mobile-when-list"}`}>
          <PatientDetail
            patient={selectedPatient}
            language={language}
            onBack={() => setMobileDetailOpen(false)}
            onStartVisit={onStartVisit}
            onCall={onCall}
            onOpenSos={onOpenSos}
          />
        </div>
      </div>
    </div>
  );
}
