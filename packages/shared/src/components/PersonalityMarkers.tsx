import React from "react";

interface IdealMarkerIconProps {
  size?: number;
  className?: string;
  variant?: "solid" | "ghost";
}

/**
 * Bright green circular dot marker for the Ideal brand personality position.
 * Supports a subtle ghost variant for version-comparison baseline markers.
 */
export function IdealThumbIcon({
  size = 13,
  className,
  variant = "solid",
}: IdealMarkerIconProps) {
  const isGhost = variant === "ghost";
  return (
    <span
      className={className}
      aria-hidden="true"
      style={{
        display: "inline-block",
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: "9999px",
        backgroundColor: isGhost ? "rgba(34, 197, 94, 0.22)" : "#22c55e",
        border: isGhost
          ? "1.5px solid rgba(74, 222, 128, 0.75)"
          : "1.5px solid #ffffff",
        opacity: isGhost ? 0.65 : 1,
      }}
    />
  );
}
