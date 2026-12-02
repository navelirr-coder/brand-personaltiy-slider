import "server-only";
import {
  createDefaultSliderValues,
  parseSliderValues,
  type ReferenceValuesMap,
  type SliderValuesMap,
} from "@studio-haveli/shared";
import { getSupabaseServerClient } from "./supabaseServer";

export interface ClientAssessmentSnapshot {
  businessName: string;
  hasSavedAssessment: boolean;
  versionNumber: number;
  lastSavedAt: string | null;
  sliderValues: SliderValuesMap;
}

export async function loadClientAssessmentSnapshot(
  businessId: string
): Promise<ClientAssessmentSnapshot | null> {
  const supabase = getSupabaseServerClient();

  const { data: business, error: businessError } = await supabase
    .from("businesses")
    .select("id, business_name, is_active, reference_values")
    .eq("id", businessId)
    .maybeSingle();

  if (businessError || !business || !business.is_active) {
    return null;
  }

  const { data: latestAssessment, error: assessmentError } = await supabase
    .from("assessments")
    .select("version_number, slider_values, created_at")
    .eq("business_id", business.id)
    .order("version_number", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (assessmentError) {
    throw new Error("Unable to retrieve assessment.");
  }

  const referenceValues =
    (business.reference_values as Partial<ReferenceValuesMap> | null) ?? null;

  if (!latestAssessment) {
    return {
      businessName: business.business_name as string,
      hasSavedAssessment: false,
      versionNumber: 0,
      lastSavedAt: null,
      sliderValues: createDefaultSliderValues(referenceValues),
    };
  }

  return {
    businessName: business.business_name as string,
    hasSavedAssessment: true,
    versionNumber: latestAssessment.version_number as number,
    lastSavedAt: latestAssessment.created_at as string,
    sliderValues: parseSliderValues(latestAssessment.slider_values),
  };
}
