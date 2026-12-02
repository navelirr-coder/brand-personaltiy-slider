import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import {
  businessNameSchema,
  createDefaultReferenceValues,
  normalizeBusinessName,
  pinSchema,
} from "@studio-haveli/shared";
import { getVerifiedAdmin } from "@/lib/adminAuth";
import { listBusinessesForAdmin } from "@/lib/adminData";
import { getSupabaseServiceClient } from "@/lib/supabaseServer";

const createBusinessSchema = z.object({
  businessName: businessNameSchema,
  pin: pinSchema,
});

export async function GET(req: NextRequest) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  try {
    const search = req.nextUrl.searchParams.get("q") ?? undefined;
    const businesses = await listBusinessesForAdmin(search);
    return NextResponse.json({ businesses });
  } catch (err) {
    console.error("GET /api/businesses error:", err);
    return NextResponse.json(
      { error: "Failed to load businesses." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = createBusinessSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ??
            "Please provide a valid business name and 4-digit PIN.",
        },
        { status: 400 }
      );
    }

    const cleanName = parsed.data.businessName.trim().replace(/\s+/g, " ");
    const normalizedName = normalizeBusinessName(cleanName);
    const pinHash = await bcrypt.hash(parsed.data.pin, 12);
    const defaultReference = createDefaultReferenceValues();

    const supabase = getSupabaseServiceClient();
    const { data: inserted, error } = await supabase
      .from("businesses")
      .insert({
        business_name: cleanName,
        business_name_normalized: normalizedName,
        pin_hash: pinHash,
        is_active: true,
        reference_values: defaultReference,
      })
      .select(
        "id, business_name, business_name_normalized, is_active, reference_values, created_at, last_updated"
      )
      .single();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "A business with this name is already registered." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "Failed to register business." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        business: {
          ...inserted,
          first_submitted_at: null,
          version_count: 0,
        },
        // Returned once on creation so the administrator can share it with the client
        createdPin: parsed.data.pin,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("POST /api/businesses error:", err);
    return NextResponse.json(
      { error: "Failed to register business." },
      { status: 500 }
    );
  }
}
