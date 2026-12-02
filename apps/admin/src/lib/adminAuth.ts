import "server-only";
import {
  createSupabaseServerAuthClient,
  getSupabaseServiceClient,
} from "./supabaseServer";

export interface VerifiedAdmin {
  id: string;
  email: string;
}

function getAllowedAdminEmails(): Set<string> {
  const raw = process.env.ADMIN_ALLOWED_EMAILS ?? "";
  return new Set(
    raw
      .split(",")
      .map((entry) => entry.trim().toLowerCase())
      .filter(Boolean)
  );
}

/**
 * Verifies the active Supabase Auth session and confirms the user is an authorised
 * Studio Haveli administrator via explicit allowlist (env + admin_users table) or app_metadata.role.
 */
export async function getVerifiedAdmin(): Promise<VerifiedAdmin | null> {
  try {
    const authClient = await createSupabaseServerAuthClient();
    const {
      data: { user },
      error,
    } = await authClient.auth.getUser();

    if (error || !user || !user.email) {
      return null;
    }

    const emailNormalized = user.email.trim().toLowerCase();
    const envAllowed = getAllowedAdminEmails();
    const hasAdminRoleMetadata =
      (user.app_metadata as Record<string, unknown> | undefined)?.role ===
      "admin";

    if (envAllowed.has(emailNormalized) || hasAdminRoleMetadata) {
      return { id: user.id, email: user.email };
    }

    // Fallback check against public.admin_users table
    const service = getSupabaseServiceClient();
    const { data: adminRow } = await service
      .from("admin_users")
      .select("email")
      .ilike("email", emailNormalized)
      .maybeSingle();

    if (!adminRow) {
      return null;
    }

    return { id: user.id, email: user.email };
  } catch {
    return null;
  }
}
