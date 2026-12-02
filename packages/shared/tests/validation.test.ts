import assert from "node:assert/strict";
import test from "node:test";
import {
  PERSONALITY_SPECTRUMS,
  createDefaultReferenceValues,
  createDefaultSliderValues,
} from "../src/slider-data/personalitySliders";
import {
  clientLoginSchema,
  mergeClientIdealWithReference,
  normalizeBusinessName,
  parseSliderValues,
  pinSchema,
} from "../src/validation/assessment";

test("preserves exact 12 personality spectrums and order", () => {
  assert.equal(PERSONALITY_SPECTRUMS.length, 12);
  assert.deepEqual(
    PERSONALITY_SPECTRUMS.map((s) => [s.leftLabel, s.rightLabel]),
    [
      ["Elite", "Mass Appeal"],
      ["Serious", "Playful"],
      ["Unconventional", "AI-Conventional"],
      ["Trustworthy", "Experimental"],
      ["Traditional", "Futuristic"],
      ["Analytical", "Intuitive"],
      ["Affordable", "Expensive"],
      ["Adventure", "Safety"],
      ["Calm", "Dynamic"],
      ["Subtle", "Bright"],
      ["Casual", "Elegant"],
      ["High-Tech", "Human-Centric"],
    ]
  );
});

test("normalizes business names consistently across spacing and casing", () => {
  assert.equal(
    normalizeBusinessName("   Green   Trends  Eco Solutions "),
    "green trends eco solutions"
  );
  assert.equal(normalizeBusinessName("ESSENORA"), "essenora");
});

test("validates 4-digit numeric PINs strictly", () => {
  assert.equal(pinSchema.safeParse("0429").success, true);
  assert.equal(pinSchema.safeParse("123").success, false);
  assert.equal(pinSchema.safeParse("12345").success, false);
  assert.equal(pinSchema.safeParse("12a4").success, false);
});

test("validates client login credentials", () => {
  assert.equal(
    clientLoginSchema.safeParse({ businessName: "Essenora", pin: "4829" })
      .success,
    true
  );
  assert.equal(
    clientLoginSchema.safeParse({ businessName: "A", pin: "4829" }).success,
    false
  );
});

test("validates and enforces 0-100 bounds on all 12 slider spectrums", () => {
  const defaults = createDefaultSliderValues();
  const parsed = parseSliderValues(defaults);
  assert.equal(parsed.elite_mass_appeal.ideal, 50);
  for (const spectrum of PERSONALITY_SPECTRUMS) {
    assert.equal(parsed[spectrum.id].ideal, 50);
  }

  const outOfRange = structuredClone(defaults);
  outOfRange.elite_mass_appeal.ideal = 105;
  assert.throws(() => parseSliderValues(outOfRange));

  const missingKey = structuredClone(defaults) as Record<string, unknown>;
  delete missingKey.calm_dynamic;
  assert.throws(() => parseSliderValues(missingKey));
});

test("server merge preserves authoritative Current/Competitor reference values", () => {
  const defaults = createDefaultSliderValues();
  const tampered = structuredClone(defaults);
  tampered.elite_mass_appeal.ideal = 82;
  tampered.elite_mass_appeal.current = 11; // attempt to spoof read-only marker

  const serverRefs = createDefaultReferenceValues();
  serverRefs.elite_mass_appeal = 73;

  const merged = mergeClientIdealWithReference(tampered, serverRefs, defaults);
  assert.equal(merged.elite_mass_appeal.ideal, 82);
  assert.equal(merged.elite_mass_appeal.current, 73);
});
