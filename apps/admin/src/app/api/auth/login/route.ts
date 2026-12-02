import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedAdmin } from "@/lib/adminAuth";
import { createSupabaseServerAuthClient } from "@/lib/supabaseServer";

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid email address and password." },
        { status: 400 }
      );
    }

    const authClient = await createSupabaseServerAuthClient();
    const { error } = await authClient.auth.signInWithPassword({
      email: parsed.data.email,
      password: parsed.data.password,
    });

    if (error) {
      return NextResponse.json(
        { error: "Invalid administrator credentials." },
        { status: 401 }
      );
    }

    const admin = await getVerifiedAdmin();
    if (!admin) {
      await authClient.auth.signOut();
      return NextResponse.json(
        { error: "This account is not authorised for administrator access." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true, email: admin.email });
  } catch (err) {
    console.error("Admin login error:", err);
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
