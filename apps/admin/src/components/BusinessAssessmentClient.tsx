"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BrandPersonalitySliders,
  PERSONALITY_SPECTRUMS,
  createDefaultSliderValues,
  type AssessmentRecord,
  type BusinessSummary,
  type MarkerKind,
  type ReferenceValuesMap,
  type SliderValuesMap,
  type SpectrumKey,
} from "@studio-haveli/shared";
import { createSupabaseBrowserClient } from "@/lib/supabaseBrowser";
import { formatDateTime } from "@/lib/dateFormat";
import type { BusinessDetailPayload } from "@/lib/adminData";

interface BusinessAssessmentClientProps {
  initialDetail: BusinessDetailPayload;
}

function generateRandomFourDigitPin(): string {
  return String(Math.floor(1000 + Math.random() * 9000));
}

function applyReferenceToSliderValues(
  base: SliderValuesMap,
  refValues: ReferenceValuesMap
): SliderValuesMap {
  return PERSONALITY_SPECTRUMS.reduce<SliderValuesMap>((acc, item) => {
    acc[item.id] = {
      ideal: base[item.id].ideal,
      current: refValues[item.id],
    };
    return acc;
  }, {} as SliderValuesMap);
}

export function BusinessAssessmentClient({
  initialDetail,
}: BusinessAssessmentClientProps) {
  const router = useRouter();
  const [business, setBusiness] = useState<BusinessSummary>(
    initialDetail.business
  );
  const [assessments, setAssessments] = useState<AssessmentRecord[]>(
    initialDetail.assessments
  );

  // Latest version is selected by default
  const [selectedVersionId, setSelectedVersionId] = useState<string | null>(
    initialDetail.assessments[0]?.id ?? null
  );

  // Version comparison state
  const [compareEnabled, setCompareEnabled] = useState(false);
  const [baselineVersionId, setBaselineVersionId] = useState<string | null>(
    initialDetail.assessments[1]?.id ?? null
  );

  // Reference position editing state (Current/Competitor red dots)
  const [isEditingReference, setIsEditingReference] = useState(false);
  const [draftReference, setDraftReference] = useState<ReferenceValuesMap>(
    initialDetail.business.reference_values
  );
  const [isSavingReference, setIsSavingReference] = useState(false);

  // Business management controls (Active toggle + Reset PIN)
  const [isTogglingActive, setIsTogglingActive] = useState(false);
  const [showResetPin, setShowResetPin] = useState(false);
  const [resetPinInput, setResetPinInput] = useState(() =>
    generateRandomFourDigitPin()
  );
  const [isResettingPin, setIsResettingPin] = useState(false);
  const [revealedNewPin, setRevealedNewPin] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const refreshDetail = useCallback(async () => {
    const response = await fetch(`/api/businesses/${business.id}`, {
      cache: "no-store",
    });
    if (response.status === 401) {
      router.refresh();
      return;
    }
    if (!response.ok) return;
    const data = (await response.json()) as BusinessDetailPayload;
    setBusiness(data.business);
    setAssessments(data.assessments);

    if (data.assessments.length > 0) {
      setSelectedVersionId((prev) => {
        // Auto-advance to latest if nothing was selected or latest changed
        if (!prev) return data.assessments[0].id;
        return data.assessments[0].id;
      });
      setBaselineVersionId((prev) => prev ?? data.assessments[1]?.id ?? null);
    }
  }, [business.id, router]);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    const channel = supabase
      .channel(`studio-haveli-business-${business.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "assessments",
          filter: `business_id=eq.${business.id}`,
        },
        () => {
          void refreshDetail();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "businesses",
          filter: `id=eq.${business.id}`,
        },
        () => {
          void refreshDetail();
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [business.id, refreshDetail]);

  const selectedAssessment = useMemo(() => {
    if (assessments.length === 0) return null;
    return (
      assessments.find((a) => a.id === selectedVersionId) ?? assessments[0]
    );
  }, [assessments, selectedVersionId]);

  const baselineAssessment = useMemo(() => {
    if (!compareEnabled || assessments.length < 2) return null;
    return (
      assessments.find((a) => a.id === baselineVersionId) ?? assessments[1]
    );
  }, [assessments, baselineVersionId, compareEnabled]);

  const displayedValues: SliderValuesMap = useMemo(() => {
    const base = selectedAssessment
      ? selectedAssessment.slider_values
      : createDefaultSliderValues(business.reference_values);

    if (isEditingReference) {
      return applyReferenceToSliderValues(base, draftReference);
    }

    return base;
  }, [
    business.reference_values,
    draftReference,
    isEditingReference,
    selectedAssessment,
  ]);

  const handleReferenceSliderChange = useCallback(
    (id: SpectrumKey, marker: MarkerKind, nextValue: number) => {
      if (!isEditingReference || marker !== "current") return;
      setDraftReference((prev) => ({
        ...prev,
        [id]: nextValue,
      }));
    },
    [isEditingReference]
  );

  const handleSaveReference = async () => {
    if (isSavingReference) return;
    setIsSavingReference(true);
    setActionError(null);
    setActionMessage(null);

    try {
      const response = await fetch(`/api/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_reference",
          referenceValues: draftReference,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        referenceValues?: ReferenceValuesMap;
        error?: string;
      } | null;

      if (!response.ok || !data?.ok || !data.referenceValues) {
        setActionError(
          data?.error ?? "Unable to update reference positions."
        );
        return;
      }

      setBusiness((prev) => ({
        ...prev,
        reference_values: data.referenceValues!,
      }));
      setIsEditingReference(false);
      setActionMessage(
        "Current/Competitor reference positions updated for upcoming client saves."
      );
    } catch {
      setActionError("Network error while updating reference positions.");
    } finally {
      setIsSavingReference(false);
    }
  };

  const handleToggleActive = async () => {
    if (isTogglingActive) return;
    setIsTogglingActive(true);
    setActionError(null);
    setActionMessage(null);

    const nextActive = !business.is_active;

    try {
      const response = await fetch(`/api/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "toggle_active",
          isActive: nextActive,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        isActive?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !data?.ok) {
        setActionError(data?.error ?? "Unable to update client access.");
        return;
      }

      setBusiness((prev) => ({
        ...prev,
        is_active: Boolean(data.isActive),
      }));
      setActionMessage(
        data.isActive
          ? "Client access reactivated."
          : "Client access deactivated. Assessment history preserved."
      );
    } catch {
      setActionError("Network error while updating client access.");
    } finally {
      setIsTogglingActive(false);
    }
  };

  const handleResetPin = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isResettingPin) return;

    if (!/^\d{4}$/.test(resetPinInput)) {
      setActionError("PIN must be exactly 4 numeric digits.");
      return;
    }

    setIsResettingPin(true);
    setActionError(null);
    setActionMessage(null);
    setRevealedNewPin(null);

    try {
      const response = await fetch(`/api/businesses/${business.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reset_pin",
          pin: resetPinInput,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        newPin?: string;
        error?: string;
      } | null;

      if (!response.ok || !data?.ok || !data.newPin) {
        setActionError(data?.error ?? "Unable to reset PIN.");
        return;
      }

      setRevealedNewPin(data.newPin);
      setShowResetPin(false);
      setResetPinInput(generateRandomFourDigitPin());
    } catch {
      setActionError("Network error while resetting PIN.");
    } finally {
      setIsResettingPin(false);
    }
  };

  return (
    <main className="min-h-dvh w-full bg-black px-8 py-8 text-[#ececec] lg:px-14">
      <div className="mx-auto w-full max-w-[1160px]">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <Link
            href="/"
            className="text-[11.5px] text-[#9e9e9e] transition-colors hover:text-white"
          >
            ← Brand Assessments
          </Link>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void refreshDetail()}
              className="border border-white/20 px-3 py-1 text-[11px] text-white/75 transition-colors hover:border-white/60 hover:text-white"
            >
              Refresh
            </button>

            <button
              type="button"
              onClick={() => {
                setShowResetPin((prev) => !prev);
                setActionError(null);
              }}
              className="border border-white/20 px-3 py-1 text-[11px] text-white/75 transition-colors hover:border-white/60 hover:text-white"
            >
              Reset PIN
            </button>

            <button
              type="button"
              onClick={handleToggleActive}
              disabled={isTogglingActive}
              className={`border px-3 py-1 text-[11px] transition-colors ${
                business.is_active
                  ? "border-white/20 text-white/75 hover:border-[#ef4444]/70 hover:text-[#ef4444]"
                  : "border-[#16a34a]/60 text-[#4ade80] hover:border-[#4ade80]"
              }`}
            >
              {isTogglingActive
                ? "Updating..."
                : business.is_active
                  ? "Deactivate Access"
                  : "Reactivate Access"}
            </button>
          </div>
        </header>

        {/* Business Metadata */}
        <section className="mt-8 border-b border-white/10 pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <h1 className="text-[22px] font-normal tracking-[-0.01em] text-[#ececec]">
                {business.business_name}
              </h1>
              <span
                className={`border px-2 py-0.5 text-[10.5px] ${
                  business.is_active
                    ? "border-[#16a34a]/40 text-[#4ade80]"
                    : "border-white/15 text-white/40"
                }`}
              >
                {business.is_active ? "Active" : "Inactive"}
              </span>
            </div>
          </div>

          <dl className="mt-5 grid grid-cols-2 gap-4 text-[11.5px] sm:grid-cols-4">
            <div>
              <dt className="text-[#9e9e9e]">Registered</dt>
              <dd className="mt-1 text-[#ececec]">
                {formatDateTime(business.created_at)}
              </dd>
            </div>

            <div>
              <dt className="text-[#9e9e9e]">First Submission</dt>
              <dd className="mt-1 text-[#ececec]">
                {formatDateTime(business.first_submitted_at)}
              </dd>
            </div>

            <div>
              <dt className="text-[#9e9e9e]">Last Updated</dt>
              <dd className="mt-1 text-[#ececec]">
                {formatDateTime(business.last_updated)}
              </dd>
            </div>

            <div>
              <dt className="text-[#9e9e9e]">Saved Versions</dt>
              <dd className="mt-1 font-mono text-[#ececec]">
                {assessments.length}
              </dd>
            </div>
          </dl>

          {/* Reset PIN inline form */}
          {showResetPin && (
            <form
              onSubmit={handleResetPin}
              className="mt-5 flex flex-wrap items-end gap-4 border border-white/15 bg-white/[0.02] p-4"
            >
              <div className="space-y-1">
                <label
                  htmlFor="reset-pin-input"
                  className="block text-[11px] text-[#9e9e9e]"
                >
                  New 4-digit PIN
                </label>
                <div className="flex items-center gap-2 border-b border-white/25">
                  <input
                    id="reset-pin-input"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    value={resetPinInput}
                    onChange={(e) =>
                      setResetPinInput(
                        e.target.value.replace(/\D/g, "").slice(0, 4)
                      )
                    }
                    className="w-28 bg-transparent py-1.5 font-mono text-[13px] tracking-[0.25em] text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setResetPinInput(generateRandomFourDigitPin())
                    }
                    className="text-[10.5px] text-white/60 hover:text-white"
                  >
                    Generate
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isResettingPin}
                className="border border-white/35 px-4 py-1.5 text-[11px] text-white hover:border-white hover:bg-white hover:text-black disabled:opacity-40"
              >
                {isResettingPin ? "Saving..." : "Confirm PIN Reset"}
              </button>

              <button
                type="button"
                onClick={() => setShowResetPin(false)}
                className="py-1.5 text-[11px] text-white/50 hover:text-white"
              >
                Cancel
              </button>
            </form>
          )}

          {revealedNewPin && (
            <div
              role="status"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 border border-[#16a34a]/50 bg-[#16a34a]/10 px-4 py-2.5 text-[12px]"
            >
              <span>
                PIN updated — New one-time PIN:{" "}
                <code className="border border-white/20 bg-black px-2 py-0.5 font-mono text-[13px] tracking-[0.2em] text-white">
                  {revealedNewPin}
                </code>
              </span>
              <button
                type="button"
                onClick={() => setRevealedNewPin(null)}
                className="text-[11px] text-white/60 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          )}

          {actionMessage && (
            <p role="status" className="mt-4 text-[11.5px] text-[#4ade80]">
              {actionMessage}
            </p>
          )}

          {actionError && (
            <p role="alert" className="mt-4 text-[11.5px] text-[#ef4444]">
              {actionError}
            </p>
          )}
        </section>

        {/* Assessment Toolbar: Selected Version, Comparison & Reference Position Config */}
        <section className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-4 text-[11.5px]">
            {selectedAssessment ? (
              <span className="text-[#ececec]">
                Viewing{" "}
                <span className="font-mono">
                  Version {selectedAssessment.version_number}
                </span>{" "}
                <span className="text-[#9e9e9e]">
                  ({formatDateTime(selectedAssessment.created_at)}) — Read-only
                </span>
              </span>
            ) : (
              <span className="text-[#9e9e9e]">
                No client submissions yet — previewing initial defaults and
                configured reference positions.
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {assessments.length >= 2 && (
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setCompareEnabled((prev) => !prev);
                    setIsEditingReference(false);
                  }}
                  className={`border px-3 py-1 text-[11px] transition-colors ${
                    compareEnabled
                      ? "border-[#16a34a]/70 bg-[#16a34a]/15 text-[#4ade80]"
                      : "border-white/20 text-white/75 hover:border-white/60 hover:text-white"
                  }`}
                >
                  {compareEnabled ? "Exit Comparison" : "Compare Versions"}
                </button>

                {compareEnabled && (
                  <label className="flex items-center gap-2 text-[11px] text-[#9e9e9e]">
                    <span>Baseline:</span>
                    <select
                      value={baselineAssessment?.id ?? ""}
                      onChange={(e) => setBaselineVersionId(e.target.value)}
                      className="border border-white/25 bg-black px-2 py-1 text-[11px] text-white focus:border-white focus:outline-none"
                    >
                      {assessments.map((item) => (
                        <option key={item.id} value={item.id}>
                          Version {item.version_number} (
                          {formatDateTime(item.created_at)})
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>
            )}

            {!compareEnabled && (
              <>
                {!isEditingReference ? (
                  <button
                    type="button"
                    onClick={() => {
                      setDraftReference(business.reference_values);
                      setIsEditingReference(true);
                      setActionMessage(null);
                      setActionError(null);
                    }}
                    className="border border-white/20 px-3 py-1 text-[11px] text-white/75 transition-colors hover:border-white/60 hover:text-white"
                  >
                    Configure Reference Positions
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSaveReference}
                      disabled={isSavingReference}
                      className="border border-[#ef3b3b]/70 bg-[#ef3b3b]/15 px-3 py-1 text-[11px] text-white hover:bg-[#ef3b3b]/30 disabled:opacity-40"
                    >
                      {isSavingReference
                        ? "Saving Reference..."
                        : "Save Reference Positions"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftReference(business.reference_values);
                        setIsEditingReference(false);
                      }}
                      className="px-2 py-1 text-[11px] text-white/55 hover:text-white"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </section>

        {/* Exact Brand Personality Slider Visualization (Read-only by default) */}
        <div className="mt-4 border-b border-white/10 pb-8">
          <BrandPersonalitySliders
            values={displayedValues}
            onChange={handleReferenceSliderChange}
            idealEditable={false}
            currentEditable={isEditingReference}
            showValues={true}
            compareValues={
              baselineAssessment ? baselineAssessment.slider_values : null
            }
            compareLabel={
              baselineAssessment
                ? `Baseline (v${baselineAssessment.version_number})`
                : null
            }
            embedded={true}
          />
        </div>

        {/* Assessment History */}
        <section className="mt-8 pb-12">
          <h2 className="text-[14px] font-normal text-[#ececec]">
            Assessment History
          </h2>
          <p className="mt-1 text-[11px] text-[#9e9e9e]">
            Select any version to inspect its exact saved positions. Historical
            records are immutable.
          </p>

          {assessments.length === 0 ? (
            <p className="mt-6 text-[12px] text-[#9e9e9e]">
              No saved versions recorded yet.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-white/8 border-t border-white/10">
              {assessments.map((version, idx) => {
                const isSelected = selectedAssessment?.id === version.id;
                const isBaseline =
                  compareEnabled && baselineAssessment?.id === version.id;
                const label =
                  version.version_number === 1
                    ? "Initial submission"
                    : "Updated assessment";

                return (
                  <li key={version.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedVersionId(version.id)}
                      className={`flex w-full flex-wrap items-center justify-between gap-4 px-3 py-3 text-left text-[12px] transition-colors ${
                        isSelected
                          ? "bg-white/[0.06] text-white"
                          : "text-[#ececec]/75 hover:bg-white/[0.03] hover:text-white"
                      }`}
                    >
                      <div className="flex items-center gap-3">
                        <span className="font-mono text-[11.5px]">
                          Version {version.version_number}
                        </span>
                        <span className="text-white/30">—</span>
                        <span>{label}</span>
                        {idx === 0 && (
                          <span className="border border-white/20 px-1.5 py-0.5 text-[10px] text-white/70">
                            Latest
                          </span>
                        )}
                        {isSelected && (
                          <span className="text-[10.5px] text-[#4ade80]">
                            Viewing
                          </span>
                        )}
                        {isBaseline && (
                          <span className="text-[10.5px] text-[#4ade80]/70">
                            Baseline
                          </span>
                        )}
                      </div>

                      <span className="text-[11.5px] text-[#9e9e9e]">
                        {formatDateTime(version.created_at)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
