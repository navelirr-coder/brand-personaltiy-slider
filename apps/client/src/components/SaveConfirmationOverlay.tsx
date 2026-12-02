"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";

interface SaveConfirmationOverlayProps {
  visible: boolean;
  onComplete: () => void;
}

/**
 * Editorial confirmation animation shown after the database confirms a save:
 * a circle fades in, followed by a slow simultaneous pop-up of the checkmark tick
 * and the word "submitted" underneath.
 */
export function SaveConfirmationOverlay({
  visible,
  onComplete,
}: SaveConfirmationOverlayProps) {
  const overlayRef = useRef<HTMLDivElement>(null);
  const circleRef = useRef<HTMLDivElement>(null);
  const tickRef = useRef<SVGSVGElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const completedRef = useRef<boolean>(false);

  const finishOnce = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  };

  useEffect(() => {
    if (!visible) {
      completedRef.current = false;
      return;
    }

    const overlay = overlayRef.current;
    const circle = circleRef.current;
    const tick = tickRef.current;
    const label = labelRef.current;
    if (!overlay || !circle || !tick || !label) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (prefersReducedMotion) {
      const timer = window.setTimeout(finishOnce, 1600);
      return () => window.clearTimeout(timer);
    }

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        onComplete: finishOnce,
      });

      tl.fromTo(
        overlay,
        { opacity: 0 },
        { opacity: 1, duration: 0.35, ease: "power2.out" }
      )
        .fromTo(
          circle,
          { opacity: 0, scale: 0.88 },
          { opacity: 1, scale: 1, duration: 0.6, ease: "power2.out" },
          0.1
        )
        // Tick and "submitted" label pop up together slowly at the exact same speed
        .fromTo(
          tick,
          { opacity: 0, scale: 0.45 },
          {
            opacity: 1,
            scale: 1,
            duration: 0.9,
            ease: "back.out(1.45)",
          },
          0.55
        )
        .fromTo(
          label,
          { opacity: 0, y: 10, scale: 0.82 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.9,
            ease: "back.out(1.45)",
          },
          0.55
        )
        // Hold briefly, then fade out cleanly back to the locked sliders
        .to(
          overlay,
          {
            opacity: 0,
            duration: 0.45,
            ease: "power2.inOut",
          },
          "+=1.35"
        );
    }, overlay);

    return () => ctx.revert();
  }, [visible, onComplete]);

  useEffect(() => {
    if (!visible) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        finishOnce();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [visible, onComplete]);

  if (!visible) return null;

  return (
    <div
      ref={overlayRef}
      role="status"
      aria-live="polite"
      onClick={finishOnce}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-[2px]"
    >
      <div className="flex flex-col items-center gap-4 select-none">
        <div
          ref={circleRef}
          className="flex h-16 w-16 items-center justify-center rounded-full border border-[#22c55e]/80 bg-[#22c55e]/10"
        >
          <svg
            ref={tickRef}
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
          >
            <path
              d="M5 12.5L9.5 17L19 7.5"
              stroke="#22c55e"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </div>

        <span
          ref={labelRef}
          className="text-[13px] font-normal tracking-[0.12em] text-[#ececec]"
        >
          submitted
        </span>
      </div>
    </div>
  );
}
