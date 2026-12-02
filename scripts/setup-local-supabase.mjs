import { execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { createClient } from "@supabase/supabase-js";

const ROOT = process.cwd();
const ADMIN_EMAIL = process.env.LOCAL_ADMIN_EMAIL || "admin@studiohaveli.com";
const ADMIN_PASSWORD =
  process.env.LOCAL_ADMIN_PASSWORD || "StudioHaveli!2026";
const TEST_BUSINESS_NAME = "Green Trends Eco Solutions";
const TEST_BUSINESS_PIN = "4829";

function getLocalSupabaseStatus() {
  const cmd =
    process.platform === "win32"
      ? "npx.cmd supabase status -o json"
      : "npx supabase status -o json";
  try {
    const raw = execSync(cmd, {
      cwd: ROOT,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return JSON.parse(raw);
  } catch {
    console.error(
      "\nCould not read local Supabase status.\n" +
        "Make sure Docker Desktop is running and execute:\n" +
        "  npx supabase start\n"
    );
    process.exit(1);
  }
}

async function main() {
  const status = getLocalSupabaseStatus();

  const apiUrl = status.API_URL || "http://127.0.0.1:54321";
  const anonKey = status.ANON_KEY || status.PUBLISHABLE_KEY;
  const serviceKey = status.SERVICE_ROLE_KEY || status.SECRET_KEY;

  if (!anonKey || !serviceKey) {
    console.error("Missing ANON_KEY or SERVICE_ROLE_KEY from supabase status.");
    process.exit(1);
  }

  const supabase = createClient(apiUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // 1. Ensure local admin Auth user exists with role = 'admin'
  const { data: usersData, error: listErr } =
    await supabase.auth.admin.listUsers();
  if (listErr) {
    throw new Error(`Failed to list auth users: ${listErr.message}`);
  }

  const existingAdmin = usersData.users.find(
    (u) => (u.email || "").toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  if (existingAdmin) {
    const { error: updateErr } = await supabase.auth.admin.updateUserById(
      existingAdmin.id,
      {
        password: ADMIN_PASSWORD,
        email_confirm: true,
        app_metadata: { role: "admin" },
      }
    );
    if (updateErr) {
      throw new Error(`Failed to update admin user: ${updateErr.message}`);
    }
  } else {
    const { error: createErr } = await supabase.auth.admin.createUser({
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      email_confirm: true,
      app_metadata: { role: "admin" },
    });
    if (createErr) {
      throw new Error(`Failed to create admin user: ${createErr.message}`);
    }
  }

  // 2. Ensure admin email is in public.admin_users
  await supabase
    .from("admin_users")
    .upsert({ email: ADMIN_EMAIL }, { onConflict: "email" });

  // 3. Ensure test client business exists with bcrypt-hashed 4-digit PIN
  const normalizedName = TEST_BUSINESS_NAME.trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  const pinHash = await bcrypt.hash(TEST_BUSINESS_PIN, 12);

  const { data: existingBiz } = await supabase
    .from("businesses")
    .select("id")
    .eq("business_name_normalized", normalizedName)
    .maybeSingle();

  if (!existingBiz) {
    const { error: bizErr } = await supabase.from("businesses").insert({
      business_name: TEST_BUSINESS_NAME,
      business_name_normalized: normalizedName,
      pin_hash: pinHash,
      is_active: true,
    });
    if (bizErr) {
      throw new Error(`Failed to seed test business: ${bizErr.message}`);
    }
  }

  // 4. Write apps/client/.env.local and apps/admin/.env.local
  const sessionSecret = crypto.randomBytes(32).toString("hex");

  const clientEnv = [
    `NEXT_PUBLIC_SUPABASE_URL=${apiUrl}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}`,
    `SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`,
    `CLIENT_SESSION_SECRET=${sessionSecret}`,
    `NEXT_PUBLIC_APP_URL=http://localhost:3002`,
    "",
  ].join("\n");

  const adminEnv = [
    `NEXT_PUBLIC_SUPABASE_URL=${apiUrl}`,
    `NEXT_PUBLIC_SUPABASE_ANON_KEY=${anonKey}`,
    `SUPABASE_SERVICE_ROLE_KEY=${serviceKey}`,
    `ADMIN_ALLOWED_EMAILS=${ADMIN_EMAIL}`,
    "",
  ].join("\n");

  fs.writeFileSync(
    path.join(ROOT, "apps/client/.env.local"),
    clientEnv,
    "utf8"
  );
  fs.writeFileSync(
    path.join(ROOT, "apps/admin/.env.local"),
    adminEnv,
    "utf8"
  );

  console.log("\nLocal Supabase setup complete!");
  console.log("--------------------------------------------------");
  console.log("Client Portal Env: apps/client/.env.local");
  console.log("Admin Portal Env:  apps/admin/.env.local");
  console.log("");
  console.log(`Admin Email:       ${ADMIN_EMAIL}`);
  console.log(`Admin Password:    ${ADMIN_PASSWORD}`);
  console.log(`Test Business:     ${TEST_BUSINESS_NAME}`);
  console.log(`Test PIN:          ${TEST_BUSINESS_PIN}`);
  console.log("--------------------------------------------------\n");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
