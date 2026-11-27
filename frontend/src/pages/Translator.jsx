import { useEffect, useState } from "react";
import { getTranslatorPhrases, translateText } from "../api/client.js";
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
  const [phrases, setPhrases] = useState([]);
  const [history, setHistory] = useState([]);
  const [err, setErr] = useState("");

  useEffect(() => {
    getTranslatorPhrases()
      .then((d) => setPhrases(d.phrases || []))
      .catch(() => {});
  }, []);

  const runTranslate = async (speaker, text) => {
    const clean = text.trim();
    if (!clean) return;
    setErr("");
    const source_lang = speaker === "asha" ? ashaLang : patientLang;
    const target_lang = speaker === "asha" ? patientLang : ashaLang;

    try {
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

      if (speaker === "asha") setAshaInput("");
      else setPatientInput("");

      if (autoSpeak && res.translated) {
        voice.speak(res.translated, {
          lang: target_lang,
          fallbackText: res.english_gloss || clean,
        });
      }
    } catch (e) {
      setErr(e.message);
    }
  };

  const toggleSpeak = (speaker) => {
    const lang = speaker === "asha" ? ashaLang : patientLang;
    if (voice.listening) {
      voice.stopListening();
      setActiveSpeaker(null);
      return;
    }
    setActiveSpeaker(speaker);
    voice.listen({
      lang,
      continuous: false,
      onFinal: (committed) => {
        if (speaker === "asha") setAshaInput(committed);
        else setPatientInput(committed);
      },
      onEnd: (committed) => {
        setActiveSpeaker(null);
        if (committed) {
          runTranslate(speaker, committed);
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
      <div className="page-header">
        <div>
          <h1 className="page-title">{t("transTitle")}</h1>
          <p className="page-subtitle">{t("transSubtitle")}</p>
        </div>
      </div>

      <div className="translator-bar">
        <div className="lang-pair">
          <div>
            <div className="vital-label">{t("ashaLangLabel")}</div>
            <select
              className="input-clinical"
              style={{ marginTop: 4, width: "auto" }}
              value={ashaLang}
              onChange={(e) => setAshaLang(e.target.value)}
              aria-label={t("ashaLangLabel")}
            >
              {Object.entries(LANG_NAMES).map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </div>

          <button
            type="button"
            className="btn btn-secondary btn-sm"
            style={{ marginTop: 16 }}
            onClick={swapLanguages}
          >
            <IconSwap size={15} /> {t("swap")}
          </button>

          <div>
            <div className="vital-label">{t("patientLangLabel")}</div>
            <select
              className="input-clinical"
              style={{ marginTop: 4, width: "auto" }}
              value={patientLang}
              onChange={(e) => setPatientLang(e.target.value)}
              aria-label={t("patientLangLabel")}
            >
              {Object.entries(LANG_NAMES).map(([code, label]) => (
                <option key={code} value={code}>{label}</option>
              ))}
            </select>
          </div>
        </div>

        <label style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: "0.875rem", fontWeight: 600, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={autoSpeak}
            onChange={(e) => setAutoSpeak(e.target.checked)}
          />
          {t("autoSpeak")}
        </label>
      </div>

      {(err || voice.voiceError) && (
        <div className="alert-banner error">
          <span>{err || voice.voiceError}</span>
        </div>
      )}

      <div className="translator-grid">
        <section className="speaker-card">
          <div className="section-heading">
            <h2>{t("ashaSpeaker")} ({ashaLang.toUpperCase()} → {patientLang.toUpperCase()})</h2>
            <button
              type="button"
              className={`mic-btn${voice.listening && activeSpeaker === "asha" ? " recording" : ""}`}
              style={{ padding: "7px 14px", fontSize: "0.82rem" }}
              onClick={() => toggleSpeak("asha")}
            >
              {voice.listening && activeSpeaker === "asha" ? <IconStop size={14} /> : <IconMic size={15} />}
              {voice.listening && activeSpeaker === "asha" ? t("stopAudio") : t("speakBtn")}
            </button>
          </div>

          <textarea
            className="textarea-clinical"
            style={{ minHeight: 80 }}
            value={ashaInput}
            onChange={(e) => setAshaInput(e.target.value)}
            placeholder={LANG_NAMES[ashaLang]}
          />

          <div className="quick-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn"
              onClick={() => runTranslate("asha", ashaInput)}
              disabled={!ashaInput.trim()}
            >
              {t("translateToPatient")}
            </button>
          </div>

          <div style={{ marginTop: 14 }}>
            <div className="vital-label" style={{ marginBottom: 6 }}>{t("quickAshaQ")}</div>
            <div className="chip-row">
              {ashaPhrases.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="filter-chip"
                  onClick={() => runTranslate("asha", p[ashaLang] || p.en)}
                >
                  {p[ashaLang] || p.en}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="speaker-card patient">
          <div className="section-heading">
            <h2>{t("patientSpeaker")} ({patientLang.toUpperCase()} → {ashaLang.toUpperCase()})</h2>
            <button
              type="button"
              className={`mic-btn${voice.listening && activeSpeaker === "patient" ? " recording" : ""}`}
              style={{ padding: "7px 14px", fontSize: "0.82rem", background: "var(--indigo-accent)" }}
              onClick={() => toggleSpeak("patient")}
            >
              {voice.listening && activeSpeaker === "patient" ? <IconStop size={14} /> : <IconMic size={15} />}
              {voice.listening && activeSpeaker === "patient" ? t("stopAudio") : t("speakBtn")}
            </button>
          </div>

          <textarea
            className="textarea-clinical"
            style={{ minHeight: 80 }}
            value={patientInput}
            onChange={(e) => setPatientInput(e.target.value)}
            placeholder={LANG_NAMES[patientLang]}
          />

          <div className="quick-actions" style={{ marginTop: 10 }}>
            <button
              type="button"
              className="btn"
              style={{ background: "var(--indigo-accent)" }}
              onClick={() => runTranslate("patient", patientInput)}
              disabled={!patientInput.trim()}
            >
              {t("translateToAsha")}
            </button>
          </div>

          <div style={{ marginTop: 14 }}>
            <div className="vital-label" style={{ marginBottom: 6 }}>{t("quickPatientS")}</div>
            <div className="chip-row">
              {patientPhrases.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className="filter-chip"
                  onClick={() => runTranslate("patient", p[patientLang] || p.en)}
                >
                  {p[patientLang] || p.en}
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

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
                className={`convo-bubble ${item.speaker === "patient" ? "patient" : ""}`}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
                  <div>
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
