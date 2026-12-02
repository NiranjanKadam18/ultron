"use client";

import { CoreState } from "@/types/ultron";

interface UltronCoreProps {
  state: CoreState;
  wakeWordActive?: boolean;
  meetingMode?: boolean;
  interimText?: string;
}

export function UltronCore({
  state,
  wakeWordActive = false,
  meetingMode = false,
  interimText = "",
}: UltronCoreProps) {
  const coreAnimClass =
    state === "listening"
      ? "animate-core-listen"
      : state === "speaking"
      ? "animate-core-speak"
      : "animate-core-idle";

  const statusLabel = meetingMode
    ? "MEETING MODE • RECORDING"
    : state === "listening"
    ? "LISTENING..."
    : state === "thinking"
    ? "PROCESSING..."
    : state === "speaking"
    ? "SPEAKING"
    : wakeWordActive
    ? 'ARMED • SAY "HEY ULTRON"'
    : "STANDBY • READY, BOSS";

  return (
    <div className="relative flex flex-col items-center justify-center py-6 select-none">
      {/* Core Reactor Assembly */}
      <div className="relative flex h-52 w-52 sm:h-60 sm:w-60 items-center justify-center">
        {/* Ambient outer cyan halo */}
        <div
          className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-500 ${
            state === "speaking" || state === "listening"
              ? "bg-[#00f0ff]/20 opacity-100"
              : "bg-[#ff3046]/15 opacity-70"
          }`}
        />

        {/* Sonar pulse rings when listening or speaking */}
        {(state === "listening" || state === "speaking" || meetingMode) && (
          <>
            <div className="absolute inset-4 rounded-full border border-[#ff3046]/60 animate-sonar" />
            <div
              className="absolute inset-4 rounded-full border border-[#00f0ff]/40 animate-sonar"
              style={{ animationDelay: "0.75s" }}
            />
          </>
        )}

        {/* Outer Cyan HUD Ring */}
        <div
          className={`absolute inset-1 rounded-full border border-dashed border-[#00f0ff]/40 ${
            state === "thinking" ? "animate-spin-fast" : "animate-spin-slow"
          }`}
        />

        {/* Middle Crimson Tech Ring */}
        <div
          className={`absolute inset-5 rounded-full border-2 border-t-[#ff3046] border-r-transparent border-b-[#ff3046]/60 border-l-[#00f0ff]/50 ${
            state === "thinking" ? "animate-spin-reverse" : "animate-spin-reverse"
          }`}
        />

        {/* Inner Segmented Ring */}
        <div className="absolute inset-9 rounded-full border border-[#ff3046]/40 shadow-[0_0_20px_rgba(255,48,70,0.3)]" />

        {/* Glowing Red Core Sphere */}
        <div
          className={`relative flex h-28 w-28 sm:h-32 sm:w-32 items-center justify-center rounded-full bg-gradient-to-br from-[#ff5a6d] via-[#ff3046] to-[#7a0616] transition-all duration-300 ${coreAnimClass}`}
        >
          {/* Inner specular highlight */}
          <div className="absolute inset-2 rounded-full bg-gradient-to-t from-transparent via-[#ff3046]/30 to-white/25" />

          {/* Core Eye / Center Bars */}
          <div className="relative z-10 flex items-center gap-1.5">
            {state === "speaking" || state === "listening" || meetingMode ? (
              <>
                <span className="h-4 w-1.5 rounded-full bg-white/90 animate-pulse" />
                <span
                  className="h-8 w-1.5 rounded-full bg-[#00f0ff] shadow-[0_0_8px_#00f0ff] animate-pulse"
                  style={{ animationDelay: "0.15s" }}
                />
                <span
                  className="h-10 w-1.5 rounded-full bg-white animate-pulse"
                  style={{ animationDelay: "0.3s" }}
                />
                <span
                  className="h-6 w-1.5 rounded-full bg-[#00f0ff] shadow-[0_0_8px_#00f0ff] animate-pulse"
                  style={{ animationDelay: "0.45s" }}
                />
                <span
                  className="h-4 w-1.5 rounded-full bg-white/90 animate-pulse"
                  style={{ animationDelay: "0.6s" }}
                />
              </>
            ) : (
              <div className="h-5 w-5 rounded-full bg-white/90 shadow-[0_0_18px_#ffffff]" />
            )}
          </div>
        </div>
      </div>

      {/* Status HUD Pill */}
      <div className="mt-2 flex flex-col items-center gap-1.5">
        <div
          className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1 font-mono text-[11px] tracking-[0.2em] transition-colors ${
            meetingMode
              ? "border-[#ff3046] bg-[#ff3046]/20 text-[#ff8a97]"
              : state === "listening"
              ? "border-[#ff3046]/80 bg-[#ff3046]/15 text-[#ff6b7d]"
              : state === "speaking"
              ? "border-[#00f0ff]/70 bg-[#00f0ff]/10 text-[#00f0ff]"
              : "border-white/15 bg-white/5 text-zinc-400"
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              state === "speaking"
                ? "bg-[#00f0ff] shadow-[0_0_8px_#00f0ff]"
                : "bg-[#ff3046] shadow-[0_0_8px_#ff3046]"
            }`}
          />
          {statusLabel}
        </div>

        {interimText && (
          <p className="max-w-md text-center text-xs text-[#00f0ff]/90 italic px-4">
            &ldquo;{interimText}&rdquo;
          </p>
        )}
      </div>
    </div>
  );
}
