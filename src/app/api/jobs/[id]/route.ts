import { NextResponse } from "next/server";

import { isAdminAuthenticated } from "@/lib/auth-server";
import { deleteJobDescriptionById, updateJobDescriptionById } from "@/lib/db";

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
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

    const job = await updateJobDescriptionById(id, {
      title: body.title,
      department: body.department,
      location: body.location,
      employment_type: body.employment_type,
      description: body.description,
      must_have_skills: Array.isArray(body.must_have_skills) ? body.must_have_skills.filter(Boolean) : undefined,
      nice_to_have_skills: Array.isArray(body.nice_to_have_skills)
        ? body.nice_to_have_skills.filter(Boolean)
        : undefined,
      is_active: body.is_active,
    });

    if (!job) {
      return NextResponse.json({ error: "Job opening not found." }, { status: 404 });
    }

    return NextResponse.json({ job });
  } catch (error) {
    console.error("Failed to update job:", error);
    return NextResponse.json({ error: "Failed to update job opening." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  if (!(await isAdminAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const deleted = await deleteJobDescriptionById(id);
    if (!deleted) {
      return NextResponse.json({ error: "Job opening not found." }, { status: 404 });
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Failed to delete job:", error);
    return NextResponse.json({ error: "Failed to delete job opening." }, { status: 500 });
  }
}
