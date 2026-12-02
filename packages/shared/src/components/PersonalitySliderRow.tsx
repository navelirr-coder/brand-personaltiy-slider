"use client";

import React, { useCallback, useRef, useState } from "react";
import type {
  MarkerKind,
  PersonalitySpectrum,
  SliderPair,
  SpectrumKey,
} from "../types/personality";
import { IdealThumbIcon } from "./PersonalityMarkers";

interface PersonalitySliderRowProps {
  spectrum: PersonalitySpectrum;
  values: SliderPair;
  onChange?: (id: SpectrumKey, marker: MarkerKind, nextValue: number) => void;
  idealEditable?: boolean;
  currentEditable?: boolean;
  showValues?: boolean;
  compareIdealValue?: number | null;
}

function clampValue(value: number): number {
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10));
}

export function PersonalitySliderRow({
  spectrum,
  values,
  onChange,
  idealEditable = true,
  currentEditable = false,
  showValues = false,
  compareIdealValue = null,
}: PersonalitySliderRowProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [draggingMarker, setDraggingMarker] = useState<MarkerKind | null>(null);
  const [activeMarker, setActiveMarker] = useState<MarkerKind>("ideal");
  const trackDragMarkerRef = useRef<MarkerKind | null>(null);

  const anyEditable = idealEditable || currentEditable;

  const isMarkerEditable = (marker: MarkerKind): boolean =>
    marker === "ideal" ? idealEditable : currentEditable;

  const clientXToValue = useCallback((clientX: number): number => {
    const track = trackRef.current;
    if (!track) return 50;
    const rect = track.getBoundingClientRect();
    if (rect.width <= 0) return 50;
    const ratio = (clientX - rect.left) / rect.width;
    return clampValue(ratio * 100);
  }, []);

  const handleMarkerPointerDown = (
    marker: MarkerKind,
    event: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (!isMarkerEditable(marker) || !onChange) return;
    event.stopPropagation();
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    setDraggingMarker(marker);
    setActiveMarker(marker);
  };

  const handleMarkerPointerMove = (
    marker: MarkerKind,
    event: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (draggingMarker !== marker || !isMarkerEditable(marker) || !onChange) {
      return;
    }
    const next = clientXToValue(event.clientX);
    onChange(spectrum.id, marker, next);
  };

  const handleMarkerPointerUp = (
    event: React.PointerEvent<HTMLButtonElement>
  ) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    setDraggingMarker(null);
  };

  const handleTrackPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!anyEditable || !onChange) return;
    if (event.button !== 0 && event.pointerType === "mouse") return;

    const clickedValue = clientXToValue(event.clientX);
    let chosen: MarkerKind;

    if (idealEditable && currentEditable) {
      const distIdeal = Math.abs(clickedValue - values.ideal);
      const distCurrent = Math.abs(clickedValue - values.current);
      if (Math.abs(distIdeal - distCurrent) < 0.5) {
        chosen = activeMarker;
      } else {
        chosen = distIdeal < distCurrent ? "ideal" : "current";
      }
    } else if (idealEditable) {
      chosen = "ideal";
    } else {
      chosen = "current";
    }

    trackDragMarkerRef.current = chosen;
    setDraggingMarker(chosen);
    setActiveMarker(chosen);
    event.currentTarget.setPointerCapture(event.pointerId);
    onChange(spectrum.id, chosen, clickedValue);
  };

  const handleTrackPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const chosen = trackDragMarkerRef.current;
    if (!chosen || !onChange) return;
    const next = clientXToValue(event.clientX);
    onChange(spectrum.id, chosen, next);
  };

  const handleTrackPointerUp = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!trackDragMarkerRef.current) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    trackDragMarkerRef.current = null;
    setDraggingMarker(null);
  };

  const handleKeyDown = (
    marker: MarkerKind,
    currentValue: number,
    event: React.KeyboardEvent<HTMLButtonElement>
  ) => {
    if (!isMarkerEditable(marker) || !onChange) return;
    const step = event.shiftKey ? 5 : 1;
    let next: number | null = null;

    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = currentValue + step;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = currentValue - step;
        break;
      case "PageUp":
        next = currentValue + 10;
        break;
      case "PageDown":
        next = currentValue - 10;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = 100;
        break;
      default:
        return;
    }

    event.preventDefault();
    setActiveMarker(marker);
    onChange(spectrum.id, marker, clampValue(next));
  };

  const isOverlapping = Math.abs(values.ideal - values.current) < 4;

  // Keep the smaller red dot visible and centered on top when overlapping,
  // while shrinking its hit box slightly so the surrounding green thumb remains clickable.
  const idealZIndex =
    draggingMarker === "ideal"
      ? 40
      : activeMarker === "ideal" && !isOverlapping
        ? 30
        : 20;

  const currentZIndex =
    draggingMarker === "current"
      ? 40
      : isOverlapping
        ? 30
        : activeMarker === "current"
          ? 30
          : 25;

  const idealRounded = Math.round(values.ideal);
  const currentRounded = Math.round(values.current);
  const hasComparison =
    typeof compareIdealValue === "number" && Number.isFinite(compareIdealValue);
  const compareRounded = hasComparison ? Math.round(compareIdealValue) : null;
  const delta = compareRounded !== null ? idealRounded - compareRounded : null;

  const bridgeLeft =
    hasComparison && compareIdealValue !== null
      ? Math.min(compareIdealValue, values.ideal)
      : 0;
  const bridgeWidth =
    hasComparison && compareIdealValue !== null
      ? Math.abs(values.ideal - compareIdealValue)
      : 0;

  return (
    <div data-anim="row" className="flex flex-col gap-0.5">
      <div
        className={`bps-row-grid ${
          showValues ? "bps-row-grid--with-values" : ""
        }`}
      >
        {/* Left attribute: left-aligned on mobile, right-aligned on tablet/desktop */}
        <span className="bps-attr-label bps-row-left">
          {spectrum.leftLabel}
        </span>

        {/* Central interactive slider track */}
        <div
          ref={trackRef}
          onPointerDown={handleTrackPointerDown}
          onPointerMove={handleTrackPointerMove}
          onPointerUp={handleTrackPointerUp}
          onPointerCancel={handleTrackPointerUp}
          className={`bps-track-surface bps-row-track ${
            anyEditable
              ? "bps-track-surface--interactive"
              : "bps-track-surface--locked"
          }`}
        >
          {/* Left arrowhead */}
          <span
            data-anim="track-arrow"
            className="bps-track-arrow bps-track-arrow--left"
            aria-hidden="true"
          >
            <svg width="7" height="9" viewBox="0 0 7 9" fill="none">
              <path
                d="M5.5 1L1.25 4.5L5.5 8"
                stroke="currentColor"
                strokeWidth="1.15"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>

          {/* 1px horizontal line */}
          <div data-anim="track-line" className="bps-track-line" />

          {/* Optional version-comparison bridge segment */}
          {hasComparison && bridgeWidth > 0 && (
            <div
              className="bps-compare-bridge"
              style={{
                left: `${bridgeLeft}%`,
                width: `${bridgeWidth}%`,
              }}
              aria-hidden="true"
            />
          )}

          {/* Right arrowhead */}
          <span
            data-anim="track-arrow"
            className="bps-track-arrow bps-track-arrow--right"
            aria-hidden="true"
          >
            <svg width="7" height="9" viewBox="0 0 7 9" fill="none">
              <path
                d="M1.5 1L5.75 4.5L1.5 8"
                stroke="currentColor"
                strokeWidth="1.15"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>

          {/* Optional comparison baseline Ideal marker */}
          {hasComparison && compareIdealValue !== null && (
            <div
              className="bps-marker-hit bps-marker-hit--readonly pointer-events-none"
              style={{
                left: `${compareIdealValue}%`,
                zIndex: 15,
              }}
              aria-hidden="true"
            >
              <span className="bps-marker-visual">
                <IdealThumbIcon size={13} variant="ghost" />
              </span>
            </div>
          )}

          {/* Ideal (green thumbs-up) marker */}
          <button
            type="button"
            role="slider"
            aria-label={`${spectrum.leftLabel} to ${spectrum.rightLabel} — Ideal`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={idealRounded}
            aria-readonly={!idealEditable}
            aria-valuetext={`${idealRounded} out of 100 (${spectrum.leftLabel} to ${spectrum.rightLabel})`}
            data-dragging={draggingMarker === "ideal"}
            style={{
              left: `${values.ideal}%`,
              zIndex: idealZIndex,
            }}
            onPointerDown={(e) => handleMarkerPointerDown("ideal", e)}
            onPointerMove={(e) => handleMarkerPointerMove("ideal", e)}
            onPointerUp={handleMarkerPointerUp}
            onPointerCancel={handleMarkerPointerUp}
            onKeyDown={(e) => handleKeyDown("ideal", values.ideal, e)}
            onFocus={() => setActiveMarker("ideal")}
            className={`bps-marker-hit ${
              idealEditable
                ? "bps-marker-hit--editable"
                : "bps-marker-hit--readonly"
            }`}
          >
            <span className="bps-marker-value">{idealRounded}</span>
            <span data-anim="marker" className="bps-marker-visual">
              <IdealThumbIcon size={13} />
            </span>
          </button>
        </div>

        {/* Right attribute: right-aligned on mobile, left-aligned on tablet/desktop */}
        <span className="bps-attr-label bps-row-right">
          {spectrum.rightLabel}
        </span>

        {/* Exact saved numerical values placed inline on desktop so all 12 rows fit without scrolling */}
        {showValues && (
          <div className="bps-numeric-readout order-4 col-span-2 text-right sm:col-span-3 sm:text-right lg:col-span-1">
            {hasComparison && compareRounded !== null && delta !== null ? (
              <span>
                {compareRounded} → {idealRounded} (
                {delta > 0 ? `+${delta}` : delta})
              </span>
            ) : (
              <span>Ideal {idealRounded}</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
