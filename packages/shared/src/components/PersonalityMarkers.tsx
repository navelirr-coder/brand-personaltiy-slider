import React from "react";

interface ThumbsUpIconProps {
  size?: number;
  className?: string;
  variant?: "solid" | "ghost";
}

/**
 * Bright green thumbs-up SVG icon with a crisp white outline matching the editorial reference.
 * Supports a subtle ghost variant for version-comparison baseline markers.
 */
export function IdealThumbIcon({
  size = 18,
  className,
  variant = "solid",
}: ThumbsUpIconProps) {
  const isGhost = variant === "ghost";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      style={isGhost ? { opacity: 0.45 } : undefined}
    >
      <path
        d="M7 10.5V20.5H4.2C3.53726 20.5 3 19.9627 3 19.3V11.7C3 11.0373 3.53726 10.5 4.2 10.5H7ZM7 10.5L10.35 3.8C10.75 3 11.75 2.75 12.5 3.25C13.15 3.68 13.42 4.5 13.18 5.24L12.1 9.5H18.45C19.82 9.5 20.84 10.77 20.54 12.11L19.08 18.61C18.85 19.65 17.93 20.5 16.86 20.5H7"
        fill={isGhost ? "rgba(22, 163, 74, 0.2)" : "#16a34a"}
        stroke={isGhost ? "#4ade80" : "#ffffff"}
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface CurrentDotIconProps {
  variant?: "marker" | "legend";
}

export function CurrentDotIcon({ variant = "marker" }: CurrentDotIconProps) {
  return (
    <span
      className={
        variant === "legend"
          ? "bps-red-dot bps-red-dot--legend"
          : "bps-red-dot"
      }
      aria-hidden="true"
    />
  );
}
