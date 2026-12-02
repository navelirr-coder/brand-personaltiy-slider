import { z } from "zod";
import {
  PERSONALITY_SPECTRUMS,
  createDefaultReferenceValues,
} from "../slider-data/personalitySliders";
import type {
  ReferenceValuesMap,
  SliderValuesMap,
  SpectrumKey,
} from "../types/personality";

/**
 * Normalizes business names consistently across signup, login, and DB uniqueness:
 * trims surrounding whitespace, collapses internal spaces, and lowercases.
 */
export function normalizeBusinessName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export const businessNameSchema = z
  .string()
  .trim()
  .min(2, "Business name must be at least 2 characters.")
  .max(120, "Business name must be 120 characters or fewer.");

export const pinSchema = z
  .string()
  .trim()
  .regex(/^\d{4}$/, "PIN must be exactly 4 numeric digits.");

export const clientLoginSchema = z.object({
  businessName: businessNameSchema,
  pin: pinSchema,
});

export const sliderNumberSchema = z
  .number()
  .finite()
  .min(0)
  .max(100)
  .transform((val) => Math.round(val * 10) / 10);

export const sliderPairSchema = z.object({
  ideal: sliderNumberSchema,
  current: sliderNumberSchema,
});

const spectrumEntries = PERSONALITY_SPECTRUMS.reduce(
  (shape, item) => {
    shape[item.id] = sliderPairSchema;
    return shape;
  },
  {} as Record<SpectrumKey, typeof sliderPairSchema>
);

export const sliderValuesSchema = z.object(spectrumEntries).strict();

const referenceEntries = PERSONALITY_SPECTRUMS.reduce(
  (shape, item) => {
    shape[item.id] = sliderNumberSchema;
    return shape;
  },
  {} as Record<SpectrumKey, typeof sliderNumberSchema>
);

export const referenceValuesSchema = z.object(referenceEntries).strict();

export function parseSliderValues(input: unknown): SliderValuesMap {
  return sliderValuesSchema.parse(input) as SliderValuesMap;
}

export function parseReferenceValues(input: unknown): ReferenceValuesMap {
  return referenceValuesSchema.parse(input) as ReferenceValuesMap;
}

/**
 * Combines client-submitted Ideal positions with server-authoritative Current/Competitor
 * reference positions so clients cannot tamper with read-only reference markers.
 */
export function mergeClientIdealWithReference(
  submitted: SliderValuesMap,
  referenceValues: Partial<ReferenceValuesMap> | null | undefined,
  existingCurrentValues?: Partial<SliderValuesMap> | null
): SliderValuesMap {
  const defaults = createDefaultReferenceValues();
  return PERSONALITY_SPECTRUMS.reduce<SliderValuesMap>((acc, item) => {
    const serverCurrent =
      referenceValues?.[item.id] ??
      existingCurrentValues?.[item.id]?.current ??
      defaults[item.id];
    acc[item.id] = {
      ideal: Math.min(100, Math.max(0, Math.round(submitted[item.id].ideal * 10) / 10)),
      current: Math.min(100, Math.max(0, Math.round(serverCurrent * 10) / 10)),
    };
    return acc;
  }, {} as SliderValuesMap);
}
