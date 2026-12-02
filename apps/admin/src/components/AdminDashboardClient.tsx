"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { BusinessSummary } from "@studio-haveli/shared";
import { createSupabaseBrowserClient } from "@/lib/supabaseBrowser";
import { formatDateTime, formatRelativeUpdated } from "@/lib/dateFormat";
import { downloadBusinessSliderSnapshot } from "@/lib/exportSliderSnapshot";
import type { BusinessDetailPayload } from "@/lib/adminData";

interface AdminDashboardClientProps {
  initialBusinesses: BusinessSummary[];
  adminEmail: string;
}

function generateRandomFourDigitPin(): string {
  const num = Math.floor(1000 + Math.random() * 9000);
  return String(num);
}

export function AdminDashboardClient({
  initialBusinesses,
  adminEmail,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [businesses, setBusinesses] =
    useState<BusinessSummary[]>(initialBusinesses);
  const [searchQuery, setSearchQuery] = useState("");
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Add Business panel state
  const [showAddForm, setShowAddForm] = useState(false);
  const [newBusinessName, setNewBusinessName] = useState("");
  const [newPin, setNewPin] = useState(() => generateRandomFourDigitPin());
  const [isCreating, setIsCreating] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [createdBanner, setCreatedBanner] = useState<{
    businessName: string;
    pin: string;
  } | null>(null);
  const [copiedPin, setCopiedPin] = useState(false);

  // Delete & Save Snapshot state
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [savingSnapshotId, setSavingSnapshotId] = useState<string | null>(null);
  const [listError, setListError] = useState<string | null>(null);

  const fetchBusinesses = useCallback(async () => {
    setIsRefreshing(true);
    try {
      const response = await fetch("/api/businesses", { cache: "no-store" });
      if (response.status === 401) {
        router.refresh();
        return;
      }
      if (!response.ok) return;
      const data = (await response.json()) as {
        businesses?: BusinessSummary[];
      };
      if (Array.isArray(data.businesses)) {
        setBusinesses(data.businesses);
      }
    } finally {
      setIsRefreshing(false);
    }
  }, [router]);

  // Automatic sync via Supabase Realtime + window focus fallback
  useEffect(() => {
    const supabase = createSupabaseBrowserClient();

    const channel = supabase
      .channel("studio-haveli-admin-sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "businesses" },
        () => {
          void fetchBusinesses();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "assessments" },
        () => {
          void fetchBusinesses();
        }
      )
      .subscribe();

    const handleFocus = () => {
      void fetchBusinesses();
    };
    window.addEventListener("focus", handleFocus);

    return () => {
      window.removeEventListener("focus", handleFocus);
      void supabase.removeChannel(channel);
    };
  }, [fetchBusinesses]);

  const filteredBusinesses = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...businesses].sort(
      (a, b) =>
        new Date(b.last_updated).getTime() - new Date(a.last_updated).getTime()
    );
    if (!q) return sorted;
    return sorted.filter((b) => b.business_name.toLowerCase().includes(q));
  }, [businesses, searchQuery]);

  const handleCreateBusiness = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    if (isCreating) return;

    const trimmed = newBusinessName.trim();
    if (trimmed.length < 2) {
      setFormError("Business name must be at least 2 characters.");
      return;
    }

    if (!/^\d{4}$/.test(newPin)) {
      setFormError("PIN must be exactly 4 numeric digits.");
      return;
    }

    setIsCreating(true);
    setFormError(null);
    setCreatedBanner(null);

    try {
      const response = await fetch("/api/businesses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: trimmed,
          pin: newPin,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        business?: BusinessSummary;
        createdPin?: string;
        error?: string;
      } | null;

      if (!response.ok || !data?.business || !data.createdPin) {
        setFormError(data?.error ?? "Unable to create business.");
        setIsCreating(false);
        return;
      }

      setCreatedBanner({
        businessName: data.business.business_name,
        pin: data.createdPin,
      });
      setCopiedPin(false);
      setNewBusinessName("");
      setNewPin(generateRandomFourDigitPin());
      setShowAddForm(false);
      await fetchBusinesses();
    } catch {
      setFormError("Network error while creating business.");
    } finally {
      setIsCreating(false);
    }
  };

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => null);
    router.refresh();
  };

  const handleCopyCreatedPin = async () => {
    if (!createdBanner) return;
    await navigator.clipboard
      .writeText(
        `Business: ${createdBanner.businessName}\nPIN: ${createdBanner.pin}`
      )
      .catch(() => null);
    setCopiedPin(true);
  };

  const handleDeleteBusiness = async (businessId: string) => {
    if (deletingId) return;
    setDeletingId(businessId);
    setListError(null);

    try {
      const response = await fetch(`/api/businesses/${businessId}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !data?.ok) {
        setListError(data?.error ?? "Unable to delete business.");
        return;
      }

      setConfirmDeleteId(null);
      setBusinesses((prev) => prev.filter((b) => b.id !== businessId));
    } catch {
      setListError("Network error while deleting business.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveSnapshot = async (businessId: string) => {
    if (savingSnapshotId) return;
    setSavingSnapshotId(businessId);
    setListError(null);

    try {
      const response = await fetch(`/api/businesses/${businessId}`, {
        cache: "no-store",
      });
      if (response.status === 401) {
        router.refresh();
        return;
      }
      if (!response.ok) {
        setListError("Unable to load assessment snapshot.");
        return;
      }
      const detail = (await response.json()) as BusinessDetailPayload;
      await downloadBusinessSliderSnapshot({
        business: detail.business,
        assessment: detail.assessments[0] ?? null,
      });
    } catch {
      setListError("Could not download snapshot.");
    } finally {
      setSavingSnapshotId(null);
    }
  };

  return (
    <main className="min-h-dvh w-full bg-black px-8 py-8 text-[#ececec] lg:px-14">
      <div className="mx-auto w-full max-w-[1160px]">
        {/* Top understated header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div className="flex items-center gap-4">
            <span className="text-[11px] tracking-[0.02em] text-[#9e9e9e]">
              Studio Haveli
            </span>
            <span className="text-[11px] text-white/25">/</span>
            <span className="text-[11px] text-white/55">{adminEmail}</span>
          </div>

          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => void fetchBusinesses()}
              disabled={isRefreshing}
              className="text-[11px] text-white/55 transition-colors hover:text-white disabled:opacity-40"
            >
              {isRefreshing ? "Syncing..." : "Refresh"}
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="text-[11px] text-white/55 transition-colors hover:text-white"
            >
              Sign out
            </button>
          </div>
        </header>

        {/* Main heading + primary actions */}
        <div className="mt-10 flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="text-[22px] font-normal tracking-[-0.01em] text-[#ececec]">
              Brand Assessments
            </h1>
            <p className="mt-1 text-[11.5px] text-[#9e9e9e]">
              Ordered chronologically by most recent client update.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search businesses..."
              aria-label="Search businesses by name"
              className="w-56 border-b border-white/20 bg-transparent py-1.5 text-[12px] text-[#ececec] placeholder:text-white/30 focus:border-white/75 focus:outline-none"
            />

            <button
              type="button"
              onClick={() => {
                setShowAddForm((prev) => !prev);
                setFormError(null);
              }}
              className="border border-white/30 px-4 py-1.5 text-[11.5px] tracking-[0.02em] text-[#ececec] transition-colors hover:border-white hover:bg-white hover:text-black"
            >
              {showAddForm ? "Cancel" : "Add Business"}
            </button>
          </div>
        </div>

        {/* One-time PIN display after business creation */}
        {createdBanner && (
          <div
            role="status"
            className="mt-6 flex flex-wrap items-center justify-between gap-4 border border-[#16a34a]/50 bg-[#16a34a]/10 px-5 py-3.5"
          >
            <div className="text-[12px] text-[#ececec]">
              <span className="text-[#4ade80]">Registered:</span>{" "}
              <span className="font-medium">{createdBanner.businessName}</span>{" "}
              — One-time PIN:{" "}
              <code className="border border-white/20 bg-black px-2 py-0.5 font-mono text-[13px] tracking-[0.2em] text-white">
                {createdBanner.pin}
              </code>{" "}
              <span className="text-[11px] text-white/55">
                (Save or share now; the plaintext PIN cannot be retrieved later.)
              </span>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleCopyCreatedPin}
                className="border border-white/25 px-3 py-1 text-[11px] text-white hover:border-white"
              >
                {copiedPin ? "Copied" : "Copy details"}
              </button>
              <button
                type="button"
                onClick={() => setCreatedBanner(null)}
                className="text-[11px] text-white/50 hover:text-white"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Add Business Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreateBusiness}
            className="mt-6 border border-white/15 bg-white/[0.02] p-6"
          >
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-[1fr_220px_auto] sm:items-end">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-business-name"
                  className="block text-[11px] text-[#9e9e9e]"
                >
                  Business name
                </label>
                <input
                  id="new-business-name"
                  type="text"
                  required
                  value={newBusinessName}
                  onChange={(e) => setNewBusinessName(e.target.value)}
                  placeholder="e.g. Essenora"
                  className="w-full border-b border-white/25 bg-transparent py-2 text-[13px] text-white placeholder:text-white/25 focus:border-white/80 focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-business-pin"
                  className="block text-[11px] text-[#9e9e9e]"
                >
                  4-digit PIN
                </label>
                <div className="flex items-center gap-2 border-b border-white/25">
                  <input
                    id="new-business-pin"
                    type="text"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    value={newPin}
                    onChange={(e) =>
                      setNewPin(e.target.value.replace(/\D/g, "").slice(0, 4))
                    }
                    className="w-full bg-transparent py-2 font-mono text-[13px] tracking-[0.25em] text-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setNewPin(generateRandomFourDigitPin())}
                    className="shrink-0 text-[10.5px] text-white/60 transition-colors hover:text-white"
                  >
                    Generate PIN
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isCreating}
                className="h-9 border border-white/40 bg-white/10 px-5 text-[11.5px] text-white transition-colors hover:border-white hover:bg-white hover:text-black disabled:opacity-40"
              >
                {isCreating ? "Creating..." : "Create"}
              </button>
            </div>

            {formError && (
              <p role="alert" className="mt-3 text-[11.5px] text-[#ef4444]">
                {formError}
              </p>
            )}
          </form>
        )}

        {listError && (
          <p role="alert" className="mt-4 text-[11.5px] text-[#ef4444]">
            {listError}
          </p>
        )}

        {/* Business Listing Table */}
        <div className="mt-8 border-t border-white/12">
          <div className="grid grid-cols-[minmax(160px,1.4fr)_1fr_1fr_80px_76px_170px] items-center gap-4 border-b border-white/10 py-3 text-[10.5px] uppercase tracking-[0.06em] text-[#9e9e9e]">
            <span>Business</span>
            <span>First Submission</span>
            <span>Last Updated</span>
            <span className="text-right">Versions</span>
            <span className="text-right">Access</span>
            <span className="text-right">Actions</span>
          </div>

          {filteredBusinesses.length === 0 ? (
            <div className="py-12 text-center text-[12px] text-[#9e9e9e]">
              {businesses.length === 0
                ? 'No businesses registered yet. Click "Add Business" to create client credentials.'
                : "No businesses match your search."}
            </div>
          ) : (
            <ul className="divide-y divide-white/8">
              {filteredBusinesses.map((biz) => {
                const isConfirming = confirmDeleteId === biz.id;
                const isDeleting = deletingId === biz.id;
                const isSavingSnap = savingSnapshotId === biz.id;

                return (
                  <li
                    key={biz.id}
                    className="grid grid-cols-[minmax(160px,1.4fr)_1fr_1fr_80px_76px_170px] items-center gap-4 py-4 text-[12.5px] transition-colors hover:bg-white/[0.025]"
                  >
                    <Link
                      href={`/businesses/${biz.id}`}
                      className="truncate font-normal text-[#ececec] underline-offset-4 hover:text-white hover:underline"
                    >
                      {biz.business_name}
                    </Link>

                    <span className="text-[11.5px] text-[#9e9e9e]">
                      {formatDateTime(biz.first_submitted_at)}
                    </span>

                    <span
                      title={formatDateTime(biz.last_updated)}
                      className="text-[11.5px] text-[#ececec]/80"
                    >
                      {formatRelativeUpdated(biz.last_updated)}
                    </span>

                    <span className="text-right font-mono text-[11.5px] text-[#ececec]/80">
                      {biz.version_count}
                    </span>

                    <span
                      className={`text-right text-[11px] ${
                        biz.is_active ? "text-[#4ade80]" : "text-white/35"
                      }`}
                    >
                      {biz.is_active ? "Active" : "Inactive"}
                    </span>

                    <div className="flex items-center justify-end gap-3">
                      {!isConfirming && (
                        <button
                          type="button"
                          onClick={() => void handleSaveSnapshot(biz.id)}
                          disabled={isSavingSnap}
                          className="border border-[#16a34a]/60 px-2 py-0.5 text-[10.5px] text-[#4ade80] transition-colors hover:bg-[#16a34a] hover:text-black disabled:opacity-40"
                        >
                          {isSavingSnap ? "Saving..." : "Save"}
                        </button>
                      )}

                      {isConfirming ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleDeleteBusiness(biz.id)}
                            disabled={isDeleting}
                            className="border border-[#ef4444]/70 bg-[#ef4444]/15 px-2 py-0.5 text-[10.5px] text-[#ef4444] transition-colors hover:bg-[#ef4444] hover:text-white disabled:opacity-40"
                          >
                            {isDeleting ? "Deleting..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            disabled={isDeleting}
                            className="text-[10.5px] text-white/50 hover:text-white"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setConfirmDeleteId(biz.id);
                            setListError(null);
                          }}
                          className="text-[11px] text-white/45 transition-colors hover:text-[#ef4444]"
                        >
                          Delete
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}
