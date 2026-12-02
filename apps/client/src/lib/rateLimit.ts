import "server-only";
import crypto from "crypto";
import type { NextRequest } from "next/server";
import { getSupabaseServerClient } from "./supabaseServer";

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const WINDOW_RESET_MINUTES = 30;

function hashKey(raw: string): string {
  return crypto.createHash("sha256").update(raw).digest("hex").slice(0, 48);
}

export function extractClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  return realIp || "unknown";
}

export function buildRateLimitKeys(
  req: NextRequest,
  normalizedBusinessName: string
): string[] {
  const ip = extractClientIp(req);
  return [
    `ip:${hashKey(ip)}`,
    `biz:${hashKey(normalizedBusinessName)}`,
  ];
}

export async function checkAuthLockout(keys: string[]): Promise<{
  locked: boolean;
  retryAfterMinutes: number;
}> {
  const supabase = getSupabaseServerClient();
  const { data, error } = await supabase
    .from("auth_rate_limits")
    .select("rate_key, locked_until")
    .in("rate_key", keys);

  if (error || !data) {
    return { locked: false, retryAfterMinutes: 0 };
  }

  const now = Date.now();
  let maxRetryMs = 0;

  for (const row of data) {
    if (row.locked_until) {
      const lockedMs = new Date(row.locked_until).getTime();
      if (lockedMs > now) {
        maxRetryMs = Math.max(maxRetryMs, lockedMs - now);
      }
    }
  }

  if (maxRetryMs > 0) {
    return {
      locked: true,
      retryAfterMinutes: Math.max(1, Math.ceil(maxRetryMs / 60000)),
    };
  }

  return { locked: false, retryAfterMinutes: 0 };
}

export async function recordFailedAuthAttempt(keys: string[]): Promise<{
  locked: boolean;
  retryAfterMinutes: number;
}> {
  const supabase = getSupabaseServerClient();
  const now = new Date();
  const nowIso = now.toISOString();
  const windowCutoff = now.getTime() - WINDOW_RESET_MINUTES * 60 * 1000;

  const { data: existingRows } = await supabase
    .from("auth_rate_limits")
    .select("rate_key, failed_attempts, last_attempt_at")
    .in("rate_key", keys);

  const existingMap = new Map(
    (existingRows ?? []).map((r) => [r.rate_key as string, r])
  );

  let triggeredLockout = false;

  for (const key of keys) {
    const prev = existingMap.get(key);
    const prevTime = prev?.last_attempt_at
      ? new Date(prev.last_attempt_at).getTime()
      : 0;
    const baseAttempts =
      prev && prevTime > windowCutoff ? Number(prev.failed_attempts ?? 0) : 0;
    const nextAttempts = baseAttempts + 1;
    const shouldLock = nextAttempts >= MAX_FAILED_ATTEMPTS;

    if (shouldLock) {
      triggeredLockout = true;
    }

    const lockedUntil = shouldLock
      ? new Date(now.getTime() + LOCKOUT_MINUTES * 60 * 1000).toISOString()
      : null;

    await supabase.from("auth_rate_limits").upsert(
      {
        rate_key: key,
        failed_attempts: nextAttempts,
        locked_until: lockedUntil,
        last_attempt_at: nowIso,
      },
      { onConflict: "rate_key" }
    );
  }

  return {
    locked: triggeredLockout,
    retryAfterMinutes: triggeredLockout ? LOCKOUT_MINUTES : 0,
  };
}

export async function clearAuthAttempts(keys: string[]): Promise<void> {
  const supabase = getSupabaseServerClient();
  await supabase.from("auth_rate_limits").delete().in("rate_key", keys);
}
