import "server-only";
import {
  createDefaultReferenceValues,
  parseReferenceValues,
  parseSliderValues,
  type AssessmentRecord,
  type BusinessSummary,
  type ReferenceValuesMap,
} from "@studio-haveli/shared";
import { getSupabaseServiceClient } from "./supabaseServer";

export interface BusinessDetailPayload {
  business: BusinessSummary;
  assessments: AssessmentRecord[];
}

function safeReferenceValues(raw: unknown): ReferenceValuesMap {
  try {
    return parseReferenceValues(raw);
  } catch {
    return createDefaultReferenceValues();
  }
}

export async function listBusinessesForAdmin(
  search?: string
): Promise<BusinessSummary[]> {
  const supabase = getSupabaseServiceClient();

  let query = supabase
    .from("businesses")
    .select(
      "id, business_name, business_name_normalized, is_active, reference_values, created_at, last_updated"
    )
    .order("last_updated", { ascending: false });

  if (search && search.trim().length > 0) {
    query = query.ilike("business_name", `%${search.trim()}%`);
  }

  const { data: businesses, error: bizError } = await query;

  if (bizError) {
    throw new Error(`Failed to fetch businesses: ${bizError.message}`);
  }

  if (!businesses || businesses.length === 0) {
    return [];
  }

  const businessIds = businesses.map((b) => b.id as string);
  const { data: assessmentMeta, error: assessError } = await supabase
    .from("assessments")
    .select("business_id, created_at")
    .in("business_id", businessIds)
    .order("created_at", { ascending: true });

  if (assessError) {
    throw new Error(`Failed to fetch assessment stats: ${assessError.message}`);
  }

  const statsMap = new Map<
    string,
    { firstSubmittedAt: string | null; count: number }
  >();

  for (const row of assessmentMeta ?? []) {
    const bId = row.business_id as string;
    const existing = statsMap.get(bId);
    if (!existing) {
      statsMap.set(bId, {
        firstSubmittedAt: row.created_at as string,
        count: 1,
      });
    } else {
      existing.count += 1;
    }
  }

  return businesses.map((b) => {
    const stats = statsMap.get(b.id as string);
    return {
      id: b.id as string,
      business_name: b.business_name as string,
      business_name_normalized: b.business_name_normalized as string,
      is_active: Boolean(b.is_active),
      reference_values: safeReferenceValues(b.reference_values),
      created_at: b.created_at as string,
      last_updated: b.last_updated as string,
      first_submitted_at: stats?.firstSubmittedAt ?? null,
      version_count: stats?.count ?? 0,
    };
  });
}

export async function getBusinessDetailForAdmin(
  businessId: string
): Promise<BusinessDetailPayload | null> {
  const supabase = getSupabaseServiceClient();

  const { data: business, error: bizError } = await supabase
    .from("businesses")
    .select(
      "id, business_name, business_name_normalized, is_active, reference_values, created_at, last_updated"
    )
    .eq("id", businessId)
    .maybeSingle();

  if (bizError || !business) {
    return null;
  }

  const { data: rows, error: assessError } = await supabase
    .from("assessments")
    .select("id, business_id, version_number, slider_values, created_at, created_by")
    .eq("business_id", businessId)
    .order("version_number", { ascending: false });

  if (assessError) {
    throw new Error(`Failed to load assessment history: ${assessError.message}`);
  }

  const assessments: AssessmentRecord[] = (rows ?? []).map((row) => ({
    id: row.id as string,
    business_id: row.business_id as string,
    version_number: row.version_number as number,
    slider_values: parseSliderValues(row.slider_values),
    created_at: row.created_at as string,
    created_by: (row.created_by as string) ?? "client",
  }));

  const firstSubmission =
    assessments.length > 0
      ? assessments[assessments.length - 1].created_at
      : null;

  return {
    business: {
      id: business.id as string,
      business_name: business.business_name as string,
      business_name_normalized: business.business_name_normalized as string,
      is_active: Boolean(business.is_active),
      reference_values: safeReferenceValues(business.reference_values),
      created_at: business.created_at as string,
      last_updated: business.last_updated as string,
      first_submitted_at: firstSubmission,
      version_count: assessments.length,
    },
    assessments,
  };
}
