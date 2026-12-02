import { NextResponse } from "next/server";
import { createSupabaseServerAuthClient } from "@/lib/supabaseServer";

export async function POST() {
  const authClient = await createSupabaseServerAuthClient();
  await authClient.auth.signOut();
  return NextResponse.json({ ok: true });
}
