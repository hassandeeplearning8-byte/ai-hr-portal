import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { checkIntegrationStatus, listCandidates, listJobs } from "@/lib/db";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const [candidates, jobs, integrations] = await Promise.all([
      listCandidates(),
      listJobs({ includeClosed: true }),
      checkIntegrationStatus(),
    ]);

    return NextResponse.json({
      candidates,
      jobs,
      integrations,
    });
  } catch (error) {
    console.error("Failed to fetch candidates:", error);
    const message = error instanceof Error ? error.message : "Failed to fetch candidates.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
