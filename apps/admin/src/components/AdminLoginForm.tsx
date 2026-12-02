"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      });

      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
      } | null;

      if (!response.ok || !data?.ok) {
        setErrorMessage(data?.error ?? "Invalid administrator credentials.");
        setIsSubmitting(false);
        return;
      }

      router.refresh();
    } catch {
      setErrorMessage("Unable to connect. Please try again.");
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-dvh w-full flex-col justify-between bg-black px-8 py-8 text-[#ececec]">
      <header className="mx-auto flex w-full max-w-[1200px] items-center justify-between">
        <span className="text-[11px] tracking-[0.02em] text-[#9e9e9e]">
          Studio Haveli — Private Admin
        </span>
      </header>

      <div className="mx-auto my-auto w-full max-w-[380px] py-12">
        <div className="mb-8 space-y-2">
          <h1 className="text-[18px] font-normal tracking-[-0.01em] text-[#ececec]">
            Administrator Access
          </h1>
          <p className="text-[12px] leading-relaxed text-[#9e9e9e]">
            Sign in with your authorised Studio Haveli administrator account.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5" noValidate>
          <div className="space-y-1.5">
            <label
              htmlFor="admin-email"
              className="block text-[11px] tracking-[0.02em] text-[#9e9e9e]"
            >
              Email address
            </label>
            <input
              id="admin-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@studiohaveli.com"
              className="w-full border-b border-white/25 bg-transparent py-2.5 text-[13px] text-[#ececec] placeholder:text-white/25 focus:border-white/80 focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block text-[11px] tracking-[0.02em] text-[#9e9e9e]"
            >
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full border-b border-white/25 bg-transparent py-2.5 text-[13px] text-[#ececec] placeholder:text-white/25 focus:border-white/80 focus:outline-none"
            />
          </div>

          {errorMessage && (
            <p role="alert" className="text-[11.5px] text-[#ef4444]">
              {errorMessage}
            </p>
          )}

          <div className="pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex h-9 items-center justify-center border border-white/30 bg-transparent px-5 text-[11.5px] tracking-[0.03em] text-[#ececec] transition-colors hover:border-white/80 hover:bg-white hover:text-black disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSubmitting ? "Signing in..." : "Sign in"}
            </button>
          </div>
        </form>
      </div>

      <div className="h-4" aria-hidden="true" />
    </main>
  );
}
