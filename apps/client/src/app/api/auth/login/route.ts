import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import {
  clientLoginSchema,
  normalizeBusinessName,
} from "@studio-haveli/shared";
import { getSupabaseServerClient } from "@/lib/supabaseServer";
import {
  CLIENT_SESSION_COOKIE,
  getSessionCookieOptions,
  signClientSession,
} from "@/lib/session";
import {
  buildRateLimitKeys,
  checkAuthLockout,
  clearAuthAttempts,
  recordFailedAuthAttempt,
} from "@/lib/rateLimit";

// Constant-time dummy hash used when business is absent to avoid enumeration timing leaks
const DUMMY_BCRYPT_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKxGhu6S3sL9uO6Q0gQ1h5E4G1T6f9H4kP5iK";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = clientLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid business name and 4-digit PIN." },
        { status: 400 }
      );
    }

    const normalizedName = normalizeBusinessName(parsed.data.businessName);
    const rateKeys = buildRateLimitKeys(req, normalizedName);

    const lockout = await checkAuthLockout(rateKeys);
    if (lockout.locked) {
      return NextResponse.json(
        {
          error: `Too many incorrect attempts. Please try again in ${lockout.retryAfterMinutes} minute${
            lockout.retryAfterMinutes === 1 ? "" : "s"
          }.`,
        },
        { status: 429 }
      );
    }

    const supabase = getSupabaseServerClient();
    const { data: business, error } = await supabase
      .from("businesses")
      .select("id, pin_hash, is_active")
      .eq("business_name_normalized", normalizedName)
      .maybeSingle();

    if (error) {
      return NextResponse.json(
        { error: "Unable to verify credentials right now." },
        { status: 500 }
      );
    }

    const hashToCompare =
      business && typeof business.pin_hash === "string"
        ? business.pin_hash
        : DUMMY_BCRYPT_HASH;

    const pinMatches = await bcrypt.compare(parsed.data.pin, hashToCompare);

    if (!business || !business.is_active || !pinMatches) {
      const result = await recordFailedAuthAttempt(rateKeys);
      if (result.locked) {
        return NextResponse.json(
          {
            error: `Too many incorrect attempts. Please try again in ${result.retryAfterMinutes} minutes.`,
          },
          { status: 429 }
        );
      }

      return NextResponse.json(
        { error: "Invalid business name or PIN." },
        { status: 401 }
      );
    }

    await clearAuthAttempts(rateKeys);

    const sessionToken = signClientSession(business.id as string);
    const response = NextResponse.json({ ok: true });
    response.cookies.set(
      CLIENT_SESSION_COOKIE,
      sessionToken,
      getSessionCookieOptions()
    );
    return response;
  } catch (err) {
    console.error("Client login error:", err);
    return NextResponse.json(
      { error: "Unable to verify credentials right now." },
      { status: 500 }
    );
  }
}
