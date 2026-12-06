import React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Loader2 } from "lucide-react";

interface BottomControlTrayProps {
  isExpanded: boolean;
  onToggleExpand: () => void;
  hasActiveTab: boolean;
  isAnalyzing: boolean;
  isCheckingConsistency: boolean;
  onAnalyze: () => void;
  onConsistencyCheck: () => void;
}

export const BottomControlTray: React.FC<BottomControlTrayProps> = ({
  isExpanded,
  onToggleExpand,
  hasActiveTab,
  isAnalyzing,
  isCheckingConsistency,
  onAnalyze,
  onConsistencyCheck,
}) => {
  return (
    <div className="fixed bottom-4 left-3 sm:bottom-5 sm:left-4 z-30 flex items-center">
      {/* Main PDF-Canonical Bottom-Left Control Tray (Page 1 green circle <-> Page 2 black pill with green-ringed ||| + ANALYZE + CONSISTENCY CHECK) */}
      <motion.div
        layout
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className={`flex items-center rounded-full ${
          isExpanded
            ? "bg-black px-2.5 py-2 gap-3 sm:gap-3.5 shadow-2xl"
            : "bg-transparent p-0"
        }`}
      >
        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          aria-label={isExpanded ? "Collapse menu tray" : "Expand menu tray"}
          className={`w-13 h-13 sm:w-14 sm:h-14 rounded-full flex items-center justify-center transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14D800] ${
            isExpanded
              ? "bg-black border-2 border-[#14C800] hover:bg-neutral-900"
              : "bg-[#14D800] hover:bg-[#19f000] shadow-lg"
          }`}
        >
          <motion.div
            animate={{ rotate: isExpanded ? 90 : 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col gap-1.5 items-center justify-center"
            aria-hidden="true"
          >
            <span
              className={`w-4 h-0.5 rounded-full block transition-colors ${
                isExpanded ? "bg-[#14C800]" : "bg-black"
              }`}
            />
            <span
              className={`w-4 h-0.5 rounded-full block transition-colors ${
                isExpanded ? "bg-[#14C800]" : "bg-black"
              }`}
            />
            <span
              className={`w-4 h-0.5 rounded-full block transition-colors ${
                isExpanded ? "bg-[#14C800]" : "bg-black"
              }`}
            />
          </motion.div>
        </button>

        <AnimatePresence initial={false}>
          {isExpanded && (
            <motion.div
              key="tray-actions"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex items-center gap-2.5 sm:gap-3 pr-2 overflow-hidden"
            >
              <button
                type="button"
                onClick={onAnalyze}
                disabled={isAnalyzing || isCheckingConsistency}
                aria-label="Analyze document concept"
                title={
                  hasActiveTab
                    ? "Analyze concept conveyed by the active tab"
                    : "Sync a Google Doc first"
                }
                className="inline-flex items-center gap-1.5 bg-[#14D800] hover:bg-[#19f000] active:scale-[0.98] disabled:cursor-wait text-black font-sans font-semibold text-xs sm:text-[13px] tracking-[0.06em] uppercase px-4 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {isAnalyzing && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>ANALYZE</span>
              </button>

              <button
                type="button"
                onClick={onConsistencyCheck}
                disabled={isAnalyzing || isCheckingConsistency}
                aria-label="Run consistency check"
                title={
                  hasActiveTab
                    ? "Check document coherence and consistency"
                    : "Sync a Google Doc first"
                }
                className="inline-flex items-center gap-1.5 bg-[#14D800] hover:bg-[#19f000] active:scale-[0.98] disabled:cursor-wait text-black font-sans font-semibold text-xs sm:text-[13px] tracking-[0.06em] uppercase px-4 py-2 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {isCheckingConsistency && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                )}
                <span>CONSISTENCY CHECK</span>
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
};
