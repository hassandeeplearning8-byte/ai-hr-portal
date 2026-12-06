import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { type CandidateStatus, updateCandidateStatus } from "@/lib/db";

const ALLOWED_STATUSES = new Set<CandidateStatus>(["pending", "shortlisted", "rejected"]);

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as { status?: CandidateStatus };

    if (!body.status || !ALLOWED_STATUSES.has(body.status)) {
      return NextResponse.json({ error: "Invalid candidate status." }, { status: 400 });
    }

    const updated = await updateCandidateStatus(id, body.status);
    if (!updated) {
      return NextResponse.json({ error: "Candidate not found." }, { status: 404 });
    }

    return NextResponse.json({ candidate: updated });
  } catch (error) {
    console.error("Failed to update candidate status:", error);
    const message = error instanceof Error ? error.message : "Failed to update candidate status.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
