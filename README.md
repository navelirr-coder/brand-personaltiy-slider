# Studio Haveli — Brand Personality Assessment Portal

A dual-portal Brand Personality Assessment system for Studio Haveli built with Next.js App Router, TypeScript, Tailwind CSS, GSAP/ScrollTrigger, and Supabase Cloud.

## Architecture Overview

```text
studio-haveli-assessment/
├── apps/
│   ├── client/          # Public Client Portal (deployed to Vercel)
│   └── admin/           # Private Admin Portal (runs locally ONLY on localhost:3001)
├── packages/
│   └── shared/          # Shared types, 12 spectrum definitions, Zod validation, slider UI
├── supabase/
│   ├── migrations/      # 001_initial_schema.sql (tables, RLS, atomic RPC, Realtime)
│   └── seed/            # seed.sql (initial admin allowlist & sample snippet)
├── .env.example
└── package.json
```

### Security & Separation Boundaries

- **Public Client Portal (`apps/client`)**: Contains zero admin routes, zero admin components, zero admin credentials, and zero business directory. Clients authenticate with their registered business name and 4-digit PIN (bcrypt-hashed, rate-limited with temporary lockouts in PostgreSQL) and receive an HMAC-signed HTTP-only session cookie. All reads and writes are scoped server-side to the authenticated `business_id` only.
- **Private Admin Portal (`apps/admin`)**: Runs locally on your computer (`http://localhost:3001`) and is never deployed publicly. Uses Supabase Auth (`email + password`) verified server-side against `ADMIN_ALLOWED_EMAILS` / `admin_users` / `app_metadata.role`, plus Supabase Realtime subscriptions for automatic live updates when clients save assessments.
- **Shared Supabase Backend**: Both portals connect to the same Supabase Cloud PostgreSQL project. Row Level Security disables anonymous browser table access (`anon` has zero policies). Client saves execute the atomic `save_business_assessment` PostgreSQL function so creating `version_number + 1` and updating `businesses.last_updated` always commit in one transaction.

---

## 1. Supabase Cloud Setup

1. Create a new project in [Supabase](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard and run the migrations in order:
   - `supabase/migrations/001_initial_schema.sql`
   - `supabase/migrations/002_allow_business_delete.sql`
3. Create your private administrator user in **Authentication → Users → Add user**:
   - Enter your administrator email and strong password.
   - Optionally set `app_metadata` to `{"role": "admin"}` in User Metadata, **and/or** insert your email into `public.admin_users` using `supabase/seed/seed.sql` (update `'admin@studiohaveli.com'` to your email first).
4. In **Authentication → Providers → Email**, ensure **Confirm email** is handled (auto-confirm when creating via Dashboard) and **Disable public signups** (`Enable email signup` off) so nobody else can register an account.
5. Copy your project credentials from **Project Settings → API**:
   - Project URL (`NEXT_PUBLIC_SUPABASE_URL`)
   - Anon / Publishable key (`NEXT_PUBLIC_SUPABASE_ANON_KEY`)
   - Service Role key (`SUPABASE_SERVICE_ROLE_KEY` — **server-only secret**)

---

## 2. Environment Variables

Generate a 64-character random session secret for the client portal:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Client Portal (`apps/client/.env.local`)

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
CLIENT_SESSION_SECRET=your-64-char-hex-secret
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

### Admin Portal (`apps/admin/.env.local` — Local Computer Only)

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-supabase-service-role-key
ADMIN_ALLOWED_EMAILS=admin@studiohaveli.com
```

---

## 3. Install Dependencies & Run Locally

From the repository root:

```bash
npm install
```

### Start the Private Admin Portal (Port 3001)

```bash
cd apps/admin
npm run dev
```

Open `http://localhost:3001` and sign in with your Supabase administrator email and password.

### Start the Client Portal Locally (Port 3000)

In a separate terminal:

```bash
cd apps/client
npm run dev
```

Open `http://localhost:3000` to access the client portal.

### Run Automated Shared Tests & Type Checks

```bash
npm run test:shared
npm run typecheck:client
npm run typecheck:admin
```

---

## 4. Deploying the Client Portal to Vercel

Deploy **only** `apps/client` to Vercel (never deploy `apps/admin`):

1. Push this repository to a private GitHub repository (`.env*` files are gitignored).
2. In Vercel, create a **New Project** importing the repository.
3. Set **Root Directory** to `apps/client` (with monorepo workspace build enabled, or install from root with `cd ../.. && npm install` and build `npm --workspace=apps/client run build`).
   - Recommended Vercel settings when Root Directory is `apps/client`:
     - **Install Command**: `cd ../.. && npm install`
     - **Build Command**: `npm run build`
4. Add all required Environment Variables in Vercel Project Settings:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CLIENT_SESSION_SECRET`
   - `NEXT_PUBLIC_APP_URL` (your production `https://...vercel.app` or custom domain)
5. Deploy. The public URL opens directly to the minimal Studio Haveli client access screen.

---

## 5. End-to-End Verification Checklist

### Client Flow
- Sign in on `apps/client` using a business created in `apps/admin` (test mixed casing/spaces in business name).
- Verify failed login returns `"Invalid business name or PIN."` without revealing whether the business exists; verify 5 failed attempts trigger a temporary lockout.
- Adjust the 12 green Ideal markers (red Current/Competitor markers remain read-only) and click **Save** -> confirms `"Your responses have been saved."` and locks sliders.
- Sign out (`Exit`) and sign back in -> saved positions load in locked state. Click **Change**, adjust sliders without resetting previous values, and click **Save** -> creates Version 2.
- Verify `/admin` or admin routes do not exist on the client deployment (`404`).

### Admin & Realtime Synchronisation Flow
- Sign in at `http://localhost:3001` as the authorised admin; verify an unauthorised Supabase user receives `403`.
- Click **Add Business**, generate a 4-digit PIN, and create a client business; note the one-time displayed PIN.
- With the admin dashboard open, submit or update an assessment from the client portal -> confirm the admin dashboard updates automatically and moves the updated business to the top of **Brand Assessments**.
- Open the business detail page -> verify read-only sliders with exact numerical values, select older versions in **Assessment History**, and enable **Compare Versions** to inspect movement across all 12 spectrums.
- Close the admin portal, submit another client update, reopen the admin portal -> confirm the new version and updated timestamp are persisted remotely.
- Test **Deactivate Access** (client login blocked while historical versions remain intact) and **Reactivate Access** / **Reset PIN**.
