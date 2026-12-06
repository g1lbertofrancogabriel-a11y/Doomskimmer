import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { X, RefreshCw, AlertCircle, ArrowRight, Loader2 } from "lucide-react";
import type { ConsistencyRating, ConsistencyResult } from "../types/doomskimmer";
import type { TtsEngineMode, TtsPlaybackState } from "../services/ttsService";
import { sanitizeFriendlyErrorMessage } from "../services/analysisService";
import { AudioControls } from "./AudioControls";

interface ConsistencyModalProps {
  isOpen: boolean;
  docTitle: string;
  tabTitle: string;
  result: ConsistencyResult | null;
  error: string | null;
  isRetrying?: boolean;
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

function getRatingMeta(rating: ConsistencyRating): {
  label: string;
  badgeClass: string;
} {
  if (rating === "S" || rating === "A+" || rating === "A" || rating === "A-") {
    return {
      label: rating === "S" ? "Exemplary Coherence" : "High Coherence",
      badgeClass: "bg-[#14D800] text-black border-[#14D800]",
    };
  }
  if (rating.startsWith("B")) {
    return {
      label: "Moderate-Good Coherence",
      badgeClass: "bg-emerald-400 text-black border-emerald-400",
    };
  }
  if (rating.startsWith("C")) {
    return {
      label: "Mixed Coherence",
      badgeClass: "bg-amber-400 text-black border-amber-400",
    };
  }
  if (rating.startsWith("D")) {
    return {
      label: "Weak Coherence",
      badgeClass: "bg-orange-500 text-black border-orange-500",
    };
  }
  return {
    label: "Critical Inconsistency",
    badgeClass: "bg-red-500 text-white border-red-500",
  };
}

export const ConsistencyModal: React.FC<ConsistencyModalProps> = ({
  isOpen,
  docTitle,
  tabTitle,
  result,
  error,
  isRetrying = false,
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

  const ratingMeta = result ? getRatingMeta(result.rating) : null;
  const friendlyErrorMessage = error
    ? sanitizeFriendlyErrorMessage(error)
    : null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="consistency-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="consistency-modal-title"
        >
          <motion.div
            key="consistency-panel"
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -12 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-neutral-950 text-neutral-100 border border-[#14D800]/45 rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="px-6 py-4 bg-black border-b border-neutral-800 flex items-center justify-between gap-4 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#14D800] truncate">
                  Consistency Check · {docTitle} / {tabTitle}
                </p>
                <h2
                  id="consistency-modal-title"
                  className="font-display font-bold text-lg text-white mt-0.5"
                >
                  Coherence Rating &amp; Adjustment Impact
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close consistency modal"
                className="p-2 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {friendlyErrorMessage ? (
                <div
                  role="alert"
                  className="bg-black border border-[#14D800]/65 rounded-xl p-6 space-y-4 font-sans"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-9 h-9 rounded-full bg-[#14D800]/15 border border-[#14D800]/40 flex items-center justify-center shrink-0 mt-0.5">
                      <AlertCircle
                        className="w-5 h-5 text-[#14D800]"
                        aria-hidden="true"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-semibold text-white tracking-tight">
                        Consistency Check Temporarily Unavailable
                      </h3>
                      <p className="text-sm text-neutral-200 leading-relaxed">
                        {friendlyErrorMessage}
                      </p>
                    </div>
                  </div>
                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={onRetry}
                      disabled={isRetrying}
                      aria-busy={isRetrying}
                      className="inline-flex items-center gap-2 bg-[#14D800] hover:bg-[#19f000] disabled:opacity-60 disabled:cursor-not-allowed text-black font-sans font-bold text-xs tracking-wider uppercase px-5 py-2.5 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                    >
                      {isRetrying ? (
                        <>
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                          <span>RETRYING CHECK...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>RETRY CONSISTENCY CHECK</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              ) : result && ratingMeta ? (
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

                  {/* Rating + Rationale Summary */}
                  <section className="flex flex-col sm:flex-row items-stretch sm:items-center gap-5 p-5 rounded-2xl bg-neutral-900 border border-neutral-800">
                    <div className="flex flex-col items-center justify-center shrink-0 sm:pr-5 sm:border-r sm:border-neutral-800">
                      <div
                        className={`w-20 h-20 rounded-2xl border-2 flex items-center justify-center font-display font-extrabold text-4xl tracking-tight ${ratingMeta.badgeClass}`}
                        aria-label={`Consistency rating ${result.rating}`}
                      >
                        {result.rating}
                      </div>
                      <span className="text-[11px] font-mono-tabular text-neutral-300 mt-2 text-center">
                        Scale: S (Highest) – F
                      </span>
                    </div>

                    <div className="flex-1 space-y-1.5 min-w-0">
                      <p className="text-xs font-mono-tabular uppercase tracking-wider text-[#14D800]">
                        {ratingMeta.label}
                      </p>
                      <p className="text-sm text-white leading-relaxed">
                        {result.ratingRationale}
                      </p>
                      <p className="text-sm text-neutral-300 leading-relaxed pt-1">
                        {result.feedback}
                      </p>
                    </div>
                  </section>

                  {/* Spoken Transcript */}
                  <section className="p-4 rounded-xl bg-black/50 border border-neutral-800 space-y-1.5">
                    <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-neutral-400">
                      Auditory Feedback Transcript
                    </h3>
                    <p className="text-sm text-neutral-200 leading-relaxed">
                      {result.spokenSummary}
                    </p>
                  </section>

                  {/* Suggestions with Expected Consistency Impact */}
                  <section className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-400">
                        Recommended Adjustments ({result.suggestions.length})
                      </h3>
                      <span className="text-xs text-neutral-500">
                        Includes projected coherence effect
                      </span>
                    </div>

                    <div className="space-y-3">
                      {result.suggestions.map((item, idx) => (
                        <article
                          key={item.id || idx}
                          className="p-4 rounded-xl bg-neutral-900/90 border border-neutral-800 space-y-2.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono-tabular text-xs font-bold text-black bg-[#14D800] px-2 py-0.5 rounded">
                                #{idx + 1}
                              </span>
                              <h4 className="text-sm font-semibold text-white">
                                {item.issueArea}
                              </h4>
                            </div>
                            <span className="font-mono-tabular text-xs font-semibold text-[#14D800] inline-flex items-center gap-1">
                              <span>Projected Shift:</span>
                              <span>{item.projectedRatingShift}</span>
                            </span>
                          </div>

                          <p className="text-xs text-neutral-400 leading-relaxed">
                            <strong className="text-neutral-300">Observed:</strong>{" "}
                            {item.currentObservation}
                          </p>

                          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                            <div className="p-3 rounded-lg bg-black/50 border border-neutral-800">
                              <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-neutral-400 mb-1">
                                Suggested Adjustment
                              </p>
                              <p className="text-sm text-neutral-100 leading-relaxed">
                                {item.adjustment}
                              </p>
                            </div>
                            <div className="p-3 rounded-lg bg-[#14D800]/10 border border-[#14D800]/30">
                              <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#14D800] mb-1 flex items-center gap-1">
                                <ArrowRight className="w-3 h-3" aria-hidden="true" />
                                <span>Effect on Consistency if Changed</span>
                              </p>
                              <p className="text-sm text-neutral-100 leading-relaxed">
                                {item.consistencyImpact}
                              </p>
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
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
