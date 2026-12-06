import React from "react";

interface DoomskimmerLogoProps {
  className?: string;
}

export const DoomskimmerLogo: React.FC<DoomskimmerLogoProps> = ({
  className = "w-12 h-12",
}) => {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <circle cx="32" cy="32" r="28.5" stroke="#14C800" strokeWidth="4.5" fill="#000000" />
      {/* Left wing/horn matching PDF emblem */}
      <path
        d="M15.5 18.5C18.5 20.5 24 23.5 29.5 27L30.5 47.5L16.5 34C13.5 30 13 23 15.5 18.5Z"
        fill="#14C800"
      />
      {/* Right wing/horn matching PDF emblem */}
      <path
        d="M48.5 18.5C45.5 20.5 40 23.5 34.5 27L33.5 47.5L47.5 34C50.5 30 51 23 48.5 18.5Z"
        fill="#14C800"
      />
      {/* Center notch */}
      <path d="M27.5 21L32 25.5L36.5 21L32 28.5L27.5 21Z" fill="#14C800" />
    </svg>
  );
};
