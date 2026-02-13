"use client";

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";

const API_URL = "http://localhost:8000";

const LANGUAGES = [
  { code: "ar", name: "العربية", flag: "🇸🇦", dir: "rtl" as const, speechCode: "ar-SA" },
  { code: "en", name: "English", flag: "🇺🇸", dir: "ltr" as const, speechCode: "en-US" },
  { code: "es", name: "Español", flag: "🇪🇸", dir: "ltr" as const, speechCode: "es-ES" },
];

interface Message {
  id: string;
  original: string;
  translated: string;
  from: string;
  to: string;
}

/* ──────────────────────────────────────────────────────── */
export default function TranslatorApp() {
  /* ── State ─────────────────────────────────────────── */
  const [fromLang, setFromLang] = useState("en");
  const [toLang, setToLang] = useState("ar");
  const [listening, setListening] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [transcript, setTranscript] = useState("");
  const [error, setError] = useState("");
  const [playingId, setPlayingId] = useState("");
  const [supported, setSupported] = useState(true);

  /* ── Refs ──────────────────────────────────────────── */
  const recogRef = useRef<any>(null);
  const textRef = useRef("");
  const stoppingRef = useRef(false);
  const fromRef = useRef(fromLang);
  const toRef = useRef(toLang);
  const audioMap = useRef(new Map<string, string>());
  const audioEl = useRef<HTMLAudioElement | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const processRef = useRef<
    (text: string, src: string, tgt: string) => Promise<void>
  >();

  // keep language refs in sync
  fromRef.current = fromLang;
  toRef.current = toLang;

  /* ── Translation + TTS pipeline ───────────────────── */
  const processTranslation = async (
    text: string,
    src: string,
    tgt: string
  ) => {
    setProcessing(true);
    setError("");

    try {
      // 1️⃣  Smart translate via Gemini
      const res = await fetch(`${API_URL}/api/translate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, source_lang: src, target_lang: tgt }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.detail || "Translation failed");
      }
      const { translated_text } = await res.json();

      // 2️⃣  Generate voice via edge-tts
      const ttsRes = await fetch(`${API_URL}/api/tts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: translated_text, lang: tgt }),
      });
      if (!ttsRes.ok) throw new Error("Voice generation failed");

      const blob = await ttsRes.blob();
      const url = URL.createObjectURL(blob);
      const id = Date.now().toString();

      audioMap.current.set(id, url);

      setMessages((prev) => [
        ...prev,
        { id, original: text, translated: translated_text, from: src, to: tgt },
      ]);
      setProcessing(false);

      // 3️⃣  Auto-play
      playAudio(id, url);
    } catch (e: any) {
      setError(e.message || "Something went wrong");
      setProcessing(false);
    }
  };

  // keep ref pointing to latest closure
  processRef.current = processTranslation;

  /* ── Audio playback ───────────────────────────────── */
  const playAudio = (id: string, url?: string) => {
    const src = url || audioMap.current.get(id);
    if (!src) return;
    if (audioEl.current) audioEl.current.pause();
    const a = new Audio(src);
    audioEl.current = a;
    setPlayingId(id);
    a.play().catch(() => {});
    a.onended = () => setPlayingId("");
    a.onerror = () => setPlayingId("");
  };

  /* ── Speech Recognition setup (runs once) ─────────── */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const SR =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!SR) {
      setSupported(false);
      return;
    }

    const r = new SR();
    r.continuous = true;
    r.interimResults = true;
    r.maxAlternatives = 1;

    r.onresult = (e: any) => {
      let t = "";
      for (let i = 0; i < e.results.length; i++) {
        t += e.results[i][0].transcript;
      }
      textRef.current = t;
      setTranscript(t);
    };

    r.onerror = (e: any) => {
      if (e.error !== "aborted") setError(`Voice error: ${e.error}`);
      setListening(false);
    };

    r.onend = () => {
      setListening(false);
      if (stoppingRef.current) {
        stoppingRef.current = false;
        const t = textRef.current.trim();
        setTranscript("");
        if (t) processRef.current?.(t, fromRef.current, toRef.current);
      }
    };

    recogRef.current = r;
  }, []);

  /* ── Auto-scroll ─────────────────────────────────── */
  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, processing]);

  /* ── Controls ─────────────────────────────────────── */
  const startListening = () => {
    if (!recogRef.current) return;
    textRef.current = "";
    stoppingRef.current = false;
    setTranscript("");
    setError("");
    const lang = LANGUAGES.find((l) => l.code === fromLang);
    recogRef.current.lang = lang?.speechCode || "en-US";
    try {
      recogRef.current.start();
      setListening(true);
    } catch {}
  };

  const stopListening = () => {
    if (!recogRef.current) return;
    stoppingRef.current = true;
    recogRef.current.stop();
  };

  const toggle = () => (listening ? stopListening() : startListening());

  const swap = () => {
    if (listening || processing) return;
    setFromLang(toLang);
    setToLang(fromLang);
  };

  const clearChat = () => {
    if (listening || processing) return;
    setMessages([]);
    audioMap.current.forEach((url) => URL.revokeObjectURL(url));
    audioMap.current.clear();
  };

  const lang = (code: string) => LANGUAGES.find((l) => l.code === code)!;

  /* ── Render ───────────────────────────────────────── */
  return (
    <div className="h-screen h-[100dvh] bg-gradient-to-br from-[#060610] via-[#0a0a1a] to-[#060610] text-white flex flex-col overflow-hidden relative">
      {/* ── Ambient BG blobs ──────────────────────── */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-32 -right-32 h-72 w-72 rounded-full bg-cyan-500/[0.07] blur-[120px]" />
        <div className="absolute -bottom-32 -left-32 h-72 w-72 rounded-full bg-purple-500/[0.07] blur-[120px]" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-96 w-96 rounded-full bg-blue-500/[0.03] blur-[140px]" />
      </div>

      {/* ── Header ────────────────────────────────── */}
      <header className="relative z-10 px-6 pt-6 pb-2 text-center">
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="flex items-center justify-center gap-3 mb-1">
            <motion.span
              className="text-3xl"
              animate={{ rotate: [0, 10, -10, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }}
            >
              🌍
            </motion.span>
            <h1 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
              VoiceTravel
            </h1>
          </div>
          <p className="text-[11px] text-gray-500 tracking-wide">
            Speak naturally · Translate instantly
          </p>
        </motion.div>
      </header>

      {/* ── Language selector row ─────────────────── */}
      <motion.div
        className="relative z-10 px-5 py-3"
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.15, duration: 0.5 }}
      >
        <div className="mx-auto flex max-w-md items-center gap-2">
          {/* From */}
          <select
            value={fromLang}
            onChange={(e) => setFromLang(e.target.value)}
            disabled={listening || processing}
            className="flex-1 appearance-none rounded-2xl border border-white/[0.08] bg-white/[0.04] 
                       backdrop-blur-xl px-4 py-3 text-center text-sm font-medium 
                       transition-colors hover:bg-white/[0.08] focus:outline-none focus:ring-2 
                       focus:ring-cyan-500/40 disabled:opacity-40 cursor-pointer"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="bg-[#111]">
                {l.flag}  {l.name}
              </option>
            ))}
          </select>

          {/* Swap */}
          <motion.button
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9, rotate: 180 }}
            onClick={swap}
            disabled={listening || processing}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full 
                       border border-white/[0.08] bg-white/[0.04] backdrop-blur-xl 
                       transition-colors hover:bg-white/[0.08] disabled:opacity-40"
          >
            <svg
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              viewBox="0 0 24 24"
            >
              <path d="M7 16V4m0 0L3 8m4-4 4 4M17 8v12m0 0 4-4m-4 4-4-4" />
            </svg>
          </motion.button>

          {/* To */}
          <select
            value={toLang}
            onChange={(e) => setToLang(e.target.value)}
            disabled={listening || processing}
            className="flex-1 appearance-none rounded-2xl border border-white/[0.08] bg-white/[0.04] 
                       backdrop-blur-xl px-4 py-3 text-center text-sm font-medium 
                       transition-colors hover:bg-white/[0.08] focus:outline-none focus:ring-2 
                       focus:ring-purple-500/40 disabled:opacity-40 cursor-pointer"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code} className="bg-[#111]">
                {l.flag}  {l.name}
              </option>
            ))}
          </select>
        </div>
      </motion.div>

      {/* ── Chat area ─────────────────────────────── */}
      <div className="relative z-10 flex-1 overflow-hidden px-4">
        <div className="scrollbar-thin h-full overflow-y-auto py-3 space-y-4">
          {/* Welcome */}
          {messages.length === 0 && !listening && !processing && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.3 }}
              className="flex h-full flex-col items-center justify-center text-center px-6"
            >
              <motion.div
                className="text-6xl mb-5"
                animate={{ y: [0, -8, 0] }}
                transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
              >
                🎙️
              </motion.div>
              <h2 className="text-lg font-semibold text-gray-300 mb-2">
                Ready to translate
              </h2>
              <p className="max-w-[260px] text-xs leading-relaxed text-gray-500">
                Tap the microphone and speak in{" "}
                <span className="text-cyan-400">{lang(fromLang).name}</span>.
                Your words will be translated to{" "}
                <span className="text-purple-400">{lang(toLang).name}</span> and
                spoken aloud.
              </p>
            </motion.div>
          )}

          {/* Messages */}
          <AnimatePresence mode="popLayout">
            {messages.map((msg) => {
              const srcLang = lang(msg.from);
              const tgtLang = lang(msg.to);
              return (
                <motion.div
                  key={msg.id}
                  initial={{ opacity: 0, y: 24, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ type: "spring", damping: 20, stiffness: 300 }}
                  className="mx-auto max-w-lg space-y-2"
                >
                  {/* Original */}
                  <div className="flex justify-end">
                    <div className="max-w-[85%] rounded-2xl rounded-tr-sm border border-cyan-500/20 bg-cyan-500/[0.07] backdrop-blur px-4 py-3">
                      <div className="mb-1 flex items-center gap-1.5">
                        <span className="text-[10px] font-semibold text-cyan-400">
                          {srcLang.flag} {srcLang.name}
                        </span>
                      </div>
                      <p
                        className="text-[13px] leading-relaxed text-gray-200"
                        dir={srcLang.dir}
                      >
                        {msg.original}
                      </p>
                    </div>
                  </div>

                  {/* Translation */}
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-2xl rounded-tl-sm border border-purple-500/20 bg-purple-500/[0.07] backdrop-blur px-4 py-3">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold text-purple-400">
                          {tgtLang.flag} {tgtLang.name}
                        </span>
                        <button
                          onClick={() => playAudio(msg.id)}
                          className="text-purple-400 transition-colors hover:text-purple-300"
                          aria-label="Play translation"
                        >
                          {playingId === msg.id ? (
                            /* Pause icon */
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor">
                              <rect x="6" y="4" width="4" height="16" rx="1" />
                              <rect x="14" y="4" width="4" height="16" rx="1" />
                            </svg>
                          ) : (
                            /* Speaker icon */
                            <svg
                              width="14"
                              height="14"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="2"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                            </svg>
                          )}
                        </button>
                      </div>
                      <p
                        className="text-[13px] leading-relaxed text-gray-200"
                        dir={tgtLang.dir}
                      >
                        {msg.translated}
                      </p>
                    </div>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>

          {/* Live transcript */}
          <AnimatePresence>
            {listening && transcript && (
              <motion.div
                key="live"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="mx-auto flex max-w-lg justify-end"
              >
                <div className="max-w-[85%] rounded-2xl border border-cyan-500/10 bg-cyan-500/[0.04] px-4 py-3">
                  <p
                    className="text-[13px] italic text-gray-400"
                    dir={lang(fromLang).dir}
                  >
                    {transcript}
                    <span className="ml-1 inline-block animate-pulse">▎</span>
                  </p>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Processing dots */}
          <AnimatePresence>
            {processing && (
              <motion.div
                key="dots"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mx-auto flex max-w-lg justify-start"
              >
                <div className="rounded-2xl border border-purple-500/20 bg-purple-500/[0.07] px-4 py-3">
                  <div className="flex items-center gap-2">
                    <div className="flex gap-1">
                      {[0, 150, 300].map((d) => (
                        <span
                          key={d}
                          className="h-1.5 w-1.5 rounded-full bg-purple-400 animate-bounce"
                          style={{ animationDelay: `${d}ms` }}
                        />
                      ))}
                    </div>
                    <span className="text-[10px] text-purple-400">
                      Translating…
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          <div ref={scrollRef} />
        </div>
      </div>

      {/* ── Error toast ───────────────────────────── */}
      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="relative z-10 px-6 pb-1"
          >
            <div className="mx-auto max-w-md rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-center">
              <p className="text-[11px] text-red-400">{error}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Bottom controls ───────────────────────── */}
      <div className="relative z-10 pb-8 pt-3 px-6">
        <div className="flex flex-col items-center gap-2.5">
          {/* Recording indicator */}
          <AnimatePresence>
            {listening && (
              <motion.div
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.8 }}
                className="flex items-center gap-2"
              >
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                <span className="text-[11px] font-medium text-red-400">
                  Listening…
                </span>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Mic button + pulse rings */}
          <div className="relative">
            {listening && (
              <>
                <motion.div
                  className="absolute inset-0 rounded-full border-2 border-cyan-400/30"
                  animate={{ scale: [1, 1.6], opacity: [0.5, 0] }}
                  transition={{ duration: 1.5, repeat: Infinity, ease: "easeOut" }}
                />
                <motion.div
                  className="absolute inset-0 rounded-full border-2 border-cyan-400/20"
                  animate={{ scale: [1, 2], opacity: [0.3, 0] }}
                  transition={{
                    duration: 1.5,
                    repeat: Infinity,
                    ease: "easeOut",
                    delay: 0.4,
                  }}
                />
              </>
            )}

            <motion.button
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              onClick={toggle}
              disabled={processing || !supported}
              className={`relative flex h-[72px] w-[72px] items-center justify-center rounded-full 
                         transition-all duration-300 disabled:opacity-40 ${
                           listening
                             ? "bg-gradient-to-br from-red-500 to-rose-600 shadow-lg shadow-red-500/25"
                             : "bg-gradient-to-br from-cyan-500 to-blue-600 shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40"
                         }`}
            >
              {listening ? (
                /* Stop icon */
                <svg width="26" height="26" viewBox="0 0 24 24" fill="white">
                  <rect x="6" y="6" width="12" height="12" rx="2" />
                </svg>
              ) : (
                /* Mic icon */
                <svg
                  width="26"
                  height="26"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                  <line x1="12" y1="19" x2="12" y2="22" />
                </svg>
              )}
            </motion.button>
          </div>

          {/* Status label */}
          <p className="text-[11px] text-gray-500">
            {!supported
              ? "Speech recognition not supported — use Chrome or Edge"
              : listening
              ? "Tap to stop & translate"
              : processing
              ? "Processing…"
              : "Tap to speak"}
          </p>

          {/* Clear chat */}
          {messages.length > 0 && !listening && !processing && (
            <motion.button
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              onClick={clearChat}
              className="mt-1 text-[10px] text-gray-600 underline decoration-gray-700 
                         underline-offset-2 transition-colors hover:text-gray-400"
            >
              Clear history
            </motion.button>
          )}
        </div>
      </div>
    </div>
  );
}
