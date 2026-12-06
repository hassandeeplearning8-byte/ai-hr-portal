import { Pool, type PoolConfig } from "pg";

import type { UserRole } from "@/lib/auth";
import { hashPassword } from "@/lib/passwords";
import { SUPABASE_ROOT_2021_CA_PEM } from "@/lib/supabase-ca";

import fs from "node:fs";
import tls, { type ConnectionOptions } from "node:tls";

export type CandidateStatus = "pending" | "shortlisted" | "rejected";

export interface PortalUser {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: UserRole;
  created_at: string;
}

export interface JobDescription {
  id: string;
  title: string;
  department: string;
  location: string;
  employment_type: string;
  description: string;
  must_have_skills: string[];
  nice_to_have_skills: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CandidateRecord {
  id: string;
  name: string;
  email: string;
  job_id: string | null;
  job_title?: string | null;
  applicant_user_id?: string | null;
  drive_file_id: string | null;
  cv_url: string;
  cv_filename: string;
  match_score: number;
  must_have_score: number;
  experience_score: number;
  bonus_score: number;
  ai_summary: string;
  extracted_skills: string[];
  years_experience: string;
  status: CandidateStatus;
  created_at: string;
  updated_at: string;
}

const DEFAULT_JOB = {
  title: "Senior Full-Stack Engineer",
  department: "Engineering",
  location: "Remote / Hybrid",
  employment_type: "Full-time",
  description:
    "We are looking for a Senior Full-Stack Engineer to design, build, and scale our web platform. You will architect modern React and Next.js frontends, build resilient Node.js/TypeScript APIs, manage PostgreSQL databases, and collaborate closely with product and AI teams to ship customer-facing features.",
  must_have_skills: ["React", "Next.js", "TypeScript", "Node.js", "PostgreSQL"],
  nice_to_have_skills: ["Tailwind CSS", "Supabase", "Docker", "Google Cloud", "AI/LLM Integration"],
};

const globalForPg = globalThis as unknown as {
  __hrPgPool?: Pool;
  __hrSchemaReady?: Promise<void>;
};

function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function parseCaCertificate(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (trimmed.includes("-----BEGIN CERTIFICATE-----")) {
    return trimmed.replace(/\\n/g, "\n");
  }

  // Allow base64-encoded PEM certificate in environment variables (e.g. SUPABASE_DB_CA_CERT)
  if (/^[A-Za-z0-9+/=\r\n]+$/.test(trimmed) && trimmed.length > 64) {
    try {
      const decoded = Buffer.from(trimmed.replace(/\s+/g, ""), "base64").toString("utf8").trim();
      if (decoded.includes("-----BEGIN CERTIFICATE-----")) {
        return decoded;
      }
    } catch {
      // Ignore malformed base64 and fall through to path check
    }
  }

  if (fs.existsSync(trimmed)) {
    try {
      const fileContents = fs.readFileSync(trimmed, "utf8").trim();
      if (fileContents.includes("-----BEGIN CERTIFICATE-----")) {
        return fileContents;
      }
    } catch {
      return null;
    }
  }

  return null;
}

function buildTrustedCaBundle(extraInputs: Array<string | null | undefined> = []): string[] {
  const certs = new Set<string>([...tls.rootCertificates, SUPABASE_ROOT_2021_CA_PEM]);
  const envCandidates = [process.env.SUPABASE_DB_CA_CERT, process.env.PGSSLROOTCERT, ...extraInputs];

  for (const candidate of envCandidates) {
    if (!candidate) continue;
    const parsed = parseCaCertificate(candidate);
    if (parsed) {
      certs.add(parsed);
    }
  }

  return Array.from(certs);
}

function isLocalHostname(host: string): boolean {
  const normalized = host.trim().toLowerCase();
  return normalized === "localhost" || normalized === "127.0.0.1" || normalized === "::1";
}

function buildSslConfig(
  host: string,
  sslMode?: string | null,
  extraRootCert?: string | null,
): ConnectionOptions | boolean {
  const normalizedMode = (sslMode ?? process.env.PGSSLMODE ?? "").trim().toLowerCase();
  if (isLocalHostname(host) && normalizedMode === "disable") {
    return false;
  }

  return {
    rejectUnauthorized: true,
    ca: buildTrustedCaBundle([extraRootCert]),
    servername: host || undefined,
  };
}

function buildPoolConfigFromConnectionString(connectionString: string): PoolConfig {
  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error("Database connection string (DATABASE_URL / POSTGRES_URL) is not a valid URL.");
  }

