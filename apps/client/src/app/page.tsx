import { loadClientAssessmentSnapshot } from "@/lib/assessmentData";
import { getAuthenticatedBusinessId } from "@/lib/session";
import { ClientAccessForm } from "@/components/ClientAccessForm";
import { ClientAssessmentClient } from "@/components/ClientAssessmentClient";

export const dynamic = "force-dynamic";

export default async function ClientPortalPage() {
  const businessId = await getAuthenticatedBusinessId();

  if (!businessId) {
    return <ClientAccessForm />;
  }

  let snapshot = null;
  try {
    snapshot = await loadClientAssessmentSnapshot(businessId);
  } catch (err) {
    console.error("Failed to load authenticated client assessment:", err);
  }

  if (!snapshot) {
    return <ClientAccessForm />;
  }

  return <ClientAssessmentClient initialSnapshot={snapshot} />;
}
