import { getVerifiedAdmin } from "@/lib/adminAuth";
import { listBusinessesForAdmin } from "@/lib/adminData";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";
import { AdminLoginForm } from "@/components/AdminLoginForm";

export const dynamic = "force-dynamic";

export default async function AdminHomePage() {
  const admin = await getVerifiedAdmin();

  if (!admin) {
    return <AdminLoginForm />;
  }

  const businesses = await listBusinessesForAdmin();

  return (
    <AdminDashboardClient
      initialBusinesses={businesses}
      adminEmail={admin.email}
    />
  );
}