  const host = safeDecodeURIComponent(parsed.hostname.replace(/^\[(.+)\]$/, "$1")).trim();
  if (!host) {
    throw new Error("Database connection string is missing a hostname.");
  }

  const parsedPort = parsed.port ? Number(parsed.port) : 5432;
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 5432;
  const user = safeDecodeURIComponent(parsed.username) || process.env.SUPABASE_DB_USER?.trim() || "postgres";
  const password = parsed.password ? safeDecodeURIComponent(parsed.password) : (process.env.SUPABASE_DB_PASSWORD ?? "");
  const pathnameDb = safeDecodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
  const database = pathnameDb || process.env.SUPABASE_DB_NAME?.trim() || "postgres";
  const sslMode = parsed.searchParams.get("sslmode");
  const sslRootCert = parsed.searchParams.get("sslrootcert");
  const applicationName = parsed.searchParams.get("application_name")?.trim() || undefined;
  const options = parsed.searchParams.get("options")?.trim() || undefined;

  // Build explicit PoolConfig without forwarding `connectionString` so `pg-connection-string`
  // query parameters (e.g. `?sslmode=require` or `?pgbouncer=true`) cannot overwrite our
  // verified `ssl` CA bundle or trigger weak/conflicting SSL defaults.
  return {
    host,
    port,
    user,
    password,
    database,
    application_name: applicationName,
    options,
    ssl: buildSslConfig(host, sslMode, sslRootCert),
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 20000,
  };
}

function getPool(): Pool {
  if (!globalForPg.__hrPgPool) {
    const connectionString = process.env.DATABASE_URL?.trim() || process.env.POSTGRES_URL?.trim();
    if (connectionString) {
      globalForPg.__hrPgPool = new Pool(buildPoolConfigFromConnectionString(connectionString));
      return globalForPg.__hrPgPool;
    }

    const host = process.env.SUPABASE_DB_HOST?.trim() ?? "";
    const port = Number(process.env.SUPABASE_DB_PORT ?? "5432");
    const user = process.env.SUPABASE_DB_USER?.trim() ?? "postgres";
    const password = process.env.SUPABASE_DB_PASSWORD ?? "";
    const database = process.env.SUPABASE_DB_NAME?.trim() ?? "postgres";

    if (!host || !password) {
      throw new Error(
        "Supabase database credentials (DATABASE_URL or SUPABASE_DB_HOST / SUPABASE_DB_PASSWORD) are not configured.",
      );
    }

    globalForPg.__hrPgPool = new Pool({
      host,
      port,
      user,
      password,
      database,
      ssl: buildSslConfig(host),
      max: 5,
      connectionTimeoutMillis: 10000,
      idleTimeoutMillis: 20000,
    });
  }
  return globalForPg.__hrPgPool;
}

