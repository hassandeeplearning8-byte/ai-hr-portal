<div align="center">

![AI-HR Portal Banner](./media/ai-hr-banner.jpg)

# AI-HR Portal

**End-to-End AI Recruitment, Resume Screening & Candidate Ranking Platform**

Built with **Next.js 16**, **TypeScript**, **Google Gemini AI**, **Google Drive**, and **Supabase Postgres**

[![Next.js](https://img.shields.io/badge/Next.js-16-000000?style=for-the-badge&logo=nextdotjs&logoColor=white)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Google Gemini](https://img.shields.io/badge/Google_Gemini-AI_Scoring-4285F4?style=for-the-badge&logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![Google Drive](https://img.shields.io/badge/Google_Drive-CV_Storage-34A853?style=for-the-badge&logo=googledrive&logoColor=white)](https://developers.google.com/drive)
[![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)](https://supabase.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg?style=for-the-badge)](./LICENSE)

</div>

---

## Overview

**AI-HR Portal** transforms manual resume screening into an objective, structured, and transparent hiring pipeline. Applicants browse open positions, register cleanly, and submit PDF resumes—while HR recruiters review ranked candidates scored **0–100** by Google Gemini against each role's weighted rubric, inspect the original PDF in Google Drive, and make final Shortlist / Reject decisions.

### Why Both Google Drive & Supabase?

| Service | Role in Architecture |
| :--- | :--- |
| **Google Drive** | Stores binary PDF resumes reliably and generates a shareable `cv_url` (`webViewLink`) for instant one-click HR preview. |
| **Supabase Postgres** | Stores users (`portal_users`), job openings (`job_descriptions`), candidate profiles, rubric sub-scores, AI reasoning, and `cv_url` for fast filtering, duplicate prevention, and score-ordered ranking. |

---

## System Architecture & Workflow

```mermaid
flowchart LR
  A["Applicant (/login & /apply)"] -->|"1. Sign Up / Sign In + Select Role + Upload PDF CV"| B["POST /api/apply"]
  B -->|"2. Duplicate Check (email + job_id)"| C[("Supabase Postgres")]
  B -->|"3. Weighted Rubric Prompt + PDF"| D["Google Gemini AI"]
  D -->|"4. 0-100 Breakdown + Grounded Skills + 2-Line Reasoning"| B
  B -->|"5. Multipart PDF Upload"| E["Google Drive Folder"]
  E -->|"6. fileId + cv_url"| B
  B -->|"7. Save Candidate Profile & Scores"| C
  F["HR Admin (/admin)"] -->|"8. Ranked Table, View CV & Shortlist/Reject"| C
  F -->|"9. Open PDF Resume"| E
```

---

## Interfaces Showcase

### 1. Careers & Applicant Portal (`/login` & `/apply`)

- **Browse All Openings Upfront:** Unauthenticated visitors immediately see every active job opening (title, department, location, employment type, description, and required skills) right on `/login`.
- **Applicant Subscription Only:** Applicants create an account via **Applicant Sign Up** (`role = 'applicant'` hardcoded and enforced at database level).
- **Strict Role Isolation:** Applicants can submit PDF CVs across multiple open positions (`/apply`), but can **never** access `/admin` or admin APIs.

![Candidate Portal Preview](./media/candidate-portal-preview.jpg)

---

### 2. HR Admin Recruitment Dashboard (`/admin`)

- **Single Admin Access:** Protected by signed `httpOnly` session cookies and a PostgreSQL partial unique index (`WHERE role = 'admin'`) allowing only one HR Admin account.
- **Job Openings Manager:** Add new roles, edit job descriptions and skill rubrics, open/close positions, or delete roles.
- **Live KPI Strip:** Tracks **Total Applicants**, **Top Matches (75+)**, **Shortlisted**, and **Pending & Average Score**.
- **Ranked Candidates Table & Mobile Cards:** Sorted from highest `match_score` to lowest, featuring `50 / 30 / 20` score breakdowns, Gemini's 2-line reasoning, grounded skill badges, **View CV** (opens Google Drive PDF), and one-click **Shortlist / Reject** buttons.

![Admin Dashboard Preview](./media/admin-dashboard-preview.jpg)

---

## Fair 0–100 Weighted Scoring Rubric

Instead of asking an LLM for an arbitrary score, Gemini evaluates every PDF CV using a strict structured JSON schema:

| Category | Weight | What the AI Agent Evaluates |
| :--- | :---: | :--- |
| **Must-Have Skills** | **50 pts** | Core tools, frameworks, and stack required by the selected Job Description |
| **Relevant Experience** | **30 pts** | Years of hands-on engineering work and real-world projects matching the role |
| **Bonus & Domain Fit** | **20 pts** | Nice-to-have skills, certifications, cloud tooling, or domain background |
| **AI Summary** | **2 lines** | Concise *"Why this score?"* explanation citing concrete CV evidence |

---

## HR Guardrails & Ethical AI Rules

1. **Grounded Extraction Only** — Lists only skills and years of experience explicitly written in the PDF resume; never invents or assumes missing credentials.
2. **Per-Job Duplicate Prevention** — Checks `LOWER(email)` + `job_id` and `drive_file_id` (enforced by unique PostgreSQL indexes) before uploading or calling Gemini.
3. **Bias-Free Evaluation** — System instructions explicitly exclude name, age, gender, photo, ethnicity, or personal demographics from scoring.
4. **Human-in-the-Loop** — AI screens and ranks candidates (`pending` status); a human recruiter always makes the final **Shortlist** or **Reject** decision.

---

## Database Schema & API Overview

```mermaid
erDiagram
  PORTAL_USERS ||--o{ CANDIDATES : submits
  JOB_DESCRIPTIONS ||--o{ CANDIDATES : receives

  PORTAL_USERS {
    uuid id PK
    text name
    text email UK
    text password_hash
    text role "admin (max 1) | applicant"
  }

  JOB_DESCRIPTIONS {
    uuid id PK
    text title
    text department
    text location
    text employment_type
    text description
    text[] must_have_skills
    text[] nice_to_have_skills
    boolean is_active
  }

  CANDIDATES {
    uuid id PK
    text name
    text email
    uuid job_id FK
    text drive_file_id UK
    text cv_url
    int match_score "0-100"
    int must_have_score "0-50"
    int experience_score "0-30"
    int bonus_score "0-20"
    text ai_summary
    text[] extracted_skills
    text years_experience
    text status "pending | shortlisted | rejected"
  }
```

| Endpoint | Access | Purpose |
| :--- | :--- | :--- |
| `POST /api/auth/login` | Public | Authenticates Admin or Applicant against `portal_users` and issues signed `httpOnly` cookie |
| `POST /api/auth/register` | Public | Registers new **Applicant** accounts only (`role = 'applicant'`) |
| `POST /api/auth/logout` | Authenticated | Clears session cookie |
| `GET /api/jobs` | Public / Admin | Lists active job openings (or all openings for Admin) |
| `POST / PUT / DELETE /api/jobs` | Admin Only | Creates, edits, toggles, or deletes job openings |
| `POST /api/apply` | Authenticated | Validates PDF, prevents duplicates, scores with Gemini, uploads to Drive, saves to Supabase |
| `GET /api/candidates` | Admin Only | Returns ranked candidates, jobs, and live integration status |
| `PATCH /api/candidates/[id]` | Admin Only | Updates candidate status (`pending`, `shortlisted`, `rejected`) |
| `GET /api/google-drive/auth` | Admin Only | Starts Google Drive OAuth flow |
| `POST /api/settings` | Admin Only | Saves Gemini / Drive configuration securely in `integration_settings` |

---

## Quick Start

### 1. Clone & Install

```bash
git clone https://github.com/hassandeeplearning8-byte/ai-hr-portal.git
cd ai-hr-portal
npm install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` (`.env.local` is gitignored so your API keys stay strictly local):

```bash
cp .env.example .env.local
```

Fill in your credentials in `.env.local`:

```env
AUTH_EMAIL="your-admin-email@company.com"
AUTH_PASSWORD="your-strong-password"

# Supabase Postgres
SUPABASE_DB_HOST="db.<project-ref>.supabase.co"
SUPABASE_DB_PORT="5432"
SUPABASE_DB_USER="postgres"
SUPABASE_DB_PASSWORD="your-supabase-db-password"
SUPABASE_DB_NAME="postgres"

# Google Drive OAuth
GOOGLE_CLIENT_ID="your-google-oauth-client-id"
GOOGLE_CLIENT_SECRET="your-google-oauth-client-secret"
GOOGLE_DRIVE_FOLDER_ID="your-target-drive-folder-id"
GOOGLE_DRIVE_REFRESH_TOKEN="your-refresh-token"

# Google Gemini AI
GEMINI_API_KEY="your-gemini-api-key"
GEMINI_MODEL="gemini-3.5-flash-lite"
```

### 3. Run Development Server

```bash
npm run dev
```

Tables (`portal_users`, `job_descriptions`, `candidates`, `integration_settings`) and the single admin account are initialized automatically on first run. Open [http://localhost:3000](http://localhost:3000) to explore!

---

## Author & License

**Hassan Khalid** — [hassandeeplearning8@gmail.com](mailto:hassandeeplearning8@gmail.com)

Licensed under the [MIT License](./LICENSE).
