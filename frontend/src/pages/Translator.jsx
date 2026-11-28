import { useEffect, useState } from "react";
import { browserTranslate, getTranslatorPhrases, translateText } from "../api/client.js";
import {
  IconMic,
  IconStop,
  IconStethoscope,
  IconSwap,
  IconVolume,
} from "../components/Icons.jsx";
import { LANG_NAMES, useT } from "../i18n/translations.js";

export default function Translator({ language = "en", voice, onSendToVisit }) {
  const t = useT(language);
  const [ashaLang, setAshaLang] = useState(language);
  const [patientLang, setPatientLang] = useState(language === "kn" ? "hi" : "kn");
  const [autoSpeak, setAutoSpeak] = useState(true);

  const [ashaInput, setAshaInput] = useState("");
  const [patientInput, setPatientInput] = useState("");
  const [activeSpeaker, setActiveSpeaker] = useState(null);
  const [translating, setTranslating] = useState(false);
  const [phrases, setPhrases] = useState([]);
  const [history, setHistory] = useState([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    setAshaLang(language);
    setPatientLang((prev) => (prev === language ? (language === "kn" ? "hi" : "kn") : prev));
  }, [language]);

  useEffect(() => {
    getTranslatorPhrases()
      .then((d) => setPhrases(d.phrases || []))
      .catch(() => {});
  }, []);

  const runTranslate = async (speaker, text) => {
    const clean = (text || "").trim();
    if (!clean) return;
    setErr("");
    setTranslating(true);
    const source_lang = speaker === "asha" ? ashaLang : patientLang;
    const target_lang = speaker === "asha" ? patientLang : ashaLang;

    try {
      // ── Step 1: Try browser-side Google Translate (fastest, most accurate) ──
      // This runs directly from the user's browser, bypassing any backend network limits.
      const browserResult = await browserTranslate(clean, source_lang, target_lang);

      if (browserResult && browserResult.toLowerCase() !== clean.toLowerCase()) {
        // Get English gloss too if source isn't English
        const englishGloss =
          source_lang === "en"
            ? clean
            : (await browserTranslate(clean, source_lang, "en")) || clean;
        const entry = {
          id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          speaker,
          source_lang,
          target_lang,
          original: clean,
          translated: browserResult,
          english_gloss: englishGloss,
          mode: "live-translate",
        };
        setHistory((prev) => [entry, ...prev]);
        if (autoSpeak && browserResult) {
          voice.speak(browserResult, { lang: target_lang, fallbackText: englishGloss });
        }
        return;
      }

      // ── Step 2: Fallback to backend phrase bank (works fully offline) ──
      const res = await translateText(clean, source_lang, target_lang);
      const entry = {
        id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        speaker,
        source_lang,
        target_lang,
        original: clean,
        translated: res.translated,
        english_gloss: res.english_gloss || clean,
        mode: res.mode,
      };
      setHistory((prev) => [entry, ...prev]);
      if (autoSpeak && res.translated && res.mode !== "verbatim") {
        voice.speak(res.translated, {
          lang: target_lang,
          fallbackText: res.english_gloss || clean,
        });
      }
      // Show notice if we fell back to verbatim
      if (res.mode === "verbatim") {
        setErr("Could not translate — please check internet connection and try again.");
      }
    } catch (e) {
      setErr(e.message);
    } finally {
      setTranslating(false);
    }
  };

  const toggleSpeak = (speaker) => {
    const lang = speaker === "asha" ? ashaLang : patientLang;
    if (voice.listening) {
      voice.stopListening();
      setActiveSpeaker(null);
      return;
    }
    setErr("");
    if (speaker === "asha") setAshaInput("");
    else setPatientInput("");

    setActiveSpeaker(speaker);
    voice.listen({
      lang,
      continuous: true,
      onInterim: (committed, interim) => {
        const live = [committed, interim].filter(Boolean).join(" ").trim();
        if (speaker === "asha") setAshaInput(live);
        else setPatientInput(live);
      },
      onFinal: (committed) => {
        if (speaker === "asha") setAshaInput(committed);
        else setPatientInput(committed);
      },
      onEnd: (finalText) => {
        setActiveSpeaker(null);
        const clean = (finalText || "").trim();
        if (clean) {
          if (speaker === "asha") setAshaInput(clean);
          else setPatientInput(clean);
          runTranslate(speaker, clean);
        }
      },
    });
  };

  const swapLanguages = () => {
    setAshaLang(patientLang);
    setPatientLang(ashaLang);
  };

  const ashaPhrases = phrases.filter((p) => p.role === "asha");
  const patientPhrases = phrases.filter((p) => p.role === "patient");

  return (
    <div>
      <div className="adm-page-head">
        <div className="adm-page-head-left">
          <h1 className="adm-page-title">{t("transTitle")}</h1>
          <p className="adm-page-sub">{t("transSubtitle")}</p>
        </div>
      </div>

      {/* Language & auto-speak bar */}
      <div className="translator-bar">
        <div className="lang-pair">
          <div style={{ flex: 1, minWidth: 120 }}>
            <label className="vital-label" htmlFor="asha-lang-select">{t("ashaLangLabel")}</label>
            <select
              id="asha-lang-select"
              className="input-clinical"
              value={ashaLang}
              onChange={(e) => setAshaLang(e.target.value)}
            >
              {Object.entries(LANG_NAMES).map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ alignSelf: "flex-end", minHeight: 44 }}
            onClick={swapLanguages}
            aria-label={t("swap")}
          >
            <IconSwap size={15} /> {t("swap")}
          </button>

          <div style={{ flex: 1, minWidth: 120 }}>
            <label className="vital-label" htmlFor="patient-lang-select">{t("patientLangLabel")}</label>
            <select
              id="patient-lang-select"
              className="input-clinical"
              value={patientLang}
              onChange={(e) => setPatientLang(e.target.value)}
            >
              {Object.entries(LANG_NAMES).map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.875rem", fontWeight: 600, cursor: "pointer", margin: 0 }}>
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={(e) => setAutoSpeak(e.target.checked)}
            style={{ width: 18, height: 18, accentColor: "var(--color-primary)" }}
          />
          {t("autoSpeak")}
        </label>
      </div>

      {(err || voice.voiceError) && (
        <div className="alert-banner error">
          <span>{err || voice.voiceError}</span>
        </div>
      )}

      {/* Two speaker panels */}
      <div className="translator-grid">
        {/* ASHA Speaker */}
        <section className="speaker-card">
          <div className="speaker-card-head">
            <h2 style={{ margin: 0, fontSize: "1.02rem" }}>
              {t("ashaSpeaker")} ({LANG_NAMES[ashaLang]} → {LANG_NAMES[patientLang]})
            </h2>
            <button
              type="button"
              className={`btn btn-sm${voice.listening && activeSpeaker === "asha" ? " btn-danger" : ""}`}
              onClick={() => toggleSpeak("asha")}
            >
              {voice.listening && activeSpeaker === "asha" ? <IconStop size={14} /> : <IconMic size={15} />}
              {voice.listening && activeSpeaker === "asha" ? t("stopAudio") : t("speakBtn")}
            </button>
          </div>

          {voice.listening && activeSpeaker === "asha" && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <div className="mic-meter-wrap" aria-label="Microphone volume meter">
                <div className="mic-meter-fill" style={{ width: `${Math.max(10, voice.micLevel)}%` }} />
              </div>
              <span className="small" style={{ color: "var(--color-red-text)", fontWeight: 700 }}>
                {t("listening")}
              </span>
            </div>
          )}

          <textarea
            className="textarea-clinical"
            style={{ minHeight: 84 }}
            value={ashaInput}
            onChange={(e) => setAshaInput(e.target.value)}
            placeholder={`${LANG_NAMES[ashaLang]}...`}
            aria-label={t("ashaSpeaker")}
          />

          <div className="quick-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn"
              onClick={() => runTranslate("asha", ashaInput)}
              disabled={!ashaInput.trim() || translating}
            >
              {translating ? t("syncing") : t("translateToPatient")}
            </button>
            {ashaInput.trim() && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAshaInput("")}>
                {t("clear")}
              </button>
            )}
          </div>

          <div style={{ marginTop: 14 }}>
            <div className="vital-label" style={{ marginBottom: 6 }}>{t("quickAshaQ")}</div>
            <div className="chip-row">
              {ashaPhrases.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="filter-chip"
                  onClick={() => {
                    const phrase = p[ashaLang] || p.en;
                    setAshaInput(phrase);
                    runTranslate("asha", phrase);
                  }}
                >
                  {p[ashaLang] || p.en}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Patient Speaker */}
        <section className="speaker-card patient">
          <div className="speaker-card-head">
            <h2 style={{ margin: 0, fontSize: "1.02rem" }}>
              {t("patientSpeaker")} ({LANG_NAMES[patientLang]} → {LANG_NAMES[ashaLang]})
            </h2>
            <button
              type="button"
              className={`btn btn-sm${voice.listening && activeSpeaker === "patient" ? " btn-danger" : ""}`}
              style={voice.listening && activeSpeaker === "patient" ? undefined : { background: "var(--indigo-accent)" }}
              onClick={() => toggleSpeak("patient")}
            >
              {voice.listening && activeSpeaker === "patient" ? <IconStop size={14} /> : <IconMic size={15} />}
              {voice.listening && activeSpeaker === "patient" ? t("stopAudio") : t("speakBtn")}
            </button>
          </div>

          {voice.listening && activeSpeaker === "patient" && (
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <div className="mic-meter-wrap" aria-label="Microphone volume meter">
                <div className="mic-meter-fill" style={{ width: `${Math.max(10, voice.micLevel)}%` }} />
              </div>
              <span className="small" style={{ color: "var(--color-red-text)", fontWeight: 700 }}>
                {t("listening")}
              </span>
            </div>
          )}

          <textarea
            className="textarea-clinical"
            style={{ minHeight: 84 }}
            value={patientInput}
            onChange={(e) => setPatientInput(e.target.value)}
            placeholder={`${LANG_NAMES[patientLang]}...`}
            aria-label={t("patientSpeaker")}
          />

          <div className="quick-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn"
              style={{ background: "var(--indigo-accent)" }}
              onClick={() => runTranslate("patient", patientInput)}
              disabled={!patientInput.trim() || translating}
            >
              {translating ? t("syncing") : t("translateToAsha")}
            </button>
            {patientInput.trim() && (
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPatientInput("")}>
                {t("clear")}
              </button>
            )}
          </div>

          <div style={{ marginTop: 14 }}>
            <div className="vital-label" style={{ marginBottom: 6 }}>{t("quickPatientS")}</div>
            <div className="chip-row">
              {patientPhrases.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="filter-chip"
                  onClick={() => {
                    const phrase = p[patientLang] || p.en;
                    setPatientInput(phrase);
                    runTranslate("patient", phrase);
                  }}
                >
                  {p[patientLang] || p.en}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Translated Conversation */}
      <section style={{ marginTop: 22 }}>
        <div className="section-heading">
          <h2>{t("translatedConvo")} ({history.length})</h2>
          {history.length > 0 && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setHistory([])}>
              {t("clear")}
            </button>
          )}
        </div>

        {history.length > 0 && (
          <div className="convo-feed">
            {history.map((item) => (
              <article
                key={item.id}
                className={`convo-bubble ${item.speaker === "patient" ? "patient" : "asha"}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div className="vital-label">
                      {item.speaker === "asha" ? t("ashaSpeaker") : t("patientSpeaker")} ({item.source_lang.toUpperCase()} → {item.target_lang.toUpperCase()})
                    </div>
                    <div style={{ fontSize: "1.08rem", fontWeight: 700, marginTop: 4 }}>
                      {item.translated}
                    </div>
                    <div className="small muted" style={{ marginTop: 3 }}>
                      &quot;{item.original}&quot;
                    </div>
                  </div>

                  <div className="quick-actions">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        voice.speak(item.translated, {
                          lang: item.target_lang,
                          fallbackText: item.english_gloss,
                        })
                      }
                    >
                      <IconVolume size={14} /> {t("replay")}
                    </button>
                    {item.speaker === "patient" && onSendToVisit && (
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => onSendToVisit(item.english_gloss || item.original)}
                      >
                        <IconStethoscope size={14} /> {t("sendToVisit")}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
