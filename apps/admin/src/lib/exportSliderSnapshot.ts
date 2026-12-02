import {
  PERSONALITY_SPECTRUMS,
  createDefaultSliderValues,
  type AssessmentRecord,
  type BusinessSummary,
  type SliderValuesMap,
} from "@studio-haveli/shared";

interface SnapshotOptions {
  business: BusinessSummary;
  assessment: AssessmentRecord | null;
  compareAssessment?: AssessmentRecord | null;
}

function slugifyFilename(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "brand-personality"
  );
}

/**
 * Renders a high-resolution (2400x1350, 16:9) presentation-ready PNG snapshot
 * of the business name and all 12 personality sliders on pure black, then downloads it.
 */
export async function downloadBusinessSliderSnapshot({
  business,
  assessment,
  compareAssessment = null,
}: SnapshotOptions): Promise<void> {
  const width = 2400;
  const height = 1350;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  const values: SliderValuesMap = assessment
    ? assessment.slider_values
    : createDefaultSliderValues(business.reference_values);

  const fontStack =
    '"Helvetica Neue", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Arial, sans-serif';

  // Pure black background
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, width, height);

  // Header: Business Name top-left, Legend top-right
  const marginX = 140;
  const headerY = 92;

  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ececec";
  ctx.font = `400 34px ${fontStack}`;
  ctx.fillText(business.business_name, marginX, headerY);

  const subtitle = assessment
    ? compareAssessment
      ? `Brand Personality · Version ${assessment.version_number} vs Version ${compareAssessment.version_number}`
      : `Brand Personality · Version ${assessment.version_number}`
    : "Brand Personality · Default Baseline";

  ctx.fillStyle = "#8a8a8a";
  ctx.font = `400 20px ${fontStack}`;
  ctx.fillText(subtitle, marginX, headerY + 38);

  // Top-right legend
  const legendRightX = width - marginX;
  ctx.textAlign = "right";
  ctx.fillStyle = "#ececec";
  ctx.font = `400 22px ${fontStack}`;
  ctx.fillText("Ideal", legendRightX, headerY);

  const idealLabelWidth = ctx.measureText("Ideal").width;
  const legendDotX = legendRightX - idealLabelWidth - 26;
  ctx.beginPath();
  ctx.arc(legendDotX, headerY, 10, 0, Math.PI * 2);
  ctx.fillStyle = "#22c55e";
  ctx.fill();
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "#ffffff";
  ctx.stroke();

  if (compareAssessment) {
    const baselineLabel = `Baseline (v${compareAssessment.version_number})`;
    const baselineRightX = legendDotX - 48;
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(236, 236, 236, 0.65)";
    ctx.font = `400 21px ${fontStack}`;
    ctx.fillText(baselineLabel, baselineRightX, headerY);

    const baseWidth = ctx.measureText(baselineLabel).width;
    const baseDotX = baselineRightX - baseWidth - 24;
    ctx.beginPath();
    ctx.arc(baseDotX, headerY, 9.5, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(34, 197, 94, 0.25)";
    ctx.fill();
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "rgba(74, 222, 128, 0.8)";
    ctx.stroke();
  }

  // Centered 12-row slider layout matching the editorial composition
  const trackStartX = 640;
  const trackEndX = width - 640;
  const trackWidth = trackEndX - trackStartX;
  const labelGap = 44;

  const firstRowY = 235;
  const rowStep = 88;

  for (let i = 0; i < PERSONALITY_SPECTRUMS.length; i++) {
    const spectrum = PERSONALITY_SPECTRUMS[i];
    const y = firstRowY + i * rowStep;
    const pair = values[spectrum.id];
    const idealValue = Math.min(100, Math.max(0, pair?.ideal ?? 50));

    // Left attribute (right-aligned)
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#ececec";
    ctx.font = `400 24px ${fontStack}`;
    ctx.fillText(spectrum.leftLabel, trackStartX - labelGap, y);

    // Right attribute (left-aligned)
    ctx.textAlign = "left";
    ctx.fillText(spectrum.rightLabel, trackEndX + labelGap, y);

    // Horizontal track line
    ctx.beginPath();
    ctx.moveTo(trackStartX, y);
    ctx.lineTo(trackEndX, y);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.68)";
    ctx.stroke();

    // Left chevron arrowhead
    ctx.beginPath();
    ctx.moveTo(trackStartX + 11, y - 7);
    ctx.lineTo(trackStartX, y);
    ctx.lineTo(trackStartX + 11, y + 7);
    ctx.lineWidth = 2.2;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.stroke();

    // Right chevron arrowhead
    ctx.beginPath();
    ctx.moveTo(trackEndX - 11, y - 7);
    ctx.lineTo(trackEndX, y);
    ctx.lineTo(trackEndX - 11, y + 7);
    ctx.stroke();

    // Comparison bridge & ghost baseline dot (when comparing two versions)
    if (compareAssessment) {
      const baseVal = Math.min(
        100,
        Math.max(0, compareAssessment.slider_values[spectrum.id]?.ideal ?? 50)
      );
      const baseX = trackStartX + (baseVal / 100) * trackWidth;
      const idealX = trackStartX + (idealValue / 100) * trackWidth;

      if (Math.abs(idealX - baseX) > 1) {
        ctx.beginPath();
        ctx.moveTo(baseX, y);
        ctx.lineTo(idealX, y);
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = "rgba(34, 197, 94, 0.55)";
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(baseX, y, 11, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(34, 197, 94, 0.24)";
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = "rgba(74, 222, 128, 0.8)";
      ctx.stroke();
    }

    // Active green Ideal dot
    const dotX = trackStartX + (idealValue / 100) * trackWidth;
    ctx.beginPath();
    ctx.arc(dotX, y, 12, 0, Math.PI * 2);
    ctx.fillStyle = "#22c55e";
    ctx.fill();
    ctx.lineWidth = 2.8;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // Numerical placement of the dot on the right side of the slider
    const roundedIdeal = Math.round(idealValue);
    let scoreText = `${roundedIdeal}`;
    if (compareAssessment) {
      const baseRounded = Math.round(
        Math.min(
          100,
          Math.max(0, compareAssessment.slider_values[spectrum.id]?.ideal ?? 50)
        )
      );
      const delta = roundedIdeal - baseRounded;
      const deltaLabel = delta > 0 ? `+${delta}` : `${delta}`;
      scoreText = `${baseRounded} → ${roundedIdeal} (${deltaLabel})`;
    }

    ctx.font = `500 20px ${fontStack}`;
    const textWidth = ctx.measureText(scoreText).width;
    const pillPadX = 14;
    const pillW = textWidth + pillPadX * 2;
    const pillH = 34;
    const pillX = width - marginX - pillW;
    const pillY = y - pillH / 2;

    ctx.beginPath();
    ctx.roundRect(pillX, pillY, pillW, pillH, 6);
    ctx.fillStyle = "rgba(255, 255, 255, 0.05)";
    ctx.fill();
    ctx.lineWidth = 1.25;
    ctx.strokeStyle = "rgba(255, 255, 255, 0.2)";
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(236, 236, 236, 0.88)";
    ctx.fillText(scoreText, pillX + pillW / 2, y + 0.5);
  }

  // Trigger instant PNG download
  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, "image/png")
  );
  if (!blob) {
    throw new Error("Could not generate snapshot image.");
  }

  const versionSuffix = assessment ? `-v${assessment.version_number}` : "";
  const filename = `${slugifyFilename(business.business_name)}${versionSuffix}-brand-personality.png`;

  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