export async function ensureSchema(): Promise<void> {
  globalForPg.__hrSchemaReady ??= (async () => {
    const pool = getPool();
    const schemaCheck = await pool.query<{ ready: boolean }>(`
      SELECT (
        to_regclass('public.portal_users') IS NOT NULL AND
        to_regclass('public.job_descriptions') IS NOT NULL AND
        to_regclass('public.candidates') IS NOT NULL AND
        to_regclass('public.integration_settings') IS NOT NULL
      ) AS ready
    `);

    if (!schemaCheck.rows[0]?.ready) {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS portal_users (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          password_hash TEXT NOT NULL,
          role TEXT NOT NULL CHECK (role IN ('admin', 'applicant')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        CREATE UNIQUE INDEX IF NOT EXISTS portal_users_email_lower_idx ON portal_users (LOWER(email));
        CREATE UNIQUE INDEX IF NOT EXISTS portal_users_single_admin_idx ON portal_users ((role)) WHERE role = 'admin';

        CREATE TABLE IF NOT EXISTS job_descriptions (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          title TEXT NOT NULL,
          department TEXT NOT NULL DEFAULT 'Engineering',
          location TEXT NOT NULL DEFAULT 'Remote',
          employment_type TEXT NOT NULL DEFAULT 'Full-time',
          description TEXT NOT NULL,
          must_have_skills TEXT[] NOT NULL DEFAULT '{}',
          nice_to_have_skills TEXT[] NOT NULL DEFAULT '{}',
          is_active BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        ALTER TABLE job_descriptions ADD COLUMN IF NOT EXISTS location TEXT NOT NULL DEFAULT 'Remote';
        ALTER TABLE job_descriptions ADD COLUMN IF NOT EXISTS employment_type TEXT NOT NULL DEFAULT 'Full-time';

        CREATE TABLE IF NOT EXISTS candidates (
          id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
          name TEXT NOT NULL,
          email TEXT NOT NULL,
          job_id UUID REFERENCES job_descriptions(id) ON DELETE SET NULL,
          applicant_user_id UUID REFERENCES portal_users(id) ON DELETE SET NULL,
          drive_file_id TEXT UNIQUE,
          cv_url TEXT NOT NULL,
          cv_filename TEXT NOT NULL,
          match_score INTEGER NOT NULL CHECK (match_score >= 0 AND match_score <= 100),
          must_have_score INTEGER NOT NULL DEFAULT 0 CHECK (must_have_score >= 0 AND must_have_score <= 50),
          experience_score INTEGER NOT NULL DEFAULT 0 CHECK (experience_score >= 0 AND experience_score <= 30),
          bonus_score INTEGER NOT NULL DEFAULT 0 CHECK (bonus_score >= 0 AND bonus_score <= 20),
          ai_summary TEXT NOT NULL,
          extracted_skills TEXT[] NOT NULL DEFAULT '{}',
          years_experience TEXT NOT NULL DEFAULT 'Not specified',
          status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'shortlisted', 'rejected')),
          created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );

        ALTER TABLE candidates ADD COLUMN IF NOT EXISTS applicant_user_id UUID REFERENCES portal_users(id) ON DELETE SET NULL;
        DROP INDEX IF EXISTS candidates_email_lower_idx;
        CREATE UNIQUE INDEX IF NOT EXISTS candidates_email_job_unique_idx
          ON candidates (LOWER(email), job_id)
          WHERE job_id IS NOT NULL;
        CREATE INDEX IF NOT EXISTS candidates_score_idx ON candidates (match_score DESC, created_at DESC);

        CREATE TABLE IF NOT EXISTS integration_settings (
          key TEXT PRIMARY KEY,
          value TEXT NOT NULL,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
        );
      `);
    }

    // Seed exactly ONE admin user in Supabase if not already present
    const existingAdmin = await pool.query("SELECT id FROM portal_users WHERE role = 'admin' LIMIT 1");
    if (existingAdmin.rowCount === 0) {
      const adminEmail = (process.env.AUTH_EMAIL ?? "").trim().toLowerCase();
      const adminPassword = process.env.AUTH_PASSWORD ?? "";
      if (adminEmail && adminPassword) {
        const passwordHash = hashPassword(adminPassword);
        await pool.query(
          `INSERT INTO portal_users (name, email, password_hash, role)
           VALUES ($1, $2, $3, 'admin')
           ON CONFLICT DO NOTHING`,
          ["HR Admin", adminEmail, passwordHash],
        );
      }
    }

    const existingJobs = await pool.query("SELECT id FROM job_descriptions LIMIT 1");
    if (existingJobs.rowCount === 0) {
      await pool.query(
        `INSERT INTO job_descriptions (title, department, location, employment_type, description, must_have_skills, nice_to_have_skills, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true)`,
        [
          DEFAULT_JOB.title,
          DEFAULT_JOB.department,
          DEFAULT_JOB.location,
          DEFAULT_JOB.employment_type,
          DEFAULT_JOB.description,
          DEFAULT_JOB.must_have_skills,
          DEFAULT_JOB.nice_to_have_skills,
        ],
      );
    }
  })().catch((err) => {
    globalForPg.__hrSchemaReady = undefined;
    throw err;
  });
  return globalForPg.__hrSchemaReady;
}

export async function findPortalUserByEmail(email: string): Promise<PortalUser | null> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<PortalUser>("SELECT * FROM portal_users WHERE LOWER(email) = LOWER($1) LIMIT 1", [
    email.trim(),
  ]);
  return res.rows[0] ?? null;
}

export async function createApplicantUser(input: {
  name: string;
  email: string;
  password: string;
}): Promise<PortalUser> {
  await ensureSchema();
  const pool = getPool();
  const passwordHash = hashPassword(input.password);
  // Role is strictly hardcoded to 'applicant' — admin can never register via sign-up
  const res = await pool.query<PortalUser>(
    `INSERT INTO portal_users (name, email, password_hash, role)
     VALUES ($1, $2, $3, 'applicant')
     RETURNING *`,
    [input.name.trim(), input.email.trim().toLowerCase(), passwordHash],
  );
  return res.rows[0];
}

export async function listJobs(options?: { includeClosed?: boolean }): Promise<JobDescription[]> {
  await ensureSchema();
  const pool = getPool();
  if (options?.includeClosed) {
    const res = await pool.query<JobDescription>(
      "SELECT * FROM job_descriptions ORDER BY is_active DESC, created_at DESC",
    );
    return res.rows;
  }
  const res = await pool.query<JobDescription>(
    "SELECT * FROM job_descriptions WHERE is_active = true ORDER BY created_at DESC",
  );
  return res.rows;
}

export async function getJobById(id: string): Promise<JobDescription | null> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<JobDescription>("SELECT * FROM job_descriptions WHERE id = $1 LIMIT 1", [id]);
  return res.rows[0] ?? null;
}

export async function getActiveJobDescription(): Promise<JobDescription> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<JobDescription>(
    "SELECT * FROM job_descriptions WHERE is_active = true ORDER BY updated_at DESC LIMIT 1",
  );
  if (res.rows[0]) return res.rows[0];

  const fallback = await pool.query<JobDescription>("SELECT * FROM job_descriptions ORDER BY updated_at DESC LIMIT 1");
  return fallback.rows[0];
}

export async function createJobDescription(input: {
  title: string;
  department: string;
  location: string;
  employment_type: string;
  description: string;
  must_have_skills: string[];
  nice_to_have_skills: string[];
  is_active?: boolean;
}): Promise<JobDescription> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<JobDescription>(
    `INSERT INTO job_descriptions (
       title, department, location, employment_type, description,
       must_have_skills, nice_to_have_skills, is_active
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [
      input.title.trim(),
      input.department.trim() || "Engineering",
      input.location.trim() || "Remote",
      input.employment_type.trim() || "Full-time",
      input.description.trim(),
      input.must_have_skills,
      input.nice_to_have_skills,
      input.is_active ?? true,
    ],
  );
  return res.rows[0];
}

export async function updateJobDescriptionById(
  id: string,
  input: {
    title?: string;
    department?: string;
    location?: string;
    employment_type?: string;
    description?: string;
    must_have_skills?: string[];
    nice_to_have_skills?: string[];
    is_active?: boolean;
  },
): Promise<JobDescription | null> {
  await ensureSchema();
  const pool = getPool();
  const current = await getJobById(id);
  if (!current) return null;

  const res = await pool.query<JobDescription>(
    `UPDATE job_descriptions
     SET title = $1,
         department = $2,
         location = $3,
         employment_type = $4,
         description = $5,
         must_have_skills = $6,
         nice_to_have_skills = $7,
         is_active = $8,
         updated_at = now()
     WHERE id = $9
     RETURNING *`,
    [
      input.title !== undefined ? input.title.trim() : current.title,
      input.department !== undefined ? input.department.trim() || "Engineering" : current.department,
      input.location !== undefined ? input.location.trim() || "Remote" : current.location,
      input.employment_type !== undefined ? input.employment_type.trim() || "Full-time" : current.employment_type,
      input.description !== undefined ? input.description.trim() : current.description,
      input.must_have_skills ?? current.must_have_skills,
      input.nice_to_have_skills ?? current.nice_to_have_skills,
      input.is_active ?? current.is_active,
      id,
    ],
  );
  return res.rows[0] ?? null;
}

export async function deleteJobDescriptionById(id: string): Promise<boolean> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query("DELETE FROM job_descriptions WHERE id = $1", [id]);
  return (res.rowCount ?? 0) > 0;
}

export async function updateActiveJobDescription(input: {
  title: string;
  department: string;
  description: string;
  must_have_skills: string[];
  nice_to_have_skills: string[];
}): Promise<JobDescription> {
  const active = await getActiveJobDescription();
  const updated = await updateJobDescriptionById(active.id, input);
  return updated ?? active;
}

export async function listCandidates(): Promise<CandidateRecord[]> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<CandidateRecord>(
    `SELECT c.*, j.title AS job_title
     FROM candidates c
     LEFT JOIN job_descriptions j ON c.job_id = j.id
     ORDER BY c.match_score DESC, c.created_at DESC`,
  );
  return res.rows;
}

export async function listAppliedJobIdsByEmail(email: string): Promise<string[]> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<{ job_id: string }>(
    "SELECT job_id FROM candidates WHERE LOWER(email) = LOWER($1) AND job_id IS NOT NULL",
    [email.trim()],
  );
  return res.rows.map((r) => r.job_id);
}

export async function findDuplicateCandidate(
  email: string,
  jobId: string,
  driveFileId?: string,
): Promise<CandidateRecord | null> {
  await ensureSchema();
  const pool = getPool();
  if (driveFileId) {
    const res = await pool.query<CandidateRecord>(
      "SELECT * FROM candidates WHERE (LOWER(email) = LOWER($1) AND job_id = $2) OR drive_file_id = $3 LIMIT 1",
      [email.trim(), jobId, driveFileId],
    );
    return res.rows[0] ?? null;
  }
  const res = await pool.query<CandidateRecord>(
    "SELECT * FROM candidates WHERE LOWER(email) = LOWER($1) AND job_id = $2 LIMIT 1",
    [email.trim(), jobId],
  );
  return res.rows[0] ?? null;
}

export async function createCandidate(input: {
  name: string;
  email: string;
  job_id: string | null;
  applicant_user_id?: string | null;
  drive_file_id: string | null;
  cv_url: string;
  cv_filename: string;
  match_score: number;
  must_have_score: number;
  experience_score: number;
  bonus_score: number;
  ai_summary: string;
  extracted_skills: string[];
  years_experience: string;
}): Promise<CandidateRecord> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<CandidateRecord>(
    `INSERT INTO candidates (
       name, email, job_id, applicant_user_id, drive_file_id, cv_url, cv_filename,
       match_score, must_have_score, experience_score, bonus_score,
       ai_summary, extracted_skills, years_experience, status
     ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, 'pending')
     RETURNING *`,
    [
      input.name.trim(),
      input.email.trim().toLowerCase(),
      input.job_id,
      input.applicant_user_id ?? null,
      input.drive_file_id,
      input.cv_url,
      input.cv_filename,
      input.match_score,
      input.must_have_score,
      input.experience_score,
      input.bonus_score,
      input.ai_summary,
      input.extracted_skills,
      input.years_experience,
    ],
  );
  return res.rows[0];
}

