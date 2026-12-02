"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Mic,
  MicOff,
  Radio,
  Send,
  Sparkles,
  Sunrise,
  Users,
  Volume2,
  VolumeX,
  Brain,
} from "lucide-react";
import { UltronCore } from "@/components/UltronCore";
import {
  addMemoriesFromExtraction,
  addSingleMemory,
  getRelevantMemories,
  loadWatchlist,
} from "@/lib/memory-store";
import { ChatMessage, CoreState } from "@/types/ultron";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function playActivationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(520, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.12, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
  } catch {
    // Ignore audio context restrictions
  }
}

export default function HomePage() {
  const [coreState, setCoreState] = useState<CoreState>("idle");
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: "welcome",
      role: "ultron",
      content:
        "All systems online, Boss. Tap the core mic or say 'Hey Ultron' whenever you're ready.",
      timestamp: "ONLINE",
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [interimText, setInterimText] = useState("");
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechLang, setSpeechLang] = useState<"en-IN" | "hi-IN" | "mr-IN">("en-IN");
  const [wakeWordActive, setWakeWordActive] = useState(false);
  const [meetingMode, setMeetingMode] = useState(false);
  const [meetingTranscript, setMeetingTranscript] = useState("");
  const [speechSupported, setSpeechSupported] = useState(true);
  const [memoryToast, setMemoryToast] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wakeRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const meetingRecognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const latestTranscriptRef = useRef<string>("");
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const messagesRef = useRef<ChatMessage[]>(messages);

  useEffect(() => {
    messagesRef.current = messages;
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    setSpeechSupported(Boolean(getSpeechRecognitionCtor()));
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.getVoices();
      const onVoices = () => window.speechSynthesis.getVoices();
      window.speechSynthesis.addEventListener?.("voiceschanged", onVoices);
      return () => {
        window.speechSynthesis.removeEventListener?.("voiceschanged", onVoices);
      };
    }
  }, []);

  const showToast = useCallback((msg: string) => {
    setMemoryToast(msg);
    setTimeout(() => setMemoryToast(null), 3500);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setCoreState((prev) => (prev === "speaking" ? "idle" : prev));
  }, []);

  const speakText = useCallback(
    async (text: string) => {
      if (!voiceEnabled || !text.trim()) return;
      stopSpeaking();
      setCoreState("speaking");

      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        if (res.ok && res.headers.get("content-type")?.includes("audio")) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => {
            URL.revokeObjectURL(url);
            setCoreState("idle");
          };
          audio.onerror = () => {
            URL.revokeObjectURL(url);
            setCoreState("idle");
          };
          await audio.play();
          return;
        }
      } catch {
        // Fallback below
      }

      // Fallback to browser Web Speech Synthesis if ElevenLabs key isn't set yet
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utter = new SpeechSynthesisUtterance(text);
        const hasDevanagari = /[\u0900-\u097F]/.test(text);
        const targetLang = hasDevanagari
          ? speechLang === "mr-IN"
            ? "mr-IN"
            : "hi-IN"
          : speechLang;

        const voices = window.speechSynthesis.getVoices();
        const pickVoice = (langPrefix: string) => {
          const matches = voices.filter((v) =>
            v.lang.toLowerCase().startsWith(langPrefix.toLowerCase())
          );
          if (matches.length === 0) return null;
          // Prefer Google / Microsoft Neural / Natural voices for crisp pronunciation
          return (
            matches.find((v) =>
              /google|natural|online|swara|aarohi|madhur|manohar|neerja|prabhat/i.test(v.name)
            ) || matches[0]
          );
        };

        let selectedVoice = pickVoice(targetLang);
        if (!selectedVoice && targetLang === "mr-IN") {
          // If OS has no Marathi voice, Hindi voice reads Devanagari cleanly
          selectedVoice = pickVoice("hi-IN") || pickVoice("hi");
        }
        if (!selectedVoice && hasDevanagari) {
          selectedVoice = pickVoice("hi");
        }
        if (!selectedVoice) {
          selectedVoice = pickVoice("en-IN") || pickVoice("en");
        }

        if (selectedVoice) {
          utter.voice = selectedVoice;
          utter.lang = selectedVoice.lang;
        } else {
          utter.lang = targetLang;
        }
        utter.rate = 0.96;
        utter.pitch = 1.0;
        utter.onend = () => setCoreState("idle");
        utter.onerror = () => setCoreState("idle");
        window.speechSynthesis.speak(utter);
      } else {
        setCoreState("idle");
      }
    },
    [voiceEnabled, stopSpeaking, speechLang]
  );

  const sendMessage = useCallback(
    async (rawText: string) => {
      const text = rawText.trim();
      if (!text) return;

      const userMsg: ChatMessage = {
        id: `${Date.now()}-u`,
        role: "user",
        content: text,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };

      setMessages((prev) => [...prev, userMsg]);
      setInputText("");
      setInterimText("");
      setCoreState("thinking");

      try {
        const relevantMemories = getRelevantMemories(text, 25);
        const history = messagesRef.current.slice(-8).map((m) => ({
          role: m.role,
          content: m.content,
        }));

        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            history,
            memories: relevantMemories,
            speechLang,
            timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
          }),
        });

        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to reach ULTRON core.");
        }

        if (Array.isArray(data.newMemories) && data.newMemories.length > 0) {
          addMemoriesFromExtraction(data.newMemories);
          showToast(`Saved ${data.newMemories.length} new memory item(s)`);
        }

        const ultronMsg: ChatMessage = {
          id: `${Date.now()}-a`,
          role: "ultron",
          content: data.reply,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          newMemories: data.newMemories,
          calendarResult: data.calendarResult,
        };

        setMessages((prev) => [...prev, ultronMsg]);
        await speakText(data.reply);
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : "System error, Boss.";
        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-err`,
            role: "ultron",
            content: `Core fault: ${errMsg}`,
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);
        setCoreState("idle");
      }
    },
    [showToast, speakText, speechLang]
  );

  // Manual Mic Toggle
  const toggleMic = useCallback(async () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showToast("Speech recognition not supported in this browser. Use Chrome/Edge/Safari.");
      return;
    }

    if (coreState === "listening" && recognitionRef.current) {
      recognitionRef.current.stop();
      return;
    }

    stopSpeaking();

    // Pause wake-word listener so two recognizers don't collide on the mic
    if (wakeRecognitionRef.current) {
      try {
        wakeRecognitionRef.current.onend = null;
        wakeRecognitionRef.current.abort();
        wakeRecognitionRef.current = null;
      } catch {
        // Ignore
      }
    }

    // Ensure mic permission is granted before starting SpeechRecognition
    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        stream.getTracks().forEach((t) => t.stop());
      } catch {
        showToast("Microphone permission denied. Allow mic access in browser settings.");
        return;
      }
    }

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = speechLang;

    let finalTranscript = "";
    latestTranscriptRef.current = "";

    rec.onresult = (ev) => {
      let interim = "";
      finalTranscript = "";
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res.isFinal) {
          finalTranscript += res[0].transcript + " ";
        } else {
          interim += res[0].transcript;
        }
      }
      const combined = (finalTranscript + interim).trim();
      latestTranscriptRef.current = combined;
      setInterimText(combined);
    };

    rec.onerror = (ev) => {
      if (ev.error === "not-allowed" || ev.error === "service-not-allowed") {
        showToast("Mic access blocked. Please allow microphone permission.");
      } else if (ev.error === "audio-capture") {
        showToast("No microphone detected or mic is busy.");
      } else if (ev.error === "network") {
        showToast("Speech service network error. Check internet connection.");
      } else if (ev.error !== "aborted" && ev.error !== "no-speech") {
        showToast(`Mic error: ${ev.error}`);
      }
      setCoreState("idle");
      setInterimText("");
    };

    rec.onend = () => {
      recognitionRef.current = null;
      const cleaned = (finalTranscript || latestTranscriptRef.current).trim();
      latestTranscriptRef.current = "";
      setInterimText("");
      if (cleaned) {
        sendMessage(cleaned);
      } else {
        setCoreState("idle");
      }
    };

    recognitionRef.current = rec;
    setCoreState("listening");
    try {
      rec.start();
    } catch {
      setCoreState("idle");
      showToast("Could not start microphone. Try again.");
    }
  }, [coreState, sendMessage, showToast, stopSpeaking, speechLang]);

  // Wake Word ("Hey Ultron") Listener
  useEffect(() => {
    if (!wakeWordActive || meetingMode || coreState === "listening") {
      if (wakeRecognitionRef.current) {
        wakeRecognitionRef.current.onend = null;
        wakeRecognitionRef.current.abort();
        wakeRecognitionRef.current = null;
      }
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    let cancelled = false;
    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = false;
    rec.lang = speechLang;

    rec.onresult = (ev) => {
      for (let i = ev.resultIndex; i < ev.results.length; i++) {
        if (!ev.results[i].isFinal) continue;
        const transcript = ev.results[i][0].transcript.trim();
        const lower = transcript.toLowerCase();
        const wakeIdx = lower.indexOf("hey ultron");
        if (wakeIdx !== -1) {
          playActivationChime();
          const command = transcript.slice(wakeIdx + "hey ultron".length).replace(/^[,.\s]+/, "").trim();
          if (command.length > 1) {
            sendMessage(command);
          } else {
            // Prompt mic for the command
            rec.stop();
            setTimeout(() => toggleMic(), 250);
          }
        }
      }
    };

    rec.onerror = () => {
      // Auto-restart handled by onend unless fatal
    };

    rec.onend = () => {
      if (!cancelled && wakeWordActive && !meetingMode) {
        try {
          rec.start();
        } catch {
          // Ignore rapid restart errors
        }
      }
    };

    wakeRecognitionRef.current = rec;
    try {
      rec.start();
    } catch {
      // Ignore
    }

    return () => {
      cancelled = true;
      rec.onend = null;
      rec.abort();
    };
  }, [wakeWordActive, meetingMode, coreState, speechLang, sendMessage, toggleMic]);

  // Meeting Mode Toggle
  const toggleMeetingMode = async () => {
    if (!meetingMode) {
      const Ctor = getSpeechRecognitionCtor();
      if (!Ctor) {
        showToast("Speech recognition not supported for Meeting Mode in this browser.");
        return;
      }
      stopSpeaking();
      setMeetingTranscript("");
      setMeetingMode(true);

      const rec = new Ctor();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = speechLang;

      rec.onresult = (ev) => {
        let finalChunk = "";
        let interim = "";
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          if (ev.results[i].isFinal) {
            finalChunk += ev.results[i][0].transcript + " ";
          } else {
            interim += ev.results[i][0].transcript;
          }
        }
        if (finalChunk) {
          setMeetingTranscript((prev) => (prev + " " + finalChunk).trim());
        }
        setInterimText(interim);
      };

      rec.onend = () => {
        // Keep listening while meetingMode is active
        if (meetingRecognitionRef.current) {
          try {
            rec.start();
          } catch {
            // Ignore
          }
        }
      };

      meetingRecognitionRef.current = rec;
      rec.start();
    } else {
      // Stop meeting mode & summarize
      const rec = meetingRecognitionRef.current;
      meetingRecognitionRef.current = null;
      if (rec) {
        rec.onend = null;
        rec.stop();
      }
      setMeetingMode(false);
      setInterimText("");

      const fullText = meetingTranscript.trim();
      if (!fullText) {
        showToast("No speech captured during Meeting Mode.");
        return;
      }

      setCoreState("thinking");
      try {
        const res = await fetch("/api/meeting", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ transcript: fullText }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Meeting summary failed");

        if (data.memoryText) {
          addSingleMemory("meeting", data.memoryText);
          showToast("Meeting summary saved to Memory");
        }

        const formatted = `Meeting Summary:\n${data.summary}\n\nAction Items:\n${(
          data.actionItems || []
        )
          .map((a: string) => `• ${a}`)
          .join("\n")}`;

        setMessages((prev) => [
          ...prev,
          {
            id: `${Date.now()}-mtg`,
            role: "ultron",
            content: formatted,
            badge: "MEETING SUMMARY",
            timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
          },
        ]);

        await speakText(data.spokenReply || data.summary);
      } catch (err) {
        showToast(err instanceof Error ? err.message : "Failed to summarize meeting");
        setCoreState("idle");
      }
    }
  };

  // Morning Brief One-Tap
  const triggerMorningBrief = async () => {
    stopSpeaking();
    setCoreState("thinking");
    try {
      const watchlist = loadWatchlist();
      const memories = getRelevantMemories("morning brief goals stocks", 15);
      const res = await fetch("/api/morning-brief", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          watchlist,
          memories,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Morning Brief failed");

      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-brief`,
          role: "ultron",
          content: data.brief,
          badge: "MORNING BRIEF",
          disclaimer: data.disclaimer || "General info, not investment advice",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);

      await speakText(data.brief);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `${Date.now()}-berr`,
          role: "ultron",
          content: err instanceof Error ? err.message : "Could not load Morning Brief.",
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
      ]);
      setCoreState("idle");
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 pb-6">
      {/* Memory Toast */}
      {memoryToast && (
        <div className="fixed bottom-24 right-4 z-50 flex items-center gap-2 rounded-full border border-[#00f0ff]/50 bg-[#080c12]/95 px-4 py-2 text-xs text-[#00f0ff] shadow-[0_0_20px_rgba(0,240,255,0.25)] backdrop-blur-md">
          <Brain className="h-3.5 w-3.5" />
          <span>{memoryToast}</span>
        </div>
      )}

      {/* Centre Screen: Glowing Red Core */}
      <UltronCore
        state={coreState}
        wakeWordActive={wakeWordActive}
        meetingMode={meetingMode}
        interimText={interimText}
      />

      {/* Big Mic Button + Quick Controls */}
      <div className="flex flex-col items-center gap-4 pb-6 border-b border-white/10">
        <div className="flex items-center gap-4">
          {/* Wake Word Toggle */}
          <button
            onClick={() => setWakeWordActive((v) => !v)}
            title='Toggle "Hey Ultron" wake phrase'
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
              wakeWordActive
                ? "border-[#00f0ff] bg-[#00f0ff]/15 text-[#00f0ff] shadow-[0_0_16px_rgba(0,240,255,0.25)]"
                : "border-white/10 bg-white/5 text-zinc-400 hover:border-white/25 hover:text-white"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Hey Ultron</span>
          </button>

          {/* Big Mic Button */}
          <button
            onClick={toggleMic}
            disabled={meetingMode}
            aria-label="Talk to Ultron"
            className={`relative flex h-20 w-20 items-center justify-center rounded-full border-2 transition-all cursor-pointer disabled:opacity-40 ${
              coreState === "listening"
                ? "border-[#ff3046] bg-[#ff3046] text-white scale-105 shadow-[0_0_40px_rgba(255,48,70,0.8)]"
                : "border-[#ff3046]/70 bg-[#ff3046]/15 text-[#ff3046] hover:bg-[#ff3046]/25 hover:shadow-[0_0_30px_rgba(255,48,70,0.5)]"
            }`}
          >
            {coreState === "listening" ? (
              <MicOff className="h-8 w-8" />
            ) : (
              <Mic className="h-8 w-8" />
            )}
          </button>

          {/* Voice Output Toggle */}
          <button
            onClick={() => {
              if (voiceEnabled) stopSpeaking();
              setVoiceEnabled((v) => !v);
            }}
            title="Toggle Ultron Voice Output"
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-xs font-medium transition-all cursor-pointer ${
              voiceEnabled
                ? "border-[#ff3046]/50 bg-[#ff3046]/10 text-[#ff8a97]"
                : "border-white/10 bg-white/5 text-zinc-500"
            }`}
          >
            {voiceEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{voiceEnabled ? "Voice On" : "Muted"}</span>
          </button>
        </div>

        {/* Voice Language Selector (English/Hinglish, Hindi, Marathi) */}
        <div className="flex items-center gap-1.5 rounded-full border border-white/10 bg-black/40 p-1">
          {(
            [
              { code: "en-IN", label: "EN / Hinglish" },
              { code: "hi-IN", label: "हिन्दी" },
              { code: "mr-IN", label: "मराठी" },
            ] as const
          ).map((lang) => (
            <button
              key={lang.code}
              onClick={() => setSpeechLang(lang.code)}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-all cursor-pointer ${
                speechLang === lang.code
                  ? "bg-[#ff3046] text-white shadow-[0_0_12px_rgba(255,48,70,0.45)]"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {lang.label}
            </button>
          ))}
        </div>

        {/* Action Pills */}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            onClick={triggerMorningBrief}
            disabled={coreState === "thinking"}
            className="flex items-center gap-1.5 rounded-full border border-[#00f0ff]/40 bg-[#00f0ff]/10 px-3.5 py-1.5 text-xs font-medium text-[#00f0ff] hover:bg-[#00f0ff]/20 transition-all cursor-pointer disabled:opacity-50"
          >
            <Sunrise className="h-3.5 w-3.5" />
            Morning Brief
          </button>

          <button
            onClick={toggleMeetingMode}
            className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer ${
              meetingMode
                ? "border-[#ff3046] bg-[#ff3046]/25 text-white animate-pulse"
                : "border-white/15 bg-white/5 text-zinc-300 hover:border-[#ff3046]/50 hover:text-white"
            }`}
          >
            <Users className="h-3.5 w-3.5" />
            {meetingMode ? "Stop & Summarize Meeting" : "Meeting Mode"}
          </button>

          <Link
            href="/google"
            className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-zinc-300 hover:border-[#00f0ff]/50 hover:text-[#00f0ff] transition-all"
          >
            <Calendar className="h-3.5 w-3.5" />
            Calendar &amp; YouTube
          </Link>
        </div>

        {!speechSupported && (
          <p className="text-[11px] text-amber-400/80">
            Voice mic requires Chrome/Edge/Safari Web Speech API. You can still type below.
          </p>
        )}

        {/* Live Meeting Mode Transcript Box */}
        {meetingMode && (
          <div className="w-full max-w-2xl rounded-xl border border-[#ff3046]/40 bg-[#0c080b]/90 p-3 text-xs text-zinc-300">
            <div className="mb-1 flex items-center justify-between font-mono text-[10px] uppercase tracking-widest text-[#ff3046]">
              <span>Live Meeting Capture</span>
              <span>Listening on Speaker...</span>
            </div>
            <p className="max-h-28 overflow-y-auto whitespace-pre-wrap text-zinc-200">
              {meetingTranscript || "Waiting for speech..."}
            </p>
          </div>
        )}
      </div>

      {/* Chat History */}
      <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1 max-h-[42vh] min-h-[200px]">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
          >
            <div
              className={`max-w-[88%] sm:max-w-[78%] rounded-2xl border px-4 py-3 text-sm leading-relaxed ${
                msg.role === "user"
                  ? "border-[#00f0ff]/30 bg-[#00f0ff]/10 text-zinc-100"
                  : "border-[#ff3046]/30 bg-[#10090c]/90 text-zinc-100 shadow-[0_0_20px_rgba(255,48,70,0.08)]"
              }`}
            >
              <div className="mb-1 flex items-center justify-between gap-3">
                <span
                  className={`font-mono text-[10px] font-bold tracking-widest ${
                    msg.role === "user" ? "text-[#00f0ff]" : "text-[#ff3046]"
                  }`}
                >
                  {msg.role === "user" ? "BOSS" : "ULTRON"}
                </span>
                <div className="flex items-center gap-2">
                  {msg.badge && (
                    <span className="rounded bg-[#00f0ff]/15 px-1.5 py-0.5 font-mono text-[9px] text-[#00f0ff]">
                      {msg.badge}
                    </span>
                  )}
                  <span className="text-[10px] text-zinc-500">{msg.timestamp}</span>
                  {msg.role === "ultron" && (
                    <button
                      onClick={() => speakText(msg.content)}
                      title="Replay audio"
                      className="text-zinc-500 hover:text-[#00f0ff] transition-colors cursor-pointer"
                    >
                      <Volume2 className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              <p className="whitespace-pre-wrap">{msg.content}</p>

              {msg.disclaimer && (
                <div className="mt-2 inline-flex items-center gap-1 rounded border border-amber-400/30 bg-amber-400/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                  <Sparkles className="h-3 w-3" />
                  {msg.disclaimer}
                </div>
              )}

              {msg.newMemories && msg.newMemories.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {msg.newMemories.map((m, idx) => (
                    <span
                      key={idx}
                      className="rounded-full border border-[#00f0ff]/30 bg-[#00f0ff]/5 px-2 py-0.5 text-[10px] text-[#00f0ff]"
                    >
                      + Memory [{m.category}]: {m.content}
                    </span>
                  ))}
                </div>
              )}

              {msg.calendarResult && (
                <div className="mt-2 rounded-lg border border-white/10 bg-black/40 p-2 text-xs">
                  {msg.calendarResult.status === "created" && (
                    <div className="flex items-center justify-between text-emerald-400">
                      <span>Event created: {msg.calendarResult.summary}</span>
                      {msg.calendarResult.link && (
                        <a
                          href={msg.calendarResult.link}
                          target="_blank"
                          rel="noreferrer"
                          className="underline text-[#00f0ff]"
                        >
                          Open
                        </a>
                      )}
                    </div>
                  )}
                  {msg.calendarResult.status === "needs_upgrade" && (
                    <div className="flex items-center justify-between gap-2 text-amber-300">
                      <span>Calendar write permission needed</span>
                      <a
                        href={msg.calendarResult.upgradeUrl}
                        className="rounded bg-[#ff3046] px-2.5 py-1 text-[11px] font-medium text-white"
                      >
                        Grant Access
                      </a>
                    </div>
                  )}
                  {msg.calendarResult.status === "needs_auth" && (
                    <div className="flex items-center justify-between gap-2 text-amber-300">
                      <span>Google sign-in required</span>
                      <Link
                        href="/google"
                        className="rounded bg-[#00f0ff]/20 px-2.5 py-1 text-[11px] font-medium text-[#00f0ff]"
                      >
                        Connect Google
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ))}
        <div ref={chatEndRef} />
      </div>

      {/* Text Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(inputText);
        }}
        className="mt-4 flex items-center gap-2 rounded-full border border-white/15 bg-[#0a0a0f]/90 px-4 py-2 focus-within:border-[#ff3046]/60 focus-within:shadow-[0_0_20px_rgba(255,48,70,0.2)] transition-all"
      >
        <input
          type="text"
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          placeholder='Talk or type to Ultron (e.g. "meeting kal 4 baje set karo")...'
          className="flex-1 bg-transparent text-sm text-white placeholder-zinc-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!inputText.trim() || coreState === "thinking"}
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#ff3046] text-white hover:bg-[#ff475b] disabled:opacity-40 transition-colors cursor-pointer"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
