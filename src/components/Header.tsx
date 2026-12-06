import React from "react";
import { DoomskimmerLogo } from "./DoomskimmerLogo";
import { LinkInput } from "./LinkInput";
import { SyncButton } from "./SyncButton";

interface HeaderProps {
  linkValue: string;
  onLinkChange: (val: string) => void;
  onSyncSubmit: (e: React.FormEvent) => void;
  isSyncing: boolean;
}

export const Header: React.FC<HeaderProps> = ({
  linkValue,
  onLinkChange,
  onSyncSubmit,
  isSyncing,
}) => {
  return (
    <header className="relative w-full bg-black text-white shrink-0 z-20">
      <div className="flex items-center justify-between gap-4 sm:gap-8 pl-4 sm:pl-6 pr-8 sm:pr-14 py-3.5 sm:py-4">
        {/* Left: Green circular Doomskimmer logo + wide-spaced green wordmark */}
        <div className="flex items-center gap-4 sm:gap-6 shrink-0">
          <DoomskimmerLogo className="w-11 h-11 sm:w-13 sm:h-13 shrink-0" />
          <span className="font-display font-bold text-[#14C800] text-base sm:text-xl lg:text-[22px] tracking-[0.34em] sm:tracking-[0.42em] uppercase whitespace-nowrap select-none">
            DOOMSKIMMER
          </span>
        </div>

        {/* Right: Dark-gray rounded link input containing bright green SYNC button */}
        <form
          onSubmit={onSyncSubmit}
          className="flex items-center bg-[#505050] rounded-full py-1.5 pl-3 pr-1.5 w-full max-w-[340px] sm:max-w-[480px] lg:max-w-[540px] focus-within:ring-1 focus-within:ring-[#14D800]/70 transition-shadow"
        >
          <LinkInput
            value={linkValue}
            onChange={onLinkChange}
            disabled={isSyncing}
          />
          <SyncButton isLoading={isSyncing} />
        </form>
      </div>

      {/* Signature right-edge bright green vertical accent bar matching PDF */}
      <div
        className="absolute top-0 right-0 bottom-0 w-4 sm:w-5 bg-[#14C800]"
        aria-hidden="true"
      />
    </header>
  );
};
