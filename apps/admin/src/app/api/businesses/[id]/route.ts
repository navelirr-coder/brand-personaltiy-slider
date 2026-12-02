import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { pinSchema, referenceValuesSchema } from "@studio-haveli/shared";
import { getVerifiedAdmin } from "@/lib/adminAuth";
import { getBusinessDetailForAdmin } from "@/lib/adminData";
import { getSupabaseServiceClient } from "@/lib/supabaseServer";

const uuidSchema = z.string().uuid();

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("toggle_active"),
    isActive: z.boolean(),
  }),
  z.object({
    action: z.literal("reset_pin"),
    pin: pinSchema,
  }),
  z.object({
    action: z.literal("update_reference"),
    referenceValues: referenceValuesSchema,
  }),
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid business ID." }, { status: 400 });
  }

  try {
    const detail = await getBusinessDetailForAdmin(id);
    if (!detail) {
      return NextResponse.json({ error: "Business not found." }, { status: 404 });
    }
    return NextResponse.json(detail);
  } catch (err) {
    console.error("GET /api/businesses/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to load business details." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid business ID." }, { status: 400 });
  }

  try {
    const body = await req.json().catch(() => null);
    const parsed = patchSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error:
            parsed.error.issues[0]?.message ?? "Invalid update request payload.",
        },
        { status: 400 }
      );
    }

    const supabase = getSupabaseServiceClient();

    if (parsed.data.action === "toggle_active") {
      const { data, error } = await supabase
        .from("businesses")
        .update({ is_active: parsed.data.isActive })
        .eq("id", id)
        .select("id, is_active")
        .maybeSingle();

      if (error || !data) {
        return NextResponse.json(
          { error: "Unable to update business status." },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true, isActive: data.is_active });
    }

    if (parsed.data.action === "reset_pin") {
      const pinHash = await bcrypt.hash(parsed.data.pin, 12);
      const { data, error } = await supabase
        .from("businesses")
        .update({ pin_hash: pinHash })
        .eq("id", id)
        .select("id")
        .maybeSingle();

      if (error || !data) {
        return NextResponse.json(
          { error: "Unable to reset client PIN." },
          { status: 500 }
        );
      }

      return NextResponse.json({ ok: true, newPin: parsed.data.pin });
    }

    const { data, error } = await supabase
      .from("businesses")
      .update({ reference_values: parsed.data.referenceValues })
      .eq("id", id)
      .select("id, reference_values")
      .maybeSingle();

    if (error || !data) {
      return NextResponse.json(
        { error: "Unable to update reference positions." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      referenceValues: data.reference_values,
    });
  } catch (err) {
    console.error("PATCH /api/businesses/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to update business." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  const { id } = await context.params;
  if (!uuidSchema.safeParse(id).success) {
    return NextResponse.json({ error: "Invalid business ID." }, { status: 400 });
  }

  try {
    const supabase = getSupabaseServiceClient();

    // Remove child assessment versions first so deletion succeeds regardless of FK cascade state
    const { error: assessDeleteErr } = await supabase
      .from("assessments")
      .delete()
      .eq("business_id", id);

    if (assessDeleteErr) {
      return NextResponse.json(
        { error: "Unable to delete business assessments." },
        { status: 500 }
      );
    }

    const { data: deleted, error: bizDeleteErr } = await supabase
      .from("businesses")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (bizDeleteErr) {
      return NextResponse.json(
        { error: "Unable to delete business." },
        { status: 500 }
      );
    }

    if (!deleted) {
      return NextResponse.json({ error: "Business not found." }, { status: 404 });
    }

    return NextResponse.json({ ok: true, deletedId: deleted.id });
  } catch (err) {
    console.error("DELETE /api/businesses/[id] error:", err);
    return NextResponse.json(
      { error: "Failed to delete business." },
      { status: 500 }
    );
  }
}
