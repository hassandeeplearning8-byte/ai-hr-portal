import { NextResponse } from "next/server";

import { getSession } from "@/lib/auth-server";
import {
  checkIntegrationStatus,
  createCandidate,
  findDuplicateCandidate,
  getActiveJobDescription,
  getJobById,
} from "@/lib/db";
import { evaluateCvWithGemini } from "@/lib/gemini-hr";
import { uploadCvToGoogleDrive } from "@/lib/google-drive";

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10 MB

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: "Please sign in or subscribe as an applicant to apply." }, { status: 401 });
    }

    const formData = await request.formData();
    const name = String(formData.get("name") || session.name || "").trim();
    const email = String(formData.get("email") || session.email || "")
      .trim()
      .toLowerCase();
    const jobIdParam = String(formData.get("jobId") || "").trim();
    const file = formData.get("cv");

    if (!name || name.length < 2) {
      return NextResponse.json({ error: "Please enter your full name." }, { status: 400 });
    }

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
    }

    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: "Please upload your CV as a PDF file." }, { status: 400 });
    }

    const isPdf = file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      return NextResponse.json({ error: "Only PDF files are accepted for CV uploads." }, { status: 400 });
    }

    if (file.size > MAX_PDF_BYTES) {
      return NextResponse.json({ error: "PDF file size must be 10 MB or smaller." }, { status: 400 });
    }

    const job = jobIdParam ? await getJobById(jobIdParam) : await getActiveJobDescription();
    if (!job?.is_active) {
      return NextResponse.json({ error: "This job opening is no longer accepting applications." }, { status: 404 });
    }

    // Guardrail: Duplicate Prevention per (email, job) before calling Drive or Gemini
    const existing = await findDuplicateCandidate(email, job.id);
    if (existing) {
      return NextResponse.json(
        {
          error: `You have already applied for ${job.title} with this email. Duplicate entries are prevented.`,
        },
        { status: 409 },
      );
    }

    const status = await checkIntegrationStatus();
    if (!status.supabaseConnected || !status.googleDriveConnected || !status.geminiConfigured) {
      return NextResponse.json(
        {
          error: "Our application service is temporarily unavailable. Please try again shortly.",
        },
        { status: 503 },
      );
    }

    const pdfBuffer = Buffer.from(await file.arrayBuffer());

    // Step 1: Gauge candidate CV against the selected Job Description using Google Gemini
    const evaluation = await evaluateCvWithGemini({ pdfBuffer, job });

    // Step 2: Upload PDF CV to Google Drive folder
    const driveResult = await uploadCvToGoogleDrive({
      fileBuffer: pdfBuffer,
      fileName: file.name,
      candidateName: name,
      candidateEmail: email,
    });

    // Guardrail: Double check Drive file_id uniqueness before insert
    const duplicateFile = await findDuplicateCandidate(email, job.id, driveResult.fileId);
    if (duplicateFile) {
      return NextResponse.json({ error: "This candidate or CV file has already been recorded." }, { status: 409 });
    }

    // Step 3: Save candidate profile + Drive CV link + AI score breakdown to Supabase
    const candidate = await createCandidate({
      name,
      email,
      job_id: job.id,
      applicant_user_id: session.role === "applicant" ? session.sub : null,
      drive_file_id: driveResult.fileId,
      cv_url: driveResult.cvUrl,
      cv_filename: driveResult.fileName,
      match_score: evaluation.match_score,
      must_have_score: evaluation.must_have_score,
      experience_score: evaluation.experience_score,
      bonus_score: evaluation.bonus_score,
      ai_summary: evaluation.ai_summary,
      extracted_skills: evaluation.extracted_skills,
      years_experience: evaluation.years_experience,
    });

    return NextResponse.json(
      {
        success: true,
        candidate: {
          id: candidate.id,
          name: candidate.name,
          email: candidate.email,
          job_id: job.id,
          job_title: job.title,
          cv_filename: candidate.cv_filename,
        },
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Application submission error:", error);
    const message = error instanceof Error ? error.message : "Failed to process application.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
