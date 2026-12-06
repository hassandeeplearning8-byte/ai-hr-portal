import { redirect } from "next/navigation";

import type { Metadata } from "next";

import { AdminDashboard } from "@/components/hr/admin-dashboard";
import { getSession } from "@/lib/auth-server";
import { checkIntegrationStatus, listCandidates, listJobs } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Admin Dashboard | AI-HR Portal",
  description: "Manage job openings, ranked candidates, Gemini AI scoring, Google Drive CVs, and shortlist controls.",
};

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ drive?: string; drive_error?: string }>;
}) {
  const session = await getSession();
  if (!session) {
    redirect("/login");
  }
  if (session.role !== "admin") {
    redirect("/apply");
  }

  const params = await searchParams;
  const [candidates, jobs, integrations] = await Promise.all([
    listCandidates(),
    listJobs({ includeClosed: true }),
    checkIntegrationStatus(),
  ]);

  let driveCallbackNotice: { type: "success" | "error"; message: string } | null = null;
  if (params.drive === "connected") {
    driveCallbackNotice = {
      type: "success",
      message: "Google Drive connected successfully! Candidate CVs will now upload to your folder.",
    };
  } else if (params.drive_error) {
    driveCallbackNotice = {
      type: "error",
      message: params.drive_error,
    };
  }

  return (
    <AdminDashboard
      initialCandidates={candidates}
      initialJobs={jobs}
      initialIntegrations={integrations}
      driveCallbackNotice={driveCallbackNotice}
    />
  );
}
