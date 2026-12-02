import { NextRequest, NextResponse } from "next/server";
import {
  mergeClientIdealWithReference,
  parseSliderValues,
  sliderValuesSchema,
  type ReferenceValuesMap,
  type SliderValuesMap,
} from "@studio-haveli/shared";
import { loadClientAssessmentSnapshot } from "@/lib/assessmentData";
import {
  CLIENT_SESSION_COOKIE,
  getAuthenticatedBusinessId,
} from "@/lib/session";
import { getSupabaseServerClient } from "@/lib/supabaseServer";

function unauthorizedResponse() {
  const res = NextResponse.json(
    { error: "Session expired or business access unavailable." },
    { status: 401 }
  );
  res.cookies.set(CLIENT_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}

export async function GET() {
  try {
    const businessId = await getAuthenticatedBusinessId();
    if (!businessId) {
      return unauthorizedResponse();
    }

    const snapshot = await loadClientAssessmentSnapshot(businessId);
    if (!snapshot) {
      return unauthorizedResponse();
    }

    return NextResponse.json(snapshot);
  } catch (err) {
    console.error("GET /api/assessment error:", err);
    return NextResponse.json(
      { error: "Failed to load assessment." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const businessId = await getAuthenticatedBusinessId();
    if (!businessId) {
      return unauthorizedResponse();
    }

    const body = await req.json().catch(() => null);
    const parsed = sliderValuesSchema.safeParse(body?.sliderValues);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Submitted slider values are invalid." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServerClient();
    const { data: business, error: bizError } = await supabase
      .from("businesses")
      .select("id, is_active, reference_values")
      .eq("id", businessId)
      .maybeSingle();

    if (bizError || !business || !business.is_active) {
      return unauthorizedResponse();
    }

    const { data: latestRow } = await supabase
      .from("assessments")
      .select("slider_values")
      .eq("business_id", businessId)
      .order("version_number", { ascending: false })
      .limit(1)
      .maybeSingle();

    const referenceValues =
      (business.reference_values as Partial<ReferenceValuesMap> | null) ?? null;
    const existingSliderValues = latestRow?.slider_values
      ? (latestRow.slider_values as Partial<SliderValuesMap>)
      : null;

    // Enforce server-authoritative Current/Competitor reference positions
    const mergedValues = mergeClientIdealWithReference(
      parsed.data as SliderValuesMap,
      referenceValues,
      existingSliderValues
    );

    const { data: savedRows, error: rpcError } = await supabase.rpc(
      "save_business_assessment",
      {
        p_business_id: businessId,
        p_slider_values: mergedValues,
        p_created_by: "client",
      }
    );

    if (rpcError || !savedRows || savedRows.length === 0) {
      console.error("save_business_assessment RPC error:", rpcError);
      return NextResponse.json(
        { error: "Could not save your assessment. Please try again." },
        { status: 500 }
      );
    }

    const saved = savedRows[0];

    return NextResponse.json({
      ok: true,
      versionNumber: saved.version_number as number,
      lastSavedAt: saved.created_at as string,
      sliderValues: parseSliderValues(saved.slider_values),
    });
  } catch (err) {
    console.error("POST /api/assessment error:", err);
    return NextResponse.json(
      { error: "Could not save your assessment. Please try again." },
      { status: 500 }
    );
  }
}
