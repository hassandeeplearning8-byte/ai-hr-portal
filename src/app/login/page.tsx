import { redirect } from "next/navigation";

import type { Metadata } from "next";

import { LoginPortal } from "@/components/hr/login-portal";
import { getSession } from "@/lib/auth-server";
import { type JobDescription, listJobs } from "@/lib/db";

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
  let jobs: JobDescription[] = [];
  let dbError = "";

  try {
    jobs = await listJobs();
  } catch (err) {
    console.error("Failed to load open jobs on /login:", err);
    dbError =
      err instanceof Error
        ? err.message
        : "Database connection failed. Check Vercel environment variables (use Supabase IPv4 pooler host).";
  }

  return <LoginPortal jobs={jobs} initialJobId={params.job} dbError={dbError} />;
}
