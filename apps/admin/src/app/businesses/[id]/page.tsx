import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getVerifiedAdmin } from "@/lib/adminAuth";
import { getBusinessDetailForAdmin } from "@/lib/adminData";
import { AdminLoginForm } from "@/components/AdminLoginForm";
import { BusinessAssessmentClient } from "@/components/BusinessAssessmentClient";

export const dynamic = "force-dynamic";

const uuidSchema = z.string().uuid();

export default async function AdminBusinessDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const admin = await getVerifiedAdmin();
  if (!admin) {
    return <AdminLoginForm />;
  }

  const { id } = await params;
  if (!uuidSchema.safeParse(id).success) {
    notFound();
  }

  const detail = await getBusinessDetailForAdmin(id);
  if (!detail) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center bg-black px-6 text-[#ececec]">
        <p className="text-[13px] text-[#9e9e9e]">Business not found.</p>
        <Link
          href="/"
          className="mt-4 text-[11.5px] text-white underline underline-offset-4"
        >
          ← Return to Brand Assessments
        </Link>
      </main>
    );
  }

  return <BusinessAssessmentClient initialDetail={detail} />;
}
