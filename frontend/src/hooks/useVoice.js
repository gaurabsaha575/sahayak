import { useCallback, useEffect, useRef, useState } from "react";

export const LOCALE = {
  en: "en-IN",
  hi: "hi-IN",
  kn: "kn-IN",
  ta: "ta-IN",
  te: "te-IN",
};

function splitSentences(text) {
  const parts = (text || "")
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return parts.length ? parts : [text];
}

function normLang(lang = "") {
  return lang.toLowerCase().replace(/_/g, "-");
}

function scoreIndianVoice(v, targetLocale, prefix) {
  const lang = normLang(v.lang);
  const name = (v.name || "").toLowerCase();
  let score = 0;

  if (lang === targetLocale) score += 100;
  else if (lang.startsWith(`${prefix}-`) || lang === prefix) score += 70;
  else if (lang === "en-in" || name.includes("india") || name.includes("indian")) score += 45;
  else if (lang.startsWith("en")) score += 10;

  // Prefer natural / neural / Google / Edge Indian voices over legacy desktop TTS
  if (name.includes("natural") || name.includes("neural") || name.includes("online")) score += 40;
  if (name.includes("google")) score += 32;
  if (/(neerja|swara|kavya|sapna|shruti|veena|lekha|heera|priya|ananya|aditi|raveena|kanya)/.test(name)) {
    score += 24;
  } else if (/(prabhat|madhur|rishi|ravi|hemant|kalpana)/.test(name)) {
    score += 14;
  }
  if (name.includes("india") || name.includes("indian") || name.includes("-in")) score += 12;
  if (name.includes("espeak")) score -= 40;

  return score;
}

function pickVoice(voices, langCode) {
  if (!voices.length) return { voice: null, native: true };
  const targetLocale = normLang(LOCALE[langCode] || "en-IN");
  const prefix = targetLocale.split("-")[0];

  const nativeMatches = voices.filter((v) => {
    const lang = normLang(v.lang);
    return lang === targetLocale || lang.startsWith(`${prefix}-`) || lang === prefix;
  });

  if (nativeMatches.length) {
    const sorted = [...nativeMatches].sort(
      (a, b) => scoreIndianVoice(b, targetLocale, prefix) - scoreIndianVoice(a, targetLocale, prefix)
    );
    return { voice: sorted[0], native: true };
  }

  // Fallback: pick the best Indian English voice available on the device
  const sortedFallback = [...voices].sort(
    (a, b) => scoreIndianVoice(b, "en-in", "en") - scoreIndianVoice(a, "en-in", "en")
  );
  return { voice: sortedFallback[0], native: prefix === "en" };
}

function pickLocalFallbackVoice(voices) {
  if (!voices.length) return null;
  const localOrEn = voices.filter((v) => v.localService || normLang(v.lang).startsWith("en"));
  const pool = localOrEn.length ? localOrEn : voices;
  return [...pool].sort((a, b) => {
    const localBonus = (b.localService ? 15 : 0) - (a.localService ? 15 : 0);
    return localBonus + scoreIndianVoice(b, "en-in", "en") - scoreIndianVoice(a, "en-in", "en");
  })[0];
}

