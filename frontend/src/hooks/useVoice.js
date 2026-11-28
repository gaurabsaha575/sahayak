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

// Male voice name patterns to avoid
function isMaleVoice(v) {
  const name = (v.name || "").toLowerCase();
  return /(ravi|prabhat|hemant|rishi|madhur|david|mark|daniel|alex|george|\bmale\b)/.test(name);
}

// Prefer natural Indian female voices — Google online voices for regional langs are best
function isPreferredFemaleVoice(v) {
  const name = (v.name || "").toLowerCase();
  // Google online voices for Indian languages (Chrome) — these sound most natural
  if (/google\s+(हिन्दी|hindi|kannada|tamil|telugu|bengali|marathi|gujarati|malayalam)/i.test(name)) return true;
  // Microsoft natural voices (Edge)
  if (/neerja|swara|heera|kavya|sapna|shruti|veena|lekha|priya|ananya|aditi|raveena|kalpana/.test(name)) return true;
  // Generic female markers
  if (/\bfemale\b|samantha|zira/.test(name)) return true;
  return false;
}

function pickBest(list) {
  if (!list.length) return null;
  // Priority: preferred Indian female → any non-male → first
  return (
    list.find((v) => isPreferredFemaleVoice(v) && !isMaleVoice(v)) ||
    list.find((v) => !isMaleVoice(v)) ||
    list[0]
  );
}

function pickVoice(voices, langCode) {
  if (!voices.length) return { voice: null, native: false };
  const targetLocale = normLang(LOCALE[langCode] || "en-IN");
  const prefix = targetLocale.split("-")[0]; // "hi", "kn", "ta", "te", "en"

  // 1. Exact locale match (e.g. "hi-in")
  const exactMatches = voices.filter((v) => normLang(v.lang) === targetLocale);
  if (exactMatches.length) return { voice: pickBest(exactMatches), native: true };

  // 2. Same language prefix (e.g. "hi-*")
  const prefixMatches = voices.filter((v) => normLang(v.lang).startsWith(prefix + "-") || normLang(v.lang) === prefix);
  if (prefixMatches.length) return { voice: pickBest(prefixMatches), native: true };

  // 3. No native voice found — return null voice so browser uses online cloud voice for the lang
  //    DO NOT fall back to English voice here; we set u.lang and let the browser decide.
  return { voice: null, native: false };
}

function pickIndianFemaleEnVoice(voices) {
  // Best Indian-accented English female for fallback narration
  const enIn = voices.filter((v) => normLang(v.lang) === "en-in");
  if (enIn.length) return pickBest(enIn) || enIn[0];
  const enLocal = voices.filter((v) => normLang(v.lang).startsWith("en") && v.localService);
  if (enLocal.length) return pickBest(enLocal);
  const enAny = voices.filter((v) => normLang(v.lang).startsWith("en"));
  return pickBest(enAny) || voices[0] || null;
}

// Keep for compatibility with old callers
function pickLocalFallbackVoice(voices) {
  return pickIndianFemaleEnVoice(voices);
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
      const { voice } = pickVoice(allVoices, targetLang);
      const localFallbackVoice = pickLocalFallbackVoice(allVoices);

      // Always speak in the requested language — set lang on utterance so the browser
      // uses its online/cloud voice (e.g. Google हिन्दी, Google Kannada) when no local
      // voice pack is installed. Only fall back to English if the utterance actually fails.
      const spokenText = text;
      const spokenLang = LOCALE[targetLang] || "en-IN";
      // Use matched voice if found, otherwise null = let browser pick the cloud voice for spokenLang
      const chosenVoice = voice;

      setVoiceNotice("");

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
          // Only set explicit voice if one was found — leaving it null lets Chrome/Edge
          // auto-select the best online cloud voice for the target language (e.g. Google हिन्दी)
          if (qVoice) u.voice = qVoice;
          // Natural Indian female cadence: slightly slower + raised pitch
          u.rate = Math.max(0.75, customRate * 0.92);
          u.pitch = 1.08;
          u.volume = 1.0;

          let started = false;
          let fallbackTriggered = false;
          const triggerFallback = () => {
            if (fallbackTriggered || speakSessionRef.current !== sessionId) return;
            fallbackTriggered = true;
            // Regional cloud voice failed (offline / no pack) → retry with Indian-accented English
            const altText = opts.romanText || opts.fallbackText;
            if (idx === 0 && altText && localFallbackVoice && qVoice !== localFallbackVoice) {
              synth.cancel();
              setVoiceNotice("Regional voice unavailable — using Indian English audio fallback.");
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

          // Give browser 2 s to start cloud voice (regional voices load slower than local ones)
          const startGuard = setTimeout(() => {
            if (!started && speakSessionRef.current === sessionId) {
              triggerFallback();
            }
          }, 2000);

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
      let latestInterim = "";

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
        latestInterim = interim.trim();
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
        const fullText = [committed, latestInterim].filter(Boolean).join(" ").trim();
        if (fullText && fullText !== committed) {
          opts.onFinal?.(fullText, latestInterim);
        }
        cleanupMicMeter();
        setListening(false);
        setInterimText("");
        opts.onEnd?.(fullText);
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
