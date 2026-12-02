export type MarkerKind = "ideal" | "current";

export type SpectrumKey =
  | "elite_mass_appeal"
  | "serious_playful"
  | "unconventional_ai_conventional"
  | "trustworthy_experimental"
  | "traditional_futuristic"
  | "analytical_intuitive"
  | "affordable_expensive"
  | "adventure_safety"
  | "calm_dynamic"
  | "subtle_bright"
  | "casual_elegant"
  | "high_tech_human_centric";

export interface PersonalitySpectrum {
  id: SpectrumKey;
  leftLabel: string;
  rightLabel: string;
  initialIdeal: number;
  initialCurrent: number;
}

export interface SliderPair {
  ideal: number;
  current: number;
}

export type SliderValuesMap = Record<SpectrumKey, SliderPair>;

export type ReferenceValuesMap = Record<SpectrumKey, number>;

export interface BusinessSummary {
  id: string;
  business_name: string;
  business_name_normalized: string;
  is_active: boolean;
  reference_values: ReferenceValuesMap;
  created_at: string;
  last_updated: string;
  first_submitted_at: string | null;
  version_count: number;
}

export interface AssessmentRecord {
  id: string;
  business_id: string;
  version_number: number;
  slider_values: SliderValuesMap;
  created_at: string;
  created_by: string;
}
