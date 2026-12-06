import { getIntegrationSetting, type JobDescription } from "@/lib/db";

export interface GeminiEvaluationResult {
  must_have_score: number;
  experience_score: number;
  bonus_score: number;
  match_score: number;
  ai_summary: string;
  extracted_skills: string[];
  years_experience: string;
}

const EVALUATION_SCHEMA = {
  type: "OBJECT",
  properties: {
    must_have_score: {
      type: "INTEGER",
      description: "Score out of 50 for core must-have skills required by the job description.",
    },
    experience_score: {
      type: "INTEGER",
      description: "Score out of 30 for years of hands-on work and real projects matching the role.",
    },
    bonus_score: {
      type: "INTEGER",
      description: "Score out of 20 for nice-to-have skills, certifications, or domain fit.",
    },
    ai_summary: {
      type: "STRING",
      description: "A concise 2-line explanation answering 'Why this score?' based strictly on CV evidence.",
    },
    extracted_skills: {
      type: "ARRAY",
      items: { type: "STRING" },
      description: "Skills explicitly written in the CV. Never invent or assume skills.",
    },
    years_experience: {
      type: "STRING",
      description:
        "Years of experience explicitly written or directly calculable from dated roles in the CV, or 'Not specified'.",
    },
  },
  required: [
    "must_have_score",
    "experience_score",
    "bonus_score",
    "ai_summary",
    "extracted_skills",
    "years_experience",
  ],
};

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export async function evaluateCvWithGemini(params: {
  pdfBuffer: Buffer;
  job: JobDescription;
}): Promise<GeminiEvaluationResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || (await getIntegrationSetting("gemini_api_key"));
  if (!apiKey) {
    throw new Error("Gemini API key is not configured. Add GEMINI_API_KEY in .env.local or configure it in /admin.");
  }

  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const systemPrompt = [
    "You are an objective, ethical AI HR Screening Agent.",
    "Evaluate the attached PDF CV strictly against the provided Job Description using the weighted 0-100 rubric:",
    "1. Must-Have Skills (0-50 pts): Core tools/stack required by the Job Description.",
    "2. Relevant Experience (0-30 pts): Years of hands-on work and real projects matching the role.",
    "3. Bonus & Domain Fit (0-20 pts): Nice-to-have skills, certifications, or industry background.",
    "",
    "STRICT HR GUARDRAILS:",
    "- Grounded Extraction Only: Only list skills and years of experience explicitly written in the CV. Never assume or invent missing details. If years are not clear, output 'Not specified'.",
    "- Bias-Free Evaluation: Score strictly on skills, projects, and experience. Completely ignore name, age, gender, photo, ethnicity, location, or any personal demographic details.",
    "- Concise Reasoning: Output a crisp 2-line explanation in ai_summary explaining why the candidate earned this score.",
  ].join("\n");

  const jobPrompt = [
    `JOB TITLE: ${params.job.title}`,
    `DEPARTMENT: ${params.job.department}`,
    `JOB DESCRIPTION:\n${params.job.description}`,
    `MUST-HAVE SKILLS (50 pts): ${params.job.must_have_skills.join(", ") || "None specified"}`,
    `NICE-TO-HAVE / BONUS SKILLS (20 pts): ${params.job.nice_to_have_skills.join(", ") || "None specified"}`,
    "",
    "Analyze the attached PDF resume and return the structured JSON evaluation.",
  ].join("\n");

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: {
        parts: [{ text: systemPrompt }],
      },
      contents: [
        {
          role: "user",
          parts: [
            { text: jobPrompt },
            {
              inlineData: {
                mimeType: "application/pdf",
                data: params.pdfBuffer.toString("base64"),
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
        responseSchema: EVALUATION_SCHEMA,
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(45000),
  });

  const payload = (await res.json()) as {
    candidates?: Array<{
      content?: {
        parts?: Array<{ text?: string }>;
      };
    }>;
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(payload.error?.message ?? `Gemini API returned HTTP ${res.status}`);
  }

  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    throw new Error("Gemini API returned an empty evaluation response.");
  }

  const parsed = JSON.parse(rawText) as Partial<GeminiEvaluationResult>;
  const mustHaveScore = clampInt(Number(parsed.must_have_score ?? 0), 0, 50);
  const experienceScore = clampInt(Number(parsed.experience_score ?? 0), 0, 30);
  const bonusScore = clampInt(Number(parsed.bonus_score ?? 0), 0, 20);
  const matchScore = mustHaveScore + experienceScore + bonusScore;

  return {
    must_have_score: mustHaveScore,
    experience_score: experienceScore,
    bonus_score: bonusScore,
    match_score: matchScore,
    ai_summary: String(parsed.ai_summary ?? "Evaluated against job rubric.").trim(),
    extracted_skills: Array.isArray(parsed.extracted_skills)
      ? parsed.extracted_skills.map((s) => String(s).trim()).filter(Boolean)
      : [],
    years_experience: String(parsed.years_experience ?? "Not specified").trim(),
  };
}
