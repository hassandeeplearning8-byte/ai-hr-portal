import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { getActiveJobDescription, updateActiveJobDescription } from "@/lib/db";

export async function GET() {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const job = await getActiveJobDescription();
    return NextResponse.json({ job });
  } catch (error) {
    console.error("Failed to fetch job description:", error);
    return NextResponse.json({ error: "Failed to fetch job description." }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      title?: string;
      department?: string;
      description?: string;
      must_have_skills?: string[];
      nice_to_have_skills?: string[];
    };

    if (!body.title?.trim() || !body.description?.trim()) {
      return NextResponse.json({ error: "Job title and description are required." }, { status: 400 });
    }

    const job = await updateActiveJobDescription({
      title: body.title,
      department: body.department ?? "Engineering",
      description: body.description,
      must_have_skills: Array.isArray(body.must_have_skills) ? body.must_have_skills.filter(Boolean) : [],
      nice_to_have_skills: Array.isArray(body.nice_to_have_skills) ? body.nice_to_have_skills.filter(Boolean) : [],
    });

    return NextResponse.json({ job });
  } catch (error) {
    console.error("Failed to update job description:", error);
    return NextResponse.json({ error: "Failed to update job description." }, { status: 500 });
  }
}
