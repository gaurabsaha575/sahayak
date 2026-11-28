import { useCallback, useEffect, useRef, useState } from "react";
import { browserTranslate, fetchTtsAudio } from "../api/client.js";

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
  const wantListeningRef = useRef(false);
  const committedRef = useRef("");
  const restartTimerRef = useRef(null);
  const speakSessionRef = useRef(0);
  const timerRef = useRef(null);
  const resumeTimerRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlRef = useRef(null);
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
    if (audioRef.current) {
      try {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
      } catch {
        // Ignore audio stop errors
      }
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    window.speechSynthesis?.cancel();
    setSpeaking(false);
    setActiveSentenceIdx(-1);
  }, []);

  const stopListening = useCallback(() => {
    wantListeningRef.current = false;
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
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
    async (text, opts = {}) => {
      const synth = window.speechSynthesis;
      if (!text) return;

      const targetLang = opts.lang || defaultLanguage;
      const customRate = opts.rate ?? rate;

      setVoiceNotice("");
      setVoiceError("");
      stop();
      const sessionId = speakSessionRef.current;
      setSpeaking(true);

      // If caller passed pure ASCII English text while a regional language is selected,
      // translate it to the selected language first so it never speaks English unexpectedly.
      let spokenText = text;
      if (
        targetLang !== "en" &&
        /^[\x00-\x7F]+$/.test(text) &&
        text.trim().split(/\s+/).length >= 2
      ) {
        const translated = await browserTranslate(text, "en", targetLang);
        if (speakSessionRef.current !== sessionId) return;
        if (translated) spokenText = translated;
      }

      // Tier 1: Cloud Indian Female TTS MP3 via /api/translator/tts
      // Guarantees natural Indian female accent in Hindi, Kannada, Tamil, Telugu, and Indian English
      // even on devices without regional OS voice packs installed.
      const ttsUrl = await fetchTtsAudio(spokenText, targetLang);
      if (speakSessionRef.current !== sessionId) {
        if (ttsUrl) URL.revokeObjectURL(ttsUrl);
        return;
      }

      if (ttsUrl) {
        try {
          audioUrlRef.current = ttsUrl;
          const audio = new Audio(ttsUrl);
          audioRef.current = audio;
          audio.playbackRate = Math.max(0.8, Math.min(1.3, customRate));
          audio.onended = () => {
            if (speakSessionRef.current === sessionId) {
              setSpeaking(false);
              setActiveSentenceIdx(-1);
            }
            if (audioUrlRef.current === ttsUrl) {
              URL.revokeObjectURL(ttsUrl);
              audioUrlRef.current = null;
            }
          };
          audio.onerror = () => {
            if (audioUrlRef.current === ttsUrl) {
              URL.revokeObjectURL(ttsUrl);
              audioUrlRef.current = null;
            }
            // Fall through to browser speechSynthesis if audio element fails
            if (speakSessionRef.current === sessionId && synth) {
              runBrowserSpeech(spokenText, targetLang, customRate, sessionId, synth);
            } else {
              setSpeaking(false);
              setActiveSentenceIdx(-1);
            }
          };
          setActiveSentenceIdx(0);
          await audio.play();
          return;
        } catch {
          if (audioUrlRef.current === ttsUrl) {
            URL.revokeObjectURL(ttsUrl);
            audioUrlRef.current = null;
          }
          // Fall through to browser speechSynthesis (e.g. autoplay policy)
        }
      }

      if (!synth) {
        setSpeaking(false);
        setVoiceError("Speech synthesis is unavailable in this browser.");
        return;
      }

      runBrowserSpeech(spokenText, targetLang, customRate, sessionId, synth);

      function runBrowserSpeech(qText, qTargetLang, qRate, sId, synthApi) {
        const allVoices = voices.length ? voices : synthApi.getVoices();
        const { voice } = pickVoice(allVoices, qTargetLang);
        const localFallbackVoice = pickLocalFallbackVoice(allVoices);
        const spokenLang = LOCALE[qTargetLang] || "en-IN";
        const chosenVoice = voice;

        const runQueue = (queueText, qLang, qVoice) => {
          const sentences = splitSentences(queueText);
          setSpeaking(true);
          resumeTimerRef.current = setInterval(() => {
            if (synthApi.speaking && !synthApi.paused) synthApi.resume();
          }, 4000);

          const speakAt = (idx) => {
            if (speakSessionRef.current !== sId) return;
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
            u.rate = Math.max(0.75, qRate * 0.92);
            u.pitch = 1.08;
            u.volume = 1.0;

            let started = false;
            let fallbackTriggered = false;
            const triggerFallback = () => {
              if (fallbackTriggered || speakSessionRef.current !== sId) return;
              fallbackTriggered = true;
              const altText = opts.romanText || opts.fallbackText;
              if (idx === 0 && altText && localFallbackVoice && qVoice !== localFallbackVoice) {
                synthApi.cancel();
                setVoiceNotice("Regional voice unavailable offline — using Indian English audio fallback.");
                setTimeout(() => {
                  if (speakSessionRef.current === sId) {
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
              if (!started && speakSessionRef.current === sId) {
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
            synthApi.speak(u);
          };

          speakAt(0);
        };

        timerRef.current = setTimeout(() => {
          if (speakSessionRef.current !== sId) return;
          runQueue(qText, spokenLang, chosenVoice);
        }, 65);
      }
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

      const isMobile =
        typeof navigator !== "undefined" &&
        /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
      const targetLang = opts.lang || defaultLanguage;
      const wantContinuous = opts.continuous ?? true;

      wantListeningRef.current = true;
      committedRef.current = "";
      setListening(true);

      const startSession = () => {
        if (!wantListeningRef.current) return;
        const r = new SR();
        r.lang = LOCALE[targetLang] || "en-IN";
        // Android Chrome SpeechRecognition fails or drops results with continuous=true;
        // use continuous=false + auto-restart loop on mobile for rock-solid dictation.
        r.continuous = isMobile ? false : wantContinuous;
        r.interimResults = true;
        r.maxAlternatives = 1;

        let latestInterim = "";
        let finalizedInSession = false;

        r.onstart = () => {
          // On mobile, getUserMedia / AudioContext steals hardware mic focus from SpeechRecognition.
          if (!isMobile) {
            playChime("mic");
            startMicMeter();
          } else {
            setMicLevel(45);
          }
        };

        r.onresult = (e) => {
          let interim = "";
          let newlyFinal = "";
          for (let i = e.resultIndex; i < e.results.length; i++) {
            const chunk = e.results[i][0]?.transcript || "";
            if (e.results[i].isFinal) {
              newlyFinal += (newlyFinal ? " " : "") + chunk.trim();
            } else {
              interim += (interim ? " " : "") + chunk;
            }
          }
          if (newlyFinal) {
            finalizedInSession = true;
            committedRef.current = committedRef.current
              ? `${committedRef.current} ${newlyFinal}`
              : newlyFinal;
            opts.onFinal?.(committedRef.current, newlyFinal);
          }
          latestInterim = interim.trim();
          setInterimText(interim);
          opts.onInterim?.(committedRef.current, interim);
        };

        r.onerror = (e) => {
          // On mobile continuous mode, transient "no-speech" / "aborted" just restarts cleanly
          if (
            wantListeningRef.current &&
            wantContinuous &&
            isMobile &&
            (e.error === "no-speech" || e.error === "aborted")
          ) {
            return;
          }
          const map = {
            "not-allowed": "Microphone access denied. Allow microphone permission in your browser.",
            "no-speech": "No speech detected. Speak closer to the microphone and try again.",
            "audio-capture": "No working microphone detected on this device.",
            network: "Speech service network error. Check internet or type clinical notes.",
            aborted: "",
          };
          const msg = map[e.error] ?? `Voice input error (${e.error}).`;
          if (msg) setVoiceError(msg);
          wantListeningRef.current = false;
          cleanupMicMeter();
          setListening(false);
          setInterimText("");
        };

        r.onend = () => {
          // Commit any trailing interim text that wasn't marked isFinal before session ended
          if (!finalizedInSession && latestInterim) {
            committedRef.current = committedRef.current
              ? `${committedRef.current} ${latestInterim}`
              : latestInterim;
            opts.onFinal?.(committedRef.current, latestInterim);
          }
          setInterimText("");

          if (wantListeningRef.current && wantContinuous) {
            restartTimerRef.current = setTimeout(() => {
              if (wantListeningRef.current) startSession();
            }, 150);
            return;
          }

          wantListeningRef.current = false;
          cleanupMicMeter();
          setListening(false);
          opts.onEnd?.(committedRef.current);
        };

        recRef.current = r;
        try {
          r.start();
        } catch (err) {
          wantListeningRef.current = false;
          cleanupMicMeter();
          setListening(false);
          setVoiceError(err?.message || "Could not start microphone.");
        }
      };

      startSession();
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
