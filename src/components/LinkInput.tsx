import React from "react";
import { X } from "lucide-react";

interface LinkInputProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export const LinkInput: React.FC<LinkInputProps> = ({
  value,
  onChange,
  disabled = false,
}) => {
  return (
    <div className="relative flex-1 flex items-center min-w-0">
      <input
        type="url"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        placeholder="insert document link..."
        aria-label="Insert Google Docs link"
        className="w-full bg-transparent text-sm text-neutral-100 placeholder:text-neutral-300/75 px-4 py-1.5 pr-8 focus:outline-none disabled:opacity-60 truncate"
      />
      {value && !disabled && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Clear document link"
          className="absolute right-2 p-1 rounded-full text-neutral-300 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#14D800]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );
};
