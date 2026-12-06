import { redirect } from "next/navigation";

import type { Metadata } from "next";

import { LoginPortal } from "@/components/hr/login-portal";
import { getSession } from "@/lib/auth-server";
import { listJobs } from "@/lib/db";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Careers & Sign In | AI-HR Portal",
  description: "Explore open roles, subscribe as an applicant, or sign in to AI-HR Portal.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ job?: string }> }) {
  const session = await getSession();
  if (session) {
    redirect(session.role === "admin" ? "/admin" : "/apply");
  }

  const params = await searchParams;
  const jobs = await listJobs();
  return <LoginPortal jobs={jobs} initialJobId={params.job} />;
}
