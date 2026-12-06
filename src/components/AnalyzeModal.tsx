import React, { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  X,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Globe,
  ExternalLink,
  Loader2,
} from "lucide-react";
import type { AnalyzeResult, FactCheckVerdict } from "../types/doomskimmer";
import type { TtsEngineMode, TtsPlaybackState } from "../services/ttsService";
import { sanitizeFriendlyErrorMessage } from "../services/analysisService";
import { AudioControls } from "./AudioControls";

interface AnalyzeModalProps {
  isOpen: boolean;
  docTitle: string;
  tabTitle: string;
  result: AnalyzeResult | null;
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

function getFactCheckStyle(verdict: FactCheckVerdict): {
  label: string;
  badgeClass: string;
  panelClass: string;
  Icon: React.FC<{ className?: string }>;
} {
  switch (verdict) {
    case "VERIFIED":
      return {
        label: "Verified",
        badgeClass: "bg-[#14D800] text-black",
        panelClass: "border-[#14D800]/50 bg-[#14D800]/10",
        Icon: CheckCircle2,
      };
    case "PARTIALLY_VERIFIED":
      return {
        label: "Partially Verified",
        badgeClass: "bg-amber-400 text-black",
        panelClass: "border-amber-400/45 bg-amber-400/10",
        Icon: AlertTriangle,
      };
    case "DISPUTED":
      return {
        label: "Disputed",
        badgeClass: "bg-red-500 text-white",
        panelClass: "border-red-500/50 bg-red-500/10",
        Icon: XCircle,
      };
    case "UNVERIFIABLE":
    default:
      return {
        label: "Unverifiable",
        badgeClass: "bg-neutral-700 text-neutral-100",
        panelClass: "border-neutral-700 bg-neutral-900",
        Icon: HelpCircle,
      };
  }
}

export const AnalyzeModal: React.FC<AnalyzeModalProps> = ({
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

  const factMeta = result?.factCheck
    ? getFactCheckStyle(result.factCheck.overallVerdict)
    : null;

  const friendlyErrorMessage = error
    ? sanitizeFriendlyErrorMessage(error)
    : null;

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
            className="w-full max-w-3xl max-h-[88vh] flex flex-col bg-neutral-950 text-neutral-100 border border-[#14D800]/45 rounded-2xl shadow-2xl overflow-hidden"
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
                  AI Perception, Interpretation &amp; Fact Check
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
                        Analysis Temporarily Unavailable
                      </h3>
                      <p className="text-sm text-neutral-200 leading-relaxed">
                        {friendlyErrorMessage}
                      </p>
                    </div>
                  </div>
                  <div className="pt-1 flex items-center gap-3">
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
                          <span>RETRYING ANALYSIS...</span>
                        </>
                      ) : (
                        <>
                          <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>RETRY ANALYSIS</span>
                        </>
                      )}
                    </button>
                  </div>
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

                  {/* Fact Check Indicator powered by Google Search Grounding */}
                  {result.factCheck && factMeta && (
                    <section
                      aria-label="Fact Check Indicator"
                      className={`p-4 rounded-xl border space-y-3 ${factMeta.panelClass}`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Globe
                            className="w-4 h-4 text-[#14D800]"
                            aria-hidden="true"
                          />
                          <h3 className="text-xs font-mono-tabular uppercase tracking-wider text-white">
                            Fact Check · Google Search Grounding
                          </h3>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-bold uppercase tracking-wider ${factMeta.badgeClass}`}
                        >
                          <factMeta.Icon className="w-3.5 h-3.5" />
                          <span>{factMeta.label}</span>
                        </span>
                      </div>

                      <p className="text-sm text-neutral-100 leading-relaxed">
                        {result.factCheck.summary}
                      </p>

                      {result.factCheck.claims.length > 0 && (
                        <div className="space-y-2 pt-1">
                          {result.factCheck.claims.map((item, idx) => {
                            const itemMeta = getFactCheckStyle(item.verdict);
                            return (
                              <div
                                key={idx}
                                className="p-3 rounded-lg bg-black/55 border border-neutral-800 space-y-1.5"
                              >
                                <div className="flex flex-wrap items-start justify-between gap-2">
                                  <p className="text-xs font-semibold text-white flex-1">
                                    {item.claim}
                                  </p>
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase shrink-0 ${itemMeta.badgeClass}`}
                                  >
                                    <itemMeta.Icon className="w-3 h-3" />
                                    <span>{itemMeta.label}</span>
                                  </span>
                                </div>
                                <p className="text-xs text-neutral-300 leading-relaxed">
                                  {item.explanation}
                                </p>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {result.factCheck.sources.length > 0 && (
                        <div className="pt-1 space-y-1.5">
                          <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-neutral-400">
                            Verified Search Sources ({result.factCheck.sources.length})
                          </p>
                          <ul className="flex flex-wrap gap-2">
                            {result.factCheck.sources.map((src, sIdx) => (
                              <li key={sIdx}>
                                <a
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-black/70 hover:bg-black border border-neutral-700 hover:border-[#14D800] text-xs text-neutral-200 hover:text-[#14D800] transition-colors"
                                >
                                  <span className="max-w-[220px] truncate">
                                    {src.title}
                                  </span>
                                  <ExternalLink
                                    className="w-3 h-3 shrink-0"
                                    aria-hidden="true"
                                  />
                                </a>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </section>
                  )}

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
