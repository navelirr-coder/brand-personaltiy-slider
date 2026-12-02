"use client";

import React, { useState } from "react";
import type { ClientAssessmentSnapshot } from "@/lib/assessmentData";
import { ClientAccessForm } from "./ClientAccessForm";
import { ClientAssessmentClient } from "./ClientAssessmentClient";

/**
 * Always renders the login screen on initial load or page reload,
 * transitioning to the assessment after successful authentication.
 */
export function ClientPortalShell() {
  const [snapshot, setSnapshot] = useState<ClientAssessmentSnapshot | null>(
    null
  );

  if (!snapshot) {
    return (
      <ClientAccessForm
        onAuthenticated={(loadedSnapshot) => setSnapshot(loadedSnapshot)}
      />
    );
  }

  return (
    <ClientAssessmentClient
      initialSnapshot={snapshot}
      onExit={() => setSnapshot(null)}
    />
  );
}
