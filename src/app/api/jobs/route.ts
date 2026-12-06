import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { createJobDescription, listJobs } from "@/lib/db";

export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const includeClosed = url.searchParams.get("all") === "true" && (await isAdminAuthenticated());
    const jobs = await listJobs({ includeClosed });
    return NextResponse.json({ jobs });
  } catch (error) {
    console.error("Failed to list jobs:", error);
    return NextResponse.json({ error: "Failed to fetch job openings." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      department?: string;
      location?: string;
      employment_type?: string;
      description?: string;
      must_have_skills?: string[];
      nice_to_have_skills?: string[];
      is_active?: boolean;
    };

    if (!body.title?.trim() || !body.description?.trim()) {
      return NextResponse.json({ error: "Job title and description are required." }, { status: 400 });
    }

    const job = await createJobDescription({
      title: body.title,
      department: body.department ?? "Engineering",
      location: body.location ?? "Remote",
      employment_type: body.employment_type ?? "Full-time",
      description: body.description,
      must_have_skills: Array.isArray(body.must_have_skills) ? body.must_have_skills.filter(Boolean) : [],
      nice_to_have_skills: Array.isArray(body.nice_to_have_skills) ? body.nice_to_have_skills.filter(Boolean) : [],
      is_active: body.is_active ?? true,
    });

    return NextResponse.json({ job }, { status: 201 });
  } catch (error) {
    console.error("Failed to create job:", error);
    return NextResponse.json({ error: "Failed to create job opening." }, { status: 500 });
  }
}
