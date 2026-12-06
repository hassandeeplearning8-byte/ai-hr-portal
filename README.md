# AI-HR Portal

An AI-powered recruitment and resume-screening platform built by **Hassan Khalid** using **Next.js 16**, **TypeScript**, **Tailwind CSS**, **Supabase Postgres**, **Google Drive**, and **Google Gemini AI**.

## Features

- **Unified Careers & Login Portal (`/login` & `/`)**
  - Displays all active job openings fetched from Supabase.
  - Supports **Sign In** (single HR Admin account and registered applicants) and **Applicant Sign Up** (`role = 'applicant'` strictly enforced).
- **Applicant Portal (`/apply`)**
  - Allows subscribed applicants to browse open positions, upload PDF CVs, and submit applications with per-job duplicate prevention.
  - Automatically stores PDFs in Google Drive and evaluates resumes with Google Gemini.
- **HR Admin Dashboard (`/admin`)**
  - Full Job Openings management (create, edit, open/close, and delete roles).
  - Key recruitment stats (**Total Applicants**, **Top Matches 75+**, **Shortlisted**, **Pending & Avg Score**).
  - Ranked Candidates Table sorted highest-to-lowest `match_score`, with Google Drive **View CV** links, AI explanations, grounded extracted skills, and one-click **Shortlist / Reject** controls.
- **0–100 Weighted AI Scoring Rubric & HR Guardrails**
  - **Must-Have Skills (50 pts)** + **Relevant Experience (30 pts)** + **Bonus & Domain Fit (20 pts)** + 2-line reasoning.
  - Grounded extraction only, per-job duplicate prevention, bias-free evaluation, and human-in-the-loop final decisions.

## Environment Setup

Copy `.env.example` to `.env.local` and configure your private credentials (`.env.local` is gitignored and never committed):

```bash
cp .env.example .env.local
```

Required environment variables:
- `AUTH_EMAIL`, `AUTH_PASSWORD`, `AUTH_SECRET`
- `SUPABASE_DB_HOST`, `SUPABASE_DB_PORT`, `SUPABASE_DB_USER`, `SUPABASE_DB_PASSWORD`, `SUPABASE_DB_NAME`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_DRIVE_FOLDER_ID`, `GOOGLE_DRIVE_REFRESH_TOKEN`
- `GEMINI_API_KEY`, `GEMINI_MODEL`

## Run Locally

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Author

**Hassan Khalid** (`hassandeeplearning8@gmail.com`)
