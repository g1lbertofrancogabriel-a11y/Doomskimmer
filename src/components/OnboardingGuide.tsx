import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, ChevronUp, ArrowRight, ShieldCheck } from "lucide-react";
import { DoomskimmerLogo } from "./DoomskimmerLogo";
import { GoogleSignInButton } from "./GoogleSignInButton";

interface OnboardingGuideProps {
  isOpen: boolean;
  hasToken: boolean;
  isLoggingIn: boolean;
  onSignIn: () => void;
  onDismiss: () => void;
}

const GUIDE_STEPS: Array<{ number: number; title: string; detail: string }> = [
  {
    number: 1,
    title: "Copy document link",
    detail: "Copy document link (make sure it is editable to all).",
  },
  {
    number: 2,
    title: "Paste link",
    detail: "Paste link into the dark-gray document input bar at the top header.",
  },
  {
    number: 3,
    title: "Click sync",
    detail: "Click SYNC to connect through Google Docs API v1 and fetch metadata.",
  },
  {
    number: 4,
    title: "Live projection",
    detail:
      "Live Google document is projected; you can access Google Docs through here.",
  },
  {
    number: 5,
    title: "Select document tab",
    detail:
      "Click which tab (if there are multiple tabs detected) of the document you are trying to work on here.",
  },
  {
    number: 6,
    title: "Access the document",
    detail: "Access the document inside the real-time canvas and scroll freely.",
  },
  {
    number: 7,
    title: "Analyze",
    detail:
      "Checks the concept conveyed by the paper, then displays a pop-up of the AI's perception based on its analysis. It then provides a detailed and concise interpretation of its analysis in an auditory output in a formal, calm manner with a slight robotic tone, using clear wording except for necessary jargon.",
  },
  {
    number: 8,
    title: "Consistency Check",
    detail:
      "Adds a progress bar to show that the AI is checking the coherency of the synchronized document. After that, a pop-up displays its rating (S–F; S is highest, then A+, then A, down to F) and provides feedback via formal, calm, slightly robotic audio. If errors are detected, it gives at least 3 suggestions on what to adjust and shows how consistency would be affected if changed.",
  },
];

export const OnboardingGuide: React.FC<OnboardingGuideProps> = ({
  isOpen,
  hasToken,
  isLoggingIn,
  onSignIn,
  onDismiss,
}) => {
  const [showSetupNotes, setShowSetupNotes] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onDismiss();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onDismiss]);

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          key="onboarding-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="onboarding-title"
        >
          <motion.div
            key="onboarding-panel"
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.97 }}
            transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-3xl max-h-[90vh] flex flex-col bg-neutral-950 text-neutral-100 border border-[#14D800]/35 rounded-2xl shadow-2xl overflow-hidden"
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-4 px-6 py-5 bg-black border-b border-neutral-800 shrink-0">
              <div className="flex items-center gap-3.5">
                <DoomskimmerLogo className="w-10 h-10 shrink-0" />
                <div>
                  <h1
                    id="onboarding-title"
                    className="font-display font-bold text-[#14D800] text-lg sm:text-xl tracking-[0.26em] uppercase"
                  >
                    DOOMSKIMMER
                  </h1>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    Pre-Entry Operational Guide — Read all 8 steps before starting
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center gap-2 bg-[#14D800] hover:bg-[#19f000] text-black font-display font-bold text-xs tracking-wider uppercase px-5 py-2.5 rounded-full transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Got it — Start</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            {/* Steps List */}
            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-3">
              <ol className="space-y-2.5">
                {GUIDE_STEPS.map((step) => (
                  <li
                    key={step.number}
                    className="flex items-start gap-3.5 p-3.5 rounded-xl bg-neutral-900/90 border border-neutral-800/90"
                  >
                    <span className="font-mono-tabular w-7 h-7 rounded-full bg-[#14D800] text-black font-bold text-xs flex items-center justify-center shrink-0 mt-0.5">
                      {step.number}
                    </span>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white">
                        {step.number}. {step.title}
                      </p>
                      <p className="text-sm text-neutral-300 leading-relaxed mt-0.5">
                        {step.detail}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>

              {/* Google Cloud & Docs API Setup Notes */}
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setShowSetupNotes((prev) => !prev)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-neutral-900 border border-neutral-800 hover:border-neutral-700 text-left transition-colors cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2 text-xs font-semibold text-neutral-200">
                    <ShieldCheck className="w-4 h-4 text-[#14D800]" aria-hidden="true" />
                    Google Cloud OAuth, API Enablement &amp; Scope Notes
                  </span>
                  {showSetupNotes ? (
                    <ChevronUp className="w-4 h-4 text-neutral-400" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-neutral-400" aria-hidden="true" />
                  )}
                </button>

                <AnimatePresence initial={false}>
                  {showSetupNotes && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2 p-4 rounded-xl bg-black/60 border border-neutral-800 text-xs text-neutral-300 space-y-2 leading-relaxed">
                        <p>
                          <strong className="text-white">Enabled APIs:</strong> Google Docs API
                          (<span className="font-mono text-[#14D800]">docs.googleapis.com</span>) and
                          Google Drive API (
                          <span className="font-mono text-[#14D800]">drive.googleapis.com</span>) must be
                          enabled in the linked Google Cloud project.
                        </p>
                        <p>
                          <strong className="text-white">OAuth Scopes:</strong>{" "}
                          <span className="font-mono text-neutral-200">
                            documents.readonly
                          </span>{" "}
                          (to read document content and tabs via{" "}
                          <span className="font-mono">includeTabsContent=true</span>) and{" "}
                          <span className="font-mono text-neutral-200">
                            drive.metadata.readonly
                          </span>{" "}
                          (to verify sharing and editability permissions).
                        </p>
                        <p>
                          <strong className="text-white">Privacy:</strong> OAuth access tokens are
                          stored strictly in browser memory for your active session and cleared upon
                          sign-out.
                        </p>
                        <p>
                          <strong className="text-white">File Upload &amp; Fact Check:</strong>{" "}
                          You can also upload <span className="font-mono">.pdf</span>,{" "}
                          <span className="font-mono">.docx</span>,{" "}
                          <span className="font-mono">.xlsx</span>, or{" "}
                          <span className="font-mono">.pptx</span> files via the paperclip icon or
                          drag-and-drop onto the canvas. Concept Analysis uses Google Search
                          grounding to provide a live Fact Check indicator.
                        </p>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 bg-black border-t border-neutral-800 shrink-0">
              <div className="flex items-center gap-3">
                {!hasToken && (
                  <GoogleSignInButton
                    onClick={onSignIn}
                    disabled={isLoggingIn}
                    label={isLoggingIn ? "Signing in..." : "Sign in with Google"}
                  />
                )}
                <p className="text-xs text-neutral-400">
                  {hasToken
                    ? "Google account connected."
                    : "Connect Google Docs now or when syncing."}
                </p>
              </div>
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center gap-2 bg-[#14D800] hover:bg-[#19f000] text-black font-display font-bold text-xs tracking-wider uppercase px-6 py-2.5 rounded-full transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                <span>Start</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
