"use client";

import React, { useCallback, useState } from "react";
import {
  BrandPersonalitySliders,
  PERSONALITY_SPECTRUMS,
  type MarkerKind,
  type SliderValuesMap,
  type SpectrumKey,
} from "@studio-haveli/shared";
import type { ClientAssessmentSnapshot } from "@/lib/assessmentData";
import { SaveConfirmationOverlay } from "./SaveConfirmationOverlay";

interface ClientAssessmentClientProps {
  initialSnapshot: ClientAssessmentSnapshot;
  onExit: () => void;
}

export function ClientAssessmentClient({
  initialSnapshot,
  onExit,
}: ClientAssessmentClientProps) {
  const [sliderValues, setSliderValues] = useState<SliderValuesMap>(
    initialSnapshot.sliderValues
  );
  const [hasSaved, setHasSaved] = useState<boolean>(
    initialSnapshot.hasSavedAssessment
  );
  // First-time clients start ready to edit; returning clients start locked until they click Change.
  const [isEditing, setIsEditing] = useState<boolean>(
    !initialSnapshot.hasSavedAssessment
  );
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showSaveAnimation, setShowSaveAnimation] = useState<boolean>(false);

  const handleSliderChange = useCallback(
    (id: SpectrumKey, marker: MarkerKind, nextValue: number) => {
      if (!isEditing || marker !== "ideal") return;

      setStatusMessage(null);
      setErrorMessage(null);
      setSliderValues((prev) => ({
        ...prev,
        [id]: {
          ...prev[id],
          ideal: nextValue,
        },
      }));
    },
    [isEditing]
  );

  const handleEnableChange = () => {
    if (isSaving || isEditing) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setIsEditing(true);
  };

  const handleSave = async () => {
    if (isSaving || !isEditing) return;
    setIsSaving(true);
    setStatusMessage(null);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/assessment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sliderValues }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        sliderValues?: SliderValuesMap;
      } | null;

      if (response.status === 401) {
        onExit();
        return;
      }

      if (!response.ok || !data?.ok || !data.sliderValues) {
        setErrorMessage(
          data?.error ?? "Could not save your responses. Please try again."
        );
        setIsSaving(false);
        return;
      }

      // Only update active saved state and lock sliders after database confirmation
      setSliderValues(data.sliderValues);
      setHasSaved(true);
      setIsEditing(false);
      setStatusMessage("Your responses have been saved.");
      setShowSaveAnimation(true);
    } catch {
      setErrorMessage("Network error while saving. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    onExit();
  };

  const isAllCentered = PERSONALITY_SPECTRUMS.every(
    (s) => sliderValues[s.id]?.ideal === 50
  );

  const handleResetToCenter = () => {
    if (!isEditing || isSaving || isAllCentered) return;
    setStatusMessage(null);
    setErrorMessage(null);
    setSliderValues((prev) => {
      const next = { ...prev };
      for (const spectrum of PERSONALITY_SPECTRUMS) {
        next[spectrum.id] = {
          ...prev[spectrum.id],
          ideal: 50,
        };
      }
      return next;
    });
  };

  const headerLeft = (
    <div className="flex flex-wrap items-center gap-4 sm:gap-5">
      <h1 className="bps-heading m-0">Personality Sliders</h1>

      <span className="text-[11px] text-white/35" aria-hidden="true">
        /
      </span>

      <span className="text-[11px] text-[#ececec]/80">
        {initialSnapshot.businessName}
      </span>

      {statusMessage && (
        <span
          role="status"
          className="text-[11px] tracking-[0.01em] text-[#4ade80]"
        >
          {statusMessage}
        </span>
      )}

      {!statusMessage && hasSaved && !isEditing && (
        <span className="text-[11px] text-white/40">Locked</span>
      )}

      {errorMessage && (
        <span role="alert" className="text-[11px] text-[#ef4444]">
          {errorMessage}
        </span>
      )}
    </div>
  );

  const headerRight = (
    <div className="flex items-center gap-2.5">
      <button
        type="button"
        onClick={handleEnableChange}
        disabled={isEditing || isSaving}
        className="border border-white/25 px-2.5 py-1 text-[11px] tracking-[0.02em] text-[#ececec] transition-colors hover:border-white/75 disabled:cursor-default disabled:border-white/10 disabled:text-white/30"
      >
        Change
      </button>

      <button
        type="button"
        onClick={handleSave}
        disabled={!isEditing || isSaving}
        className="border border-white/40 bg-white/10 px-2.5 py-1 text-[11px] tracking-[0.02em] text-white transition-colors hover:border-white hover:bg-white hover:text-black disabled:cursor-default disabled:border-white/10 disabled:bg-transparent disabled:text-white/30"
      >
        {isSaving ? "Saving..." : "Save"}
      </button>

      <button
        type="button"
        onClick={handleSignOut}
        className="ml-1 text-[11px] text-white/40 transition-colors hover:text-white/80"
      >
        Exit
      </button>
    </div>
  );

  const handleOverlayComplete = useCallback(async () => {
    setShowSaveAnimation(false);
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    onExit();
  }, [onExit]);

  const footerRight = (
    <button
      type="button"
      onClick={handleResetToCenter}
      disabled={!isEditing || isSaving || isAllCentered}
      className="border border-white/25 px-3 py-1 text-[11px] tracking-[0.02em] text-[#ececec]/80 transition-colors hover:border-white/75 hover:text-white disabled:cursor-default disabled:border-white/10 disabled:text-white/25"
    >
      Reset to center
    </button>
  );

  return (
    <main className="min-h-dvh w-full bg-black">
      <BrandPersonalitySliders
        values={sliderValues}
        onChange={handleSliderChange}
        idealEditable={isEditing}
        currentEditable={false}
        showValues={false}
        headerLeftSlot={headerLeft}
        headerRightSlot={headerRight}
        footerRightSlot={footerRight}
      />

      <SaveConfirmationOverlay
        visible={showSaveAnimation}
        onComplete={handleOverlayComplete}
      />
    </main>
  );
}
