import { useEffect, useMemo, useState } from "react";
import { getBriefing } from "../api/client.js";
import {
  IconCheck,
  IconGlobe,
  IconShieldAlert,
  IconStop,
  IconStethoscope,
  IconSun,
  IconUsers,
  IconVolume,
} from "../components/Icons.jsx";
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
    <div className="asha-shell">
      {/* ── Enterprise ASHA Briefing Header ─────────────────────────── */}
      <header className="asha-header">
        <div className="asha-header-top">
          <div className="asha-header-identity">
            <div className="asha-avatar">
              <IconSun size={22} />
            </div>
            <div>
              <div className="asha-header-kicker">{t("dailyBriefing")} · {todayFormatted}</div>
              <h1 className="asha-header-title">{t("todaysVisits")}</h1>
            </div>
          </div>

          <div className="asha-header-actions">
            <label className="asha-lang-pill">
              <IconGlobe size={14} />
              <span>{t("briefingVoice")}</span>
              <select
                className="asha-lang-select"
                aria-label={t("briefingVoice")}
                value={listenerLang}
                onChange={(e) => { voice.stop(); setListenerLang(e.target.value); }}
              >
                {Object.entries(LANG_NAMES).map(([code, label]) => (
                  <option key={code} value={code}>{label}</option>
                ))}
              </select>
            </label>

            {visits[0] && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onStartVisit?.(visits[0])}
              >
                <IconStethoscope size={14} />
                {t("startPriorityVisit")} — {visits[0].name}
              </button>
            )}
          </div>
        </div>

        {/* Spoken Briefing Summary & Audio Player */}
        <div className="asha-briefing-box">
          <p className="asha-briefing-text">{b.text}</p>
          {listenerLang !== "en" && b.text_roman && (
            <p className="asha-briefing-roman">{b.text_roman}</p>
          )}

          <div className="asha-player-bar">
            <div className="asha-player-controls">
              <button
                type="button"
                className={`btn btn-sm${voice.speaking ? " btn-danger" : ""}`}
                onClick={togglePlay}
                aria-pressed={voice.speaking}
              >
                {voice.speaking ? (
                  <>
                    <IconStop size={13} /> {t("stopAudio")}
                  </>
                ) : (
                  <><IconVolume size={15} /> {t("readAloud")}</>
                )}
              </button>

              <div className="asha-speed-group" role="group" aria-label="Playback speed">
                {[0.85, 1.0, 1.2].map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    className={`asha-speed-btn${voice.rate === spd ? " active" : ""}`}
                    onClick={() => voice.setRate(spd)}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>

            <div className="asha-voice-status">
              {voice.speaking
                ? t("speakingBriefing")
                : voice.hasNativeVoice?.(listenerLang)
                ? `${t("voiceReady")} (${listenerLang.toUpperCase()})`
                : t("voiceFallback")}
            </div>
          </div>

          {(voice.voiceError || voice.voiceNotice) && (
            <div className="asha-voice-notice">
              {voice.voiceError || voice.voiceNotice}
            </div>
          )}
        </div>

        {/* KPI Strip */}
        <div className="asha-kpi-strip">
          <div className="asha-kpi asha-kpi-red">
            <div className="asha-kpi-icon"><IconShieldAlert size={16} /></div>
            <div>
              <div className="asha-kpi-val">{counts.red}</div>
              <div className="asha-kpi-lbl">{t("redUrgent")}</div>
            </div>
          </div>
          <div className="asha-kpi asha-kpi-amber">
            <div className="asha-kpi-icon"><IconUsers size={16} /></div>
            <div>
              <div className="asha-kpi-val">{counts.amber}</div>
              <div className="asha-kpi-lbl">{t("amberFollowup")}</div>
            </div>
          </div>
          <div className="asha-kpi asha-kpi-green">
            <div className="asha-kpi-icon"><IconCheck size={16} /></div>
            <div>
              <div className="asha-kpi-val">{counts.green}</div>
              <div className="asha-kpi-lbl">{t("routine")}</div>
            </div>
          </div>
          <div className="asha-kpi">
            <div className="asha-kpi-icon"><IconStethoscope size={16} /></div>
            <div>
              <div className="asha-kpi-val">{counts.vaccine_due}</div>
              <div className="asha-kpi-lbl">{t("vaccineDue")}</div>
            </div>
          </div>
        </div>
      </header>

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
              <p className="small muted">{t("tryDifferentFilter")}</p>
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
