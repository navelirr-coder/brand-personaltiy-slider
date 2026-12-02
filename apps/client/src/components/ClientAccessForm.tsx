"use client";

import React, { useState } from "react";
import type { ClientAssessmentSnapshot } from "@/lib/assessmentData";

interface ClientAccessFormProps {
  onAuthenticated?: (snapshot: ClientAssessmentSnapshot) => void;
}

export function ClientAccessForm({ onAuthenticated }: ClientAccessFormProps) {
  const [businessName, setBusinessName] = useState("");
  const [pin, setPin] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handlePinChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = event.target.value.replace(/\D/g, "").slice(0, 4);
    setPin(digitsOnly);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedName = businessName.trim();
    if (trimmedName.length < 2) {
      setErrorMessage("Please enter your registered business name.");
      return;
    }

    if (!/^\d{4}$/.test(pin)) {
      setErrorMessage("Please enter your 4-digit PIN.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName: trimmedName,
          pin,
        }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Invalid business name or PIN.");
        setIsSubmitting(false);
        return;
      }

      const assessmentRes = await fetch("/api/assessment", {
        cache: "no-store",
      });

      if (!assessmentRes.ok) {
        setErrorMessage("Unable to load your assessment. Please try again.");
        setIsSubmitting(false);
        return;
      }

      const snapshot = (await assessmentRes.json()) as ClientAssessmentSnapshot;
      onAuthenticated?.(snapshot);
    } catch {
      setErrorMessage("Unable to connect. Please try again.");
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh w-full flex-col justify-between bg-black px-5 py-8 text-[#ececec] sm:px-8 lg:px-12">
      <header className="mx-auto flex w-full max-w-[1360px] items-center justify-between">
        <span className="text-[11px] tracking-[0.02em] text-[#9e9e9e]">
          Studio Haveli
        </span>
      </header>

      <div className="mx-auto my-auto w-full max-w-[380px] py-12">
        <div className="mb-8 space-y-2">
          <h1 className="text-[18px] font-normal tracking-[-0.01em] text-[#ececec]">
            Let&apos;s get started.
          </h1>
          <p className="text-[12px] leading-relaxed text-[#9e9e9e]">
            Enter your business details to access your brand personality
            assessment.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="business-name"
              className="block text-[11px] tracking-[0.02em] text-[#9e9e9e]"
            >
              Business name
            </label>
            <input
              id="business-name"
              name="businessName"
              type="text"
              autoComplete="organization"
              required
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              placeholder="Enter registered business name"
              className="w-full border-b border-white/25 bg-transparent py-2.5 text-[13px] text-[#ececec] placeholder:text-white/25 focus:border-white/80 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="business-pin"
              className="block text-[11px] tracking-[0.02em] text-[#9e9e9e]"
            >
              4-digit PIN
            </label>
            <input
              id="business-pin"
              name="pin"
              type="password"
              inputMode="numeric"
              pattern="[0-9]{4}"
              maxLength={4}
              autoComplete="one-time-code"
              required
              value={pin}
              onChange={handlePinChange}
              placeholder="••••"
              className="w-full border-b border-white/25 bg-transparent py-2.5 text-[13px] tracking-[0.35em] text-[#ececec] placeholder:tracking-[0.2em] placeholder:text-white/25 focus:border-white/80 focus:outline-none"
            />
          </div>

          {errorMessage && (
            <p
              role="alert"
              className="text-[11.5px] leading-relaxed text-[#ef4444]"
            >
              {errorMessage}
            </p>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-9 items-center justify-center border border-white/30 bg-transparent px-5 text-[11.5px] tracking-[0.03em] text-[#ececec] transition-colors hover:border-white/80 hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting ? "Verifying..." : "Continue"}
            </button>
          </div>
        </form>
      </div>

      <div className="h-4" aria-hidden="true" />
    </main>
  );
}
