import type {
  PersonalitySpectrum,
  ReferenceValuesMap,
  SliderValuesMap,
  SpectrumKey,
} from "../types/personality";

export const PERSONALITY_SPECTRUMS: PersonalitySpectrum[] = [
  {
    id: "elite_mass_appeal",
    leftLabel: "Elite",
    rightLabel: "Mass Appeal",
    initialIdeal: 47,
    initialCurrent: 64,
  },
  {
    id: "serious_playful",
    leftLabel: "Serious",
    rightLabel: "Playful",
    initialIdeal: 52,
    initialCurrent: 35,
  },
  {
    id: "unconventional_ai_conventional",
    leftLabel: "Unconventional",
    rightLabel: "AI-Conventional",
    initialIdeal: 46,
    initialCurrent: 68,
  },
  {
    id: "trustworthy_experimental",
    leftLabel: "Trustworthy",
    rightLabel: "Experimental",
    initialIdeal: 50,
    initialCurrent: 36,
  },
  {
    id: "traditional_futuristic",
    leftLabel: "Traditional",
    rightLabel: "Futuristic",
    initialIdeal: 54,
    initialCurrent: 38,
  },
  {
    id: "analytical_intuitive",
    leftLabel: "Analytical",
    rightLabel: "Intuitive",
    initialIdeal: 48,
    initialCurrent: 62,
  },
  {
    id: "affordable_expensive",
    leftLabel: "Affordable",
    rightLabel: "Expensive",
    initialIdeal: 51,
    initialCurrent: 37,
  },
  {
    id: "adventure_safety",
    leftLabel: "Adventure",
    rightLabel: "Safety",
    initialIdeal: 49,
    initialCurrent: 65,
  },
  {
    id: "calm_dynamic",
    leftLabel: "Calm",
    rightLabel: "Dynamic",
    initialIdeal: 53,
    initialCurrent: 39,
  },
  {
    id: "subtle_bright",
    leftLabel: "Subtle",
    rightLabel: "Bright",
    initialIdeal: 47,
    initialCurrent: 61,
  },
  {
    id: "casual_elegant",
    leftLabel: "Casual",
    rightLabel: "Elegant",
    initialIdeal: 55,
    initialCurrent: 40,
  },
  {
    id: "high_tech_human_centric",
    leftLabel: "High-Tech",
    rightLabel: "Human-Centric",
    initialIdeal: 52,
    initialCurrent: 34,
  },
];

export const SPECTRUM_KEYS: SpectrumKey[] = PERSONALITY_SPECTRUMS.map(
  (s) => s.id
);

export function createDefaultReferenceValues(): ReferenceValuesMap {
  return PERSONALITY_SPECTRUMS.reduce<ReferenceValuesMap>((acc, item) => {
    acc[item.id] = item.initialCurrent;
    return acc;
  }, {} as ReferenceValuesMap);
}

export function createDefaultSliderValues(
  referenceOverrides?: Partial<ReferenceValuesMap> | null
): SliderValuesMap {
  return PERSONALITY_SPECTRUMS.reduce<SliderValuesMap>((acc, item) => {
    const refVal = referenceOverrides?.[item.id];
    acc[item.id] = {
      ideal: item.initialIdeal,
      current:
        typeof refVal === "number" && Number.isFinite(refVal)
          ? Math.min(100, Math.max(0, refVal))
          : item.initialCurrent,
    };
    return acc;
  }, {} as SliderValuesMap);
}
