import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";

interface ProgressBarProps {
  isVisible: boolean;
  title: string;
  stages: string[];
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  isVisible,
  title,
  stages,
}) => {
  const [progress, setProgress] = useState(8);

  useEffect(() => {
    if (!isVisible) {
      setProgress(8);
      return;
    }
    setProgress(12);
    const interval = window.setInterval(() => {
      setProgress((prev) => {
        if (prev >= 92) return prev;
        const step = prev < 50 ? 7 : prev < 78 ? 4 : 1.5;
        return Math.min(92, prev + step);
      });
    }, 320);

    return () => window.clearInterval(interval);
  }, [isVisible]);

  const stageIndex =
    stages.length > 0
      ? Math.min(
          stages.length - 1,
          Math.floor((progress / 100) * stages.length)
        )
      : 0;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="progress-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="status"
          aria-live="polite"
          aria-label={title}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: -8 }}
            transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md bg-neutral-950 border border-[#14D800]/50 rounded-2xl p-6 shadow-2xl text-white space-y-4"
          >
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-display font-bold text-sm tracking-[0.16em] uppercase text-[#14D800]">
                {title}
              </h2>
              <span className="font-mono-tabular text-xs font-semibold text-neutral-300">
                {Math.round(progress)}%
              </span>
            </div>

            <div className="w-full h-3 bg-neutral-800 rounded-full overflow-hidden p-0.5 border border-neutral-700">
              <motion.div
                className="h-full bg-[#14D800] rounded-full"
                initial={{ width: "8%" }}
                animate={{ width: `${progress}%` }}
                transition={{ duration: 0.28, ease: "easeOut" }}
              />
            </div>

            <p className="text-xs text-neutral-300 leading-relaxed">
              {stages[stageIndex] || "Processing document..."}
            </p>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
