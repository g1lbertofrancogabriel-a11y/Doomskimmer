import React from "react";
import { Loader2 } from "lucide-react";

interface SyncButtonProps {
  isLoading: boolean;
  disabled?: boolean;
}

export const SyncButton: React.FC<SyncButtonProps> = ({
  isLoading,
  disabled = false,
}) => {
  return (
    <button
      type="submit"
      disabled={isLoading || disabled}
      aria-label="Sync Google Doc"
      className="inline-flex items-center justify-center gap-1.5 bg-[#14D800] hover:bg-[#19f000] active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed text-black font-sans font-semibold text-xs sm:text-[13px] tracking-[0.06em] uppercase px-5 sm:px-6 py-1.5 rounded-xl transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
    >
      {isLoading ? (
        <>
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <span>SYNCING</span>
        </>
      ) : (
        <span>SYNC</span>
      )}
    </button>
  );
};
