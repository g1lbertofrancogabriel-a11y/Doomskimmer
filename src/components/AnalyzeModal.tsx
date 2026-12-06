import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X, RefreshCw, AlertCircle } from "lucide-react";
import type { AnalyzeResult } from "../types/doomskimmer";
import type { TtsEngineMode, TtsPlaybackState } from "../services/ttsService";
import { AudioControls } from "./AudioControls";

interface AnalyzeModalProps {
  isOpen: boolean;
  docTitle: string;
  tabTitle: string;
  result: AnalyzeResult | null;
  error: string | null;
  playbackState: TtsPlaybackState;
  isMuted: boolean;
  engineMode: TtsEngineMode;
  onClose: () => void;
  onRetry: () => void;
  onToggleMute: () => void;
  onReplay: () => void;
  onStopAudio: () => void;
  onChangeEngine: (mode: TtsEngineMode) => void;
}

export const AnalyzeModal: React.FC<AnalyzeModalProps> = ({
  isOpen,
  docTitle,
  tabTitle,
  result,
  error,
  playbackState,
  isMuted,
  engineMode,
  onClose,
  onRetry,
  onToggleMute,
  onReplay,
  onStopAudio,
  onChangeEngine,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="analyze-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="analyze-modal-title"
        >
          <motion.div
            key="analyze-panel"
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-2xl max-h-[88vh] flex flex-col bg-neutral-950 text-neutral-100 border border-[#14D800]/45 rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-black border-b border-neutral-800 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#14D800] truncate">
                  Concept Analysis · {docTitle} / {tabTitle}
                </p>
                <h2
                  id="analyze-modal-title"
                  className="font-display font-bold text-lg text-white mt-0.5"
                >
                  AI Perception &amp; Concept Interpretation
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close analysis modal"
                className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {error ? (
                <div className="bg-red-950/40 border border-red-500/40 rounded-xl p-5 space-y-3">
                  <div className="flex items-start gap-3">
                    <AlertCircle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                      <h3 className="text-sm font-semibold text-red-200">
                        Concept Analysis Error
                      </h3>
                      <p className="text-sm text-red-300 mt-1">{error}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={onRetry}
                    className="inline-flex items-center gap-2 bg-[#14D800] hover:bg-[#19f000] text-black font-display font-bold text-xs tracking-wider uppercase px-4 py-2 rounded-full transition-colors cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retry Analysis</span>
                  </button>
                </div>
              ) : result ? (
                <>
                  {/* Audio Controls */}
                  <AudioControls
                    playbackState={playbackState}
                    isMuted={isMuted}
                    engineMode={engineMode}
                    onToggleMute={onToggleMute}
                    onReplay={onReplay}
                    onStop={onStopAudio}
                    onChangeEngine={onChangeEngine}
                  />

                  {/* AI Perception Highlight */}
                  <section className="p-4 rounded-xl bg-neutral-900 border border-[#14D800]/35 space-y-1.5">
                    <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-[#14D800]">
                      AI Perception
                    </h3>
                    <p className="text-sm sm:text-[15px] text-white leading-relaxed">
                      {result.aiPerception}
                    </p>
                  </section>

                  {/* Spoken Interpretation Transcript */}
                  <section className="p-4 rounded-xl bg-black/50 border border-neutral-800 space-y-1.5">
                    <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-400">
                      Auditory Interpretation Transcript
                    </h3>
                    <p className="text-sm text-neutral-200 leading-relaxed">
                      {result.conciseInterpretation}
                    </p>
                  </section>

                  {/* Main Topic & Purpose */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="p-4 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-1">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                        Main Topic
                      </h3>
                      <p className="text-sm text-neutral-200 leading-relaxed">
                        {result.mainTopic}
                      </p>
                    </div>
                    <div className="p-4 rounded-xl bg-neutral-900/70 border border-neutral-800 space-y-1">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                        Purpose
                      </h3>
                      <p className="text-sm text-neutral-200 leading-relaxed">
                        {result.purpose}
                      </p>
                    </div>
                  </div>

                  {/* Key Claims */}
                  <section className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                      Key Claims Conveyed
                    </h3>
                    <ul className="space-y-2">
                      {result.keyClaims.map((claim, idx) => (
                        <li
                          key={idx}
                          className="flex items-start gap-2.5 text-sm text-neutral-200 bg-neutral-900/60 border border-neutral-800/80 rounded-lg px-3.5 py-2.5"
                        >
                          <span className="font-mono-tabular text-xs font-bold text-[#14D800] mt-0.5 shrink-0">
                            0{idx + 1}.
                          </span>
                          <span className="leading-relaxed">{claim}</span>
                        </li>
                      ))}
                    </ul>
                  </section>

                  {/* Document Structure */}
                  <section className="p-4 rounded-xl bg-neutral-900/60 border border-neutral-800 space-y-1">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                      Document Structure
                    </h3>
                    <p className="text-sm text-neutral-300 leading-relaxed">
                      {result.structureSummary}
                    </p>
                  </section>
                </>
              ) : null}
            </div>

            {/* Footer */}
            <div className="px-6 py-3.5 bg-black border-t border-neutral-800 flex justify-end shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-full bg-neutral-800 hover:bg-neutral-700 text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
