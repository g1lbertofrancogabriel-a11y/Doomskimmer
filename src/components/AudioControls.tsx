import React from "react";
import { RotateCcw, Square, Volume2, VolumeX, Cpu } from "lucide-react";
import type { TtsEngineMode, TtsPlaybackState } from "../services/ttsService";

interface AudioControlsProps {
  playbackState: TtsPlaybackState;
  isMuted: boolean;
  engineMode: TtsEngineMode;
  onToggleMute: () => void;
  onReplay: () => void;
  onStop: () => void;
  onChangeEngine: (mode: TtsEngineMode) => void;
}

export const AudioControls: React.FC<AudioControlsProps> = ({
  playbackState,
  isMuted,
  engineMode,
  onToggleMute,
  onReplay,
  onStop,
  onChangeEngine,
}) => {
  const statusLabel = isMuted
    ? "Muted"
    : playbackState === "loading"
    ? "Synthesizing voice..."
    : playbackState === "playing"
    ? "Speaking (formal robotic cadence)"
    : playbackState === "error"
    ? "Audio unavailable"
    : "Audio ready";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 bg-black/80 border border-neutral-800 rounded-xl px-4 py-3">
      <div className="flex items-center gap-2.5">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? "Unmute audio output" : "Mute audio output"}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
            isMuted
              ? "bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30"
              : "bg-neutral-800 text-neutral-100 hover:bg-neutral-700"
          }`}
        >
          {isMuted ? (
            <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <Volume2 className="w-3.5 h-3.5 text-[#14D800]" aria-hidden="true" />
          )}
          <span>{isMuted ? "Muted" : "Mute"}</span>
        </button>

        <button
          type="button"
          onClick={onReplay}
          disabled={isMuted}
          aria-label="Replay audio interpretation"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#14D800] hover:bg-[#19f000] disabled:opacity-45 disabled:cursor-not-allowed text-black text-xs font-bold transition-colors cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Replay</span>
        </button>

        {(playbackState === "playing" || playbackState === "loading") && (
          <button
            type="button"
            onClick={onStop}
            aria-label="Stop audio playback"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 text-xs font-medium transition-colors cursor-pointer"
          >
            <Square className="w-3 h-3 fill-current" aria-hidden="true" />
            <span>Stop</span>
          </button>
        )}
      </div>

      <div className="flex items-center gap-3">
        <span className="text-xs text-neutral-400">{statusLabel}</span>
        <div
          className="inline-flex items-center p-0.5 rounded-lg bg-neutral-900 border border-neutral-800"
          role="group"
          aria-label="Voice engine selection"
        >
          <button
            type="button"
            onClick={() => onChangeEngine("synth")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              engineMode === "synth"
                ? "bg-neutral-700 text-white"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <Cpu className="w-3 h-3" aria-hidden="true" />
            <span>Robotic Synth</span>
          </button>
          <button
            type="button"
            onClick={() => onChangeEngine("neural")}
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
              engineMode === "neural"
                ? "bg-neutral-700 text-white"
                : "text-neutral-400 hover:text-white"
            }`}
          >
            <span>Neural Voice</span>
          </button>
        </div>
      </div>
    </div>
  );
};
