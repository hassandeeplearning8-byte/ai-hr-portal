import { redirect } from "next/navigation";

import type { Metadata } from "next";

import { CandidateApplyPortal } from "@/components/hr/candidate-apply-portal";
import { getSession } from "@/lib/auth-server";
import { listAppliedJobIdsByEmail, listJobs } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Open Positions & Apply | AI-HR Portal",
  description: "Browse open roles and submit your PDF CV.",
};

export default async function ApplyPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }

  const params = await searchParams;
  const [jobs, appliedJobIds] = await Promise.all([listJobs(), listAppliedJobIdsByEmail(session.email)]);

  return (
    <CandidateApplyPortal
      jobs={jobs}
      user={{ name: session.name, email: session.email }}
      initialAppliedJobIds={appliedJobIds}
      initialSelectedJobId={params.job}
    />
  );
}
