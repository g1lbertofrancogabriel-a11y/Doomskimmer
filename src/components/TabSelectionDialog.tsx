import React, { useState, useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { FileText, CheckCircle2, ArrowRight, X } from "lucide-react";
import type { DocumentTabInfo } from "../types/doomskimmer";

interface TabSelectionDialogProps {
  isOpen: boolean;
  docTitle: string;
  tabs: DocumentTabInfo[];
  initialTabId: string | null;
  onConfirmTab: (tabId: string) => void;
  onClose?: () => void;
}

export const TabSelectionDialog: React.FC<TabSelectionDialogProps> = ({
  isOpen,
  docTitle,
  tabs,
  initialTabId,
  onConfirmTab,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string>(
    initialTabId || tabs[0]?.tabId || ""
  );

  useEffect(() => {
    if (isOpen) {
      setSelectedId(initialTabId || tabs[0]?.tabId || "");
    }
  }, [isOpen, initialTabId, tabs]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (selectedId) {
      onConfirmTab(selectedId);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.aside
          key="tab-selection-dialog"
          initial={{ opacity: 0, x: -32 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -32 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className="fixed left-4 sm:left-6 top-24 bottom-24 z-30 w-[calc(100vw-2rem)] sm:w-96 max-h-[calc(100vh-11rem)] flex flex-col bg-neutral-950 text-white border border-[#14D800]/60 rounded-2xl shadow-2xl overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="tab-dialog-heading"
        >
          <div className="px-5 py-4 bg-black border-b border-neutral-800 flex items-start justify-between gap-3">
            <div>
              <p className="text-[11px] font-mono-tabular uppercase tracking-wider text-[#14D800]">
                {tabs.length} Tabs Detected · {docTitle}
              </p>
              <h2
                id="tab-dialog-heading"
                className="text-base font-semibold text-white mt-1.5 leading-snug"
              >
                what specific tab to you want to use Doomskimmer unto?
              </h2>
            </div>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close tab selection"
                className="p-1.5 rounded-full text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="flex-1 flex flex-col min-h-0">
            <fieldset className="flex-1 overflow-y-auto p-4 space-y-2">
              <legend className="sr-only">
                what specific tab to you want to use Doomskimmer unto?
              </legend>
              {tabs.map((tab, idx) => {
                const checked = selectedId === tab.tabId;
                return (
                  <label
                    key={tab.tabId}
                    style={{
                      marginLeft: `${Math.min(tab.nestingLevel, 3) * 14}px`,
                    }}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-xl border transition-all cursor-pointer ${
                      checked
                        ? "bg-[#14D800]/15 border-[#14D800] text-white"
                        : "bg-neutral-900/90 border-neutral-800 text-neutral-300 hover:border-neutral-600 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        type="radio"
                        name="doomskimmer-doc-tab"
                        value={tab.tabId}
                        checked={checked}
                        onChange={() => setSelectedId(tab.tabId)}
                        className="sr-only"
                      />
                      {checked ? (
                        <CheckCircle2
                          className="w-4 h-4 text-[#14D800] shrink-0"
                          aria-hidden="true"
                        />
                      ) : (
                        <FileText
                          className="w-4 h-4 text-neutral-500 shrink-0"
                          aria-hidden="true"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">
                          {tab.title || `Tab ${idx + 1}`}
                        </p>
                        <p className="text-xs text-neutral-400 font-mono-tabular">
                          {tab.wordCount.toLocaleString()} words
                        </p>
                      </div>
                    </div>
                    <span
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                        checked ? "border-[#14D800]" : "border-neutral-600"
                      }`}
                      aria-hidden="true"
                    >
                      {checked && (
                        <span className="w-2 h-2 rounded-full bg-[#14D800]" />
                      )}
                    </span>
                  </label>
                );
              })}
            </fieldset>

            <div className="px-5 py-4 bg-black border-t border-neutral-800 shrink-0">
              <button
                type="submit"
                disabled={!selectedId}
                className="w-full inline-flex items-center justify-center gap-2 bg-[#14D800] hover:bg-[#19f000] disabled:opacity-50 text-black font-display font-bold text-xs tracking-wider uppercase px-5 py-3 rounded-full transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Access Selected Tab</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