export async function updateCandidateStatus(id: string, status: CandidateStatus): Promise<CandidateRecord | null> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<CandidateRecord>(
    `UPDATE candidates
     SET status = $1, updated_at = now()
     WHERE id = $2
     RETURNING *`,
    [status, id],
  );
  return res.rows[0] ?? null;
}

export async function getIntegrationSetting(key: string): Promise<string | null> {
  await ensureSchema();
  const pool = getPool();
  const res = await pool.query<{ value: string }>("SELECT value FROM integration_settings WHERE key = $1 LIMIT 1", [
    key,
  ]);
  return res.rows[0]?.value ?? null;
}

export async function setIntegrationSetting(key: string, value: string): Promise<void> {
  await ensureSchema();
  const pool = getPool();
  await pool.query(
    `INSERT INTO integration_settings (key, value, updated_at)
     VALUES ($1, $2, now())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
    [key, value],
  );
}

export async function checkIntegrationStatus() {
  let supabaseConnected = false;
  let driveToken = Boolean(process.env.GOOGLE_DRIVE_REFRESH_TOKEN?.trim());
  let geminiKey = Boolean(process.env.GEMINI_API_KEY?.trim());

  try {
    await ensureSchema();
    supabaseConnected = true;
    if (!driveToken) {
      driveToken = Boolean(await getIntegrationSetting("google_drive_refresh_token"));
    }
    if (!geminiKey) {
      geminiKey = Boolean(await getIntegrationSetting("gemini_api_key"));
    }
  } catch {
    supabaseConnected = false;
  }

  return {
    supabaseConnected,
    googleDriveConnected: driveToken,
    geminiConfigured: geminiKey,
    driveFolderId: process.env.GOOGLE_DRIVE_FOLDER_ID ?? "",
  };
}