export function useVoice(defaultLanguage = "en") {
  const [voices, setVoices] = useState(() =>
    typeof window !== "undefined" && window.speechSynthesis
      ? window.speechSynthesis.getVoices()
      : []
  );
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [rate, setRate] = useState(1.0);
  const [micLevel, setMicLevel] = useState(0);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState("");
  const [voiceNotice, setVoiceNotice] = useState("");
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(-1);

  const recRef = useRef(null);
  const speakSessionRef = useRef(0);
  const timerRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const audioStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);

  const SR =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  useEffect(() => {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => synth.removeEventListener?.("voiceschanged", load);
  }, []);

  const cleanupMicMeter = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    setMicLevel(0);
    if (audioStreamRef.current) {
      audioStreamRef.current.getTracks().forEach((t) => t.stop());
      audioStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    speakSessionRef.current += 1;
    if (timerRef.current) clearTimeout(timerRef.current);
    if (resumeTimerRef.current) clearInterval(resumeTimerRef.current);
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setActiveSentenceIdx(-1);
  }, []);

  const stopListening = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      // Ignore already-stopped recognition
    }
    cleanupMicMeter();
    setListening(false);
    setInterimText("");
  }, [cleanupMicMeter]);

  useEffect(() => {
    return () => {
      stop();
      stopListening();
    };
  }, [stop, stopListening]);

  const playChime = useCallback((kind = "ok") => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      const now = ctx.currentTime;
      if (kind === "alert") {
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.12);
      } else if (kind === "mic") {
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(740, now + 0.12);
      } else {
        osc.frequency.setValueAtTime(587.33, now);
        osc.frequency.setValueAtTime(783.99, now + 0.09);
      }
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.26);
      setTimeout(() => ctx.close().catch(() => {}), 350);
    } catch {
      // AudioContext blocked or unavailable
    }
  }, []);

  const hasNativeVoice = useCallback(
    (langCode = defaultLanguage) => pickVoice(voices, langCode).native,
    [voices, defaultLanguage]
  );

  const speak = useCallback(
    (text, opts = {}) => {
      const synth = window.speechSynthesis;
      if (!text || !synth) {
        setVoiceError("Speech synthesis is unavailable in this browser.");
        return;
      }

      const targetLang = opts.lang || defaultLanguage;
      const customRate = opts.rate ?? rate;
      const allVoices = voices.length ? voices : synth.getVoices();
      const { voice, native } = pickVoice(allVoices, targetLang);
      const localFallbackVoice = pickLocalFallbackVoice(allVoices);

      let spokenText = text;
      let spokenLang = LOCALE[targetLang] || "en-IN";
      let chosenVoice = voice;

      // If browser has no voice pack for regional script, use phonetic romanText (or fallbackText) on local en-IN voice so Hindi/regional speech still plays aloud!
      if (!native && allVoices.length > 0 && targetLang !== "en") {
        if (opts.romanText) {
          spokenText = opts.romanText;
          spokenLang = localFallbackVoice?.lang || "en-IN";
          chosenVoice = localFallbackVoice;
          setVoiceNotice(
            `No ${LOCALE[targetLang]} voice pack on device — speaking phonetic ${targetLang.toUpperCase()} pronunciation.`
          );
        } else if (opts.fallbackText) {
          spokenText = opts.fallbackText;
          spokenLang = localFallbackVoice?.lang || "en-IN";
          chosenVoice = localFallbackVoice;
          setVoiceNotice(
            `No ${LOCALE[targetLang]} voice pack installed — speaking fallback audio.`
          );
        } else {
          setVoiceNotice("");
        }
      } else {
        setVoiceNotice("");
      }

      setVoiceError("");
      stop();
      const sessionId = speakSessionRef.current;

      const runQueue = (queueText, qLang, qVoice) => {
        const sentences = splitSentences(queueText);
        setSpeaking(true);
        resumeTimerRef.current = setInterval(() => {
          if (synth.speaking && !synth.paused) synth.resume();
        }, 4000);

        const speakAt = (idx) => {
          if (speakSessionRef.current !== sessionId) return;
          if (idx >= sentences.length) {
            clearInterval(resumeTimerRef.current);
            setSpeaking(false);
            setActiveSentenceIdx(-1);
            return;
          }
          setActiveSentenceIdx(idx);
          const u = new SpeechSynthesisUtterance(sentences[idx]);
          u.lang = qLang;
          if (qVoice) u.voice = qVoice;
          u.rate = customRate;
          u.pitch = 1.0;
          u.volume = 1.0;

          let started = false;
          let fallbackTriggered = false;
          const triggerFallback = () => {
            if (fallbackTriggered || speakSessionRef.current !== sessionId) return;
            fallbackTriggered = true;
            // If a remote regional voice (e.g. Google हिन्दी) failed offline, automatically retry with local phonetic/fallback voice!
            const altText = opts.romanText || opts.fallbackText;
            if (idx === 0 && altText && qVoice !== localFallbackVoice && localFallbackVoice) {
              synth.cancel();
              setVoiceNotice("Regional cloud voice unavailable — switched to local audio fallback.");
              setTimeout(() => {
                if (speakSessionRef.current === sessionId) {
                  runQueue(altText, localFallbackVoice.lang || "en-IN", localFallbackVoice);
                }
              }, 50);
              return;
            }
            clearInterval(resumeTimerRef.current);
            setSpeaking(false);
            setActiveSentenceIdx(-1);
          };

          const startGuard = setTimeout(() => {
            if (!started && speakSessionRef.current === sessionId) {
              triggerFallback();
            }
          }, 1100);

          u.onstart = () => {
            started = true;
            clearTimeout(startGuard);
          };
          u.onend = () => {
            clearTimeout(startGuard);
            if (!fallbackTriggered) speakAt(idx + 1);
          };
          u.onerror = () => {
            clearTimeout(startGuard);
            triggerFallback();
          };
          synth.speak(u);
        };

        speakAt(0);
      };

      timerRef.current = setTimeout(() => {
        if (speakSessionRef.current !== sessionId) return;
        runQueue(spokenText, spokenLang, chosenVoice);
      }, 65);
    },
    [defaultLanguage, rate, voices, stop]
  );

  const startMicMeter = useCallback(async () => {
    try {
      if (!navigator.mediaDevices?.getUserMedia) return;
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioStreamRef.current = stream;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        if (!audioStreamRef.current) return;
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i];
        const avg = Math.min(100, Math.round((sum / data.length) * 1.8));
        setMicLevel(avg);
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Mic meter optional
    }
  }, []);

  const listen = useCallback(
    (optsOrCallback, legacyLang) => {
      const opts =
        typeof optsOrCallback === "function"
          ? { onFinal: optsOrCallback, onResult: optsOrCallback, lang: legacyLang }
          : optsOrCallback || {};

      setVoiceError("");
      if (!SR) {
        setVoiceError(
          "Live speech recognition requires Chrome or Microsoft Edge. You can type or tap quick clinical tags below."
        );
        return;
      }

      if (listening) {
        stopListening();
        return;
      }

      const r = new SR();
      const targetLang = opts.lang || defaultLanguage;
      r.lang = LOCALE[targetLang] || "en-IN";
      r.continuous = opts.continuous ?? true;
      r.interimResults = true;
      r.maxAlternatives = 1;

      let committed = "";

      r.onstart = () => {
        playChime("mic");
        startMicMeter();
      };

      r.onresult = (e) => {
        let interim = "";
        let newlyFinal = "";
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const chunk = e.results[i][0].transcript;
          if (e.results[i].isFinal) {
            newlyFinal += (newlyFinal ? " " : "") + chunk.trim();
          } else {
            interim += (interim ? " " : "") + chunk;
          }
        }
        if (newlyFinal) {
          committed = committed ? `${committed} ${newlyFinal}` : newlyFinal;
          opts.onFinal?.(committed, newlyFinal);
        }
        setInterimText(interim);
        opts.onInterim?.(committed, interim);
      };

      r.onerror = (e) => {
        const map = {
          "not-allowed": "Microphone access denied. Allow microphone permission in your browser.",
          "no-speech": "No speech detected. Speak closer to the microphone and try again.",
          "audio-capture": "No working microphone detected on this device.",
          network: "Speech service network error. Check internet or type clinical notes.",
          aborted: "",
        };
        const msg = map[e.error] ?? `Voice input error (${e.error}).`;
        if (msg) setVoiceError(msg);
        cleanupMicMeter();
        setListening(false);
        setInterimText("");
      };

      r.onend = () => {
        cleanupMicMeter();
        setListening(false);
        setInterimText("");
        opts.onEnd?.(committed);
      };

      recRef.current = r;
      setListening(true);
      try {
        r.start();
      } catch (err) {
        setListening(false);
        setVoiceError(err?.message || "Could not start microphone.");
      }
    },
    [SR, defaultLanguage, listening, stopListening, playChime, startMicMeter, cleanupMicMeter]
  );

  return {
    speak,
    stop,
    speaking,
    activeSentenceIdx,
    rate,
    setRate,
    listen,
    stopListening,
    listening,
    interimText,
    micLevel,
    voiceError,
    setVoiceError,
    voiceNotice,
    hasNativeVoice,
    voicesCount: voices.length,
    playChime,
    supported: !!SR,
  };
}
