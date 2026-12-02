"use client";

import React, { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import {
  BrandPersonalitySliders,
  type MarkerKind,
  type SliderValuesMap,
  type SpectrumKey,
} from "@studio-haveli/shared";
import type { ClientAssessmentSnapshot } from "@/lib/assessmentData";

interface ClientAssessmentClientProps {
  initialSnapshot: ClientAssessmentSnapshot;
}

export function ClientAssessmentClient({
  initialSnapshot,
}: ClientAssessmentClientProps) {
  const router = useRouter();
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
        router.refresh();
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
    } catch {
      setErrorMessage("Network error while saving. Please try again.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.refresh();
  };

  const headerControls = (
    <div className="flex flex-wrap items-center gap-4 sm:gap-5">
      <h1 className="bps-heading m-0">Personality Sliders</h1>

      <span className="text-[11px] text-white/35" aria-hidden="true">
        /
      </span>

      <span className="text-[11px] text-[#ececec]/80">
        {initialSnapshot.businessName}
      </span>

      <div className="flex items-center gap-2.5 pl-1">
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

  return (
    <main className="min-h-dvh w-full bg-black">
      <BrandPersonalitySliders
        values={sliderValues}
        onChange={handleSliderChange}
        idealEditable={isEditing}
        currentEditable={false}
        showValues={false}
        headerLeftSlot={headerControls}
      />
    </main>
  );
}
