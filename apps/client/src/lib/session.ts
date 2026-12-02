import "server-only";
import crypto from "crypto";
import { cookies } from "next/headers";

export const CLIENT_SESSION_COOKIE = "sh_client_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

interface ClientSessionPayload {
  businessId: string;
  exp: number;
}

function getSessionSecret(): string {
  const secret = process.env.CLIENT_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error(
      "CLIENT_SESSION_SECRET must be set and at least 32 characters long."
    );
  }
  return secret;
}

function base64UrlEncode(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  return Buffer.from(padded, "base64").toString("utf8");
}

export function signClientSession(businessId: string): string {
  const payload: ClientSessionPayload = {
    businessId,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };
  const encodedPayload = base64UrlEncode(JSON.stringify(payload));
  const signature = crypto
    .createHmac("sha256", getSessionSecret())
    .update(encodedPayload)
    .digest();
  return `${encodedPayload}.${base64UrlEncode(signature)}`;
}

export function verifyClientSessionToken(
  token: string | undefined | null
): ClientSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  try {
    const expectedSig = crypto
      .createHmac("sha256", getSessionSecret())
      .update(encodedPayload)
      .digest();
    const expectedEncoded = base64UrlEncode(expectedSig);

    const sigBuffer = Buffer.from(encodedSig, "utf8");
    const expectedBuffer = Buffer.from(expectedEncoded, "utf8");
    if (sigBuffer.length !== expectedBuffer.length) return null;
    if (!crypto.timingSafeEqual(sigBuffer, expectedBuffer)) return null;

    const decoded = JSON.parse(
      base64UrlDecode(encodedPayload)
    ) as ClientSessionPayload;

    if (
      !decoded ||
      typeof decoded.businessId !== "string" ||
      typeof decoded.exp !== "number"
    ) {
      return null;
    }

    if (decoded.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}

export async function getAuthenticatedBusinessId(): Promise<string | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CLIENT_SESSION_COOKIE)?.value;
  const payload = verifyClientSessionToken(token);
  return payload?.businessId ?? null;
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}
