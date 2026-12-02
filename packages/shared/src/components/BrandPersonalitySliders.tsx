"use client";

import React, { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { PERSONALITY_SPECTRUMS } from "../slider-data/personalitySliders";
import type {
  MarkerKind,
  PersonalitySpectrum,
  SliderValuesMap,
  SpectrumKey,
} from "../types/personality";
import { IdealThumbIcon } from "./PersonalityMarkers";
import { PersonalitySliderRow } from "./PersonalitySliderRow";

gsap.registerPlugin(ScrollTrigger);

interface BrandPersonalitySlidersProps {
  spectrums?: PersonalitySpectrum[];
  values: SliderValuesMap;
  onChange?: (id: SpectrumKey, marker: MarkerKind, nextValue: number) => void;
  heading?: string;
  headerLeftSlot?: React.ReactNode;
  headerRightSlot?: React.ReactNode;
  footerRightSlot?: React.ReactNode;
  idealEditable?: boolean;
  currentEditable?: boolean;
  showValues?: boolean;
  compareValues?: SliderValuesMap | null;
  compareLabel?: string | null;
  embedded?: boolean;
  animateOnMount?: boolean;
}

export function BrandPersonalitySliders({
  spectrums = PERSONALITY_SPECTRUMS,
  values,
  onChange,
  heading = "Personality Sliders",
  headerLeftSlot,
  headerRightSlot,
  footerRightSlot,
  idealEditable = true,
  currentEditable = false,
  showValues = false,
  compareValues = null,
  compareLabel = null,
  embedded = false,
  animateOnMount = true,
}: BrandPersonalitySlidersProps) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!animateOnMount) return;
    const section = sectionRef.current;
    if (!section) return;

    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (prefersReducedMotion) return;

    const ctx = gsap.context(() => {
      const headerEls = section.querySelectorAll('[data-anim="header"]');
      const rows = gsap.utils.toArray<HTMLElement>('[data-anim="row"]', section);

      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: section,
          start: "top 85%",
          once: true,
        },
      });

      tl.fromTo(
        headerEls,
        { opacity: 0, y: 8 },
        {
          opacity: 1,
          y: 0,
          duration: 0.5,
          stagger: 0.08,
          ease: "power2.out",
          clearProps: "transform",
        }
      );

      rows.forEach((row, index) => {
        const rowOffset = 0.14 + index * 0.042;
        const labels = row.querySelectorAll(".bps-attr-label");
        const trackLine = row.querySelector('[data-anim="track-line"]');
        const arrows = row.querySelectorAll('[data-anim="track-arrow"]');
        const markers = row.querySelectorAll('[data-anim="marker"]');

        tl.fromTo(
          labels,
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.38,
            ease: "power2.out",
          },
          rowOffset
        );

        if (trackLine) {
          tl.fromTo(
            trackLine,
            { scaleX: 0 },
            {
              scaleX: 1,
              duration: 0.5,
              ease: "power3.out",
              clearProps: "transform",
            },
            rowOffset + 0.04
          );
        }

        if (arrows.length > 0) {
          tl.fromTo(
            arrows,
            { opacity: 0 },
            {
              opacity: 1,
              duration: 0.28,
              ease: "power2.out",
            },
            rowOffset + 0.22
          );
        }

        if (markers.length > 0) {
          tl.fromTo(
            markers,
            { opacity: 0, scale: 0.6 },
            {
              opacity: 1,
              scale: 1,
              duration: 0.36,
              stagger: 0.05,
              ease: "back.out(1.4)",
              clearProps: "transform",
            },
            rowOffset + 0.28
          );
        }
      });
    }, section);

    return () => ctx.revert();
  }, [animateOnMount, spectrums.length]);

  return (
    <section
      ref={sectionRef}
      aria-label={heading}
      className={`bps-section ${
        embedded ? "bps-section--embedded py-2" : "px-5 pb-14 pt-6 sm:px-8 sm:pb-16 sm:pt-8 lg:px-12 lg:pb-20 lg:pt-8"
      } flex flex-col justify-between`}
    >
      {/* Top editorial bar: heading/controls left, compact legend right */}
      <header className="mx-auto flex w-full max-w-[1360px] flex-wrap items-center justify-between gap-4">
        <div data-anim="header" className="flex flex-wrap items-center gap-5">
          {headerLeftSlot ?? <h2 className="bps-heading m-0">{heading}</h2>}
        </div>

        <div
          data-anim="header"
          className="flex flex-wrap items-center gap-5 sm:gap-7"
          aria-label="Slider legend and controls"
        >
          {compareValues && (
            <div className="flex items-center gap-2">
              <IdealThumbIcon size={13} variant="ghost" />
              <span className="bps-legend-label text-white/60">
                {compareLabel ?? "Baseline Ideal"}
              </span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <IdealThumbIcon size={13} />
            <span className="bps-legend-label">Ideal</span>
          </div>

          {headerRightSlot}
        </div>
      </header>

      {/* Vertically stacked 12 personality slider spectrums */}
      <div
        className={`bps-list-wrap ${
          embedded ? "bps-list-wrap--embedded" : ""
        }`}
      >
        <div
          className={`bps-list-stack ${
            embedded ? "bps-list-stack--embedded" : ""
          }`}
        >
          {spectrums.map((spectrum) => (
            <PersonalitySliderRow
              key={spectrum.id}
              spectrum={spectrum}
              values={values[spectrum.id]}
              onChange={onChange}
              idealEditable={idealEditable}
              currentEditable={currentEditable}
              showValues={showValues}
              compareIdealValue={
                compareValues ? compareValues[spectrum.id]?.ideal ?? null : null
              }
            />
          ))}
        </div>
      </div>

      {footerRightSlot ? (
        <footer className="mx-auto flex w-full max-w-[1360px] justify-end pt-6">
          {footerRightSlot}
        </footer>
      ) : (
        !embedded && <div className="hidden sm:block sm:h-4" aria-hidden="true" />
      )}
    </section>
  );
}
