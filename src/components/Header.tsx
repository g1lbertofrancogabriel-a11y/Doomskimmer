import React, { useRef } from "react";
import { Paperclip } from "lucide-react";
import { DoomskimmerLogo } from "./DoomskimmerLogo";
import { LinkInput } from "./LinkInput";
import { SyncButton } from "./SyncButton";
import { ACCEPTED_FILE_EXTENSIONS } from "../services/fileUpload";

interface HeaderProps {
  linkValue: string;
  onLinkChange: (val: string) => void;
  onSyncSubmit: (e: React.FormEvent) => void;
  isSyncing: boolean;
  onUploadFile: (file: File) => void;
}

export const Header: React.FC<HeaderProps> = ({
  linkValue,
  onLinkChange,
  onSyncSubmit,
  isSyncing,
  onUploadFile,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onUploadFile(file);
    }
    e.target.value = "";
  };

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

        {/* Right: Dark-gray rounded link input with discreet file upload + bright green SYNC button */}
        <form
          onSubmit={onSyncSubmit}
          className="flex items-center bg-[#505050] rounded-full py-1.5 pl-3 pr-1.5 w-full max-w-[340px] sm:max-w-[480px] lg:max-w-[540px] focus-within:ring-1 focus-within:ring-[#14D800]/70 transition-shadow"
        >
          <LinkInput
            value={linkInputSafe(linkValue)}
            onChange={onLinkChange}
            disabled={isSyncing}
          />
          <input
            ref={fileInputRef}
            type="file"
            accept={ACCEPTED_FILE_EXTENSIONS}
            onChange={handleFileChange}
            className="hidden"
            aria-label="Upload PDF, Word, Excel, or PowerPoint file"
          />
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => fileInputRef.current?.click()}
            title="Upload PDF, DOCX, XLSX, or PPTX file"
            aria-label="Upload PDF, Word, Excel, or PowerPoint file"
            className="p-1.5 mr-1 rounded-full text-neutral-300 hover:text-[#14D800] hover:bg-white/10 disabled:opacity-50 transition-colors cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14D800]"
          >
            <Paperclip className="w-4 h-4" aria-hidden="true" />
          </button>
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

function linkInputSafe(val: string): string {
  return val;
}
