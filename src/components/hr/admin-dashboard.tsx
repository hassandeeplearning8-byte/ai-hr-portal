"use client";

import { useEffect, useMemo, useState } from "react";

import Link from "next/link";

import { format } from "date-fns";
import {
  AlertTriangle,
  ArrowUpRight,
  Award,
  Briefcase,
  Check,
  Clock,
  ExternalLink,
  FileText,
  KeyRound,
  Loader2,
  MapPin,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import type { CandidateRecord, CandidateStatus, JobDescription } from "@/lib/db";

interface IntegrationStatus {
  supabaseConnected: boolean;
  googleDriveConnected: boolean;
  geminiConfigured: boolean;
  driveFolderId: string;
}

interface AdminDashboardProps {
  initialCandidates: CandidateRecord[];
  initialJobs: JobDescription[];
  initialIntegrations: IntegrationStatus;
  driveCallbackNotice?: {
    type: "success" | "error";
    message: string;
  } | null;
}

function getScoreBadgeClasses(score: number): string {
  if (score >= 75) {
    return "border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300";
  }
  if (score >= 50) {
    return "border-amber-500/30 bg-amber-500/15 text-amber-700 dark:text-amber-300";
  }
  return "border-rose-500/30 bg-rose-500/15 text-rose-700 dark:text-rose-300";
}

function getStatusBadgeVariant(status: CandidateStatus): "default" | "secondary" | "destructive" | "outline" {
  if (status === "shortlisted") return "default";
  if (status === "rejected") return "destructive";
  return "secondary";
}

export function AdminDashboard({
  initialCandidates,
  initialJobs,
  initialIntegrations,
  driveCallbackNotice,
}: AdminDashboardProps) {
  const [candidates, setCandidates] = useState<CandidateRecord[]>(initialCandidates);
  const [jobs, setJobs] = useState<JobDescription[]>(initialJobs);
  const [integrations, setIntegrations] = useState<IntegrationStatus>(initialIntegrations);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | CandidateStatus>("all");
  const [jobFilter, setJobFilter] = useState<string>("all");
  const [refreshing, setRefreshing] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Job Create / Edit modal state
  const [jobDialogOpen, setJobDialogOpen] = useState(false);
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [jobTitle, setJobTitle] = useState("");
  const [jobDepartment, setJobDepartment] = useState("Engineering");
  const [jobLocation, setJobLocation] = useState("Remote");
  const [jobType, setJobType] = useState("Full-time");
  const [jobDescription, setJobDescription] = useState("");
  const [mustHaveInput, setMustHaveInput] = useState("");
  const [niceToHaveInput, setNiceToHaveInput] = useState("");
  const [savingJob, setSavingJob] = useState(false);
  const [togglingJobId, setTogglingJobId] = useState<string | null>(null);

  // Integrations modal state
  const [integrationsDialogOpen, setIntegrationsDialogOpen] = useState(false);
  const [geminiApiKeyInput, setGeminiApiKeyInput] = useState("");
  const [driveRefreshTokenInput, setDriveRefreshTokenInput] = useState("");
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [origin, setOrigin] = useState("http://localhost:3000");

  useEffect(() => {
    setOrigin(window.location.origin);
    if (driveCallbackNotice) {
      if (driveCallbackNotice.type === "success") {
        toast.success(driveCallbackNotice.message);
      } else {
        toast.error(driveCallbackNotice.message);
      }
    }
  }, [driveCallbackNotice]);

  const openNewJobModal = () => {
    setEditingJobId(null);
    setJobTitle("");
    setJobDepartment("Engineering");
    setJobLocation("Remote");
    setJobType("Full-time");
    setJobDescription("");
    setMustHaveInput("");
    setNiceToHaveInput("");
    setJobDialogOpen(true);
  };

  const openEditJobModal = (job: JobDescription) => {
    setEditingJobId(job.id);
    setJobTitle(job.title);
    setJobDepartment(job.department);
    setJobLocation(job.location);
    setJobType(job.employment_type);
    setJobDescription(job.description);
    setMustHaveInput(job.must_have_skills.join(", "));
    setNiceToHaveInput(job.nice_to_have_skills.join(", "));
    setJobDialogOpen(true);
  };

  const refreshData = async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/candidates", { cache: "no-store" });
      const data = (await res.json()) as {
        candidates?: CandidateRecord[];
        jobs?: JobDescription[];
        integrations?: IntegrationStatus;
        error?: string;
      };
      if (!res.ok) {
        toast.error(data.error ?? "Failed to refresh dashboard data.");
        return;
      }
      if (data.candidates) setCandidates(data.candidates);
      if (data.jobs) setJobs(data.jobs);
      if (data.integrations) setIntegrations(data.integrations);
      toast.success("Dashboard synced with Supabase.");
    } catch {
      toast.error("Failed to refresh dashboard.");
    } finally {
      setRefreshing(false);
    }
  };

  const handleStatusChange = async (candidateId: string, nextStatus: CandidateStatus) => {
    setUpdatingId(candidateId);
    try {
      const res = await fetch(`/api/candidates/${candidateId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { candidate?: CandidateRecord; error?: string };
      if (!res.ok || !data.candidate) {
        toast.error(data.error ?? "Could not update candidate status.");
        return;
      }
      const updatedCandidate = data.candidate;
      setCandidates((prev) =>
        prev.map((c) => (c.id === candidateId ? { ...updatedCandidate, job_title: c.job_title } : c)),
      );
      const statusLabel: Record<CandidateStatus, string> = {
        shortlisted: `${updatedCandidate.name} shortlisted.`,
        rejected: `${updatedCandidate.name} rejected.`,
        pending: `${updatedCandidate.name} moved to pending.`,
      };
      toast.success(statusLabel[nextStatus]);
    } catch {
      toast.error("Network error while updating candidate status.");
    } finally {
      setUpdatingId(null);
    }
  };

  const handleSaveJob = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingJob(true);
    try {
      const mustHave = mustHaveInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const niceToHave = niceToHaveInput
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const url = editingJobId ? `/api/jobs/${editingJobId}` : "/api/jobs";
      const method = editingJobId ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: jobTitle,
          department: jobDepartment,
          location: jobLocation,
          employment_type: jobType,
          description: jobDescription,
          must_have_skills: mustHave,
          nice_to_have_skills: niceToHave,
        }),
      });

      const data = (await res.json()) as { job?: JobDescription; error?: string };
      if (!res.ok || !data.job) {
        toast.error(data.error ?? "Failed to save job opening.");
        return;
      }

      const savedJob = data.job;
      if (editingJobId) {
        setJobs((prev) => prev.map((j) => (j.id === savedJob.id ? savedJob : j)));
        toast.success(`Updated "${savedJob.title}".`);
      } else {
        setJobs((prev) => [savedJob, ...prev]);
        toast.success(`Published new job opening: "${savedJob.title}".`);
      }
      setJobDialogOpen(false);
    } catch {
      toast.error("Error saving job opening.");
    } finally {
      setSavingJob(false);
    }
  };

  const handleToggleJobActive = async (job: JobDescription) => {
    setTogglingJobId(job.id);
    try {
      const res = await fetch(`/api/jobs/${job.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !job.is_active }),
      });
      const data = (await res.json()) as { job?: JobDescription; error?: string };
      if (!res.ok || !data.job) {
        toast.error(data.error ?? "Failed to update job status.");
        return;
      }
      const updated = data.job;
      setJobs((prev) => prev.map((j) => (j.id === updated.id ? updated : j)));
      toast.success(updated.is_active ? `"${updated.title}" is now open.` : `"${updated.title}" closed.`);
    } catch {
      toast.error("Failed to toggle job status.");
    } finally {
      setTogglingJobId(null);
    }
  };

  const handleDeleteJob = async (job: JobDescription) => {
    setTogglingJobId(job.id);
    try {
      const res = await fetch(`/api/jobs/${job.id}`, { method: "DELETE" });
      if (!res.ok) {
        const data = (await res.json()) as { error?: string };
        toast.error(data.error ?? "Failed to delete job.");
        return;
      }
      setJobs((prev) => prev.filter((j) => j.id !== job.id));
      if (jobFilter === job.id) setJobFilter("all");
      toast.success(`Removed "${job.title}".`);
    } catch {
      toast.error("Failed to delete job.");
    } finally {
      setTogglingJobId(null);
    }
  };

  const handleSaveIntegrations = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!geminiApiKeyInput.trim() && !driveRefreshTokenInput.trim()) {
      toast.error("Enter a Gemini API Key or Google Drive Refresh Token to save.");
      return;
    }

    setSavingIntegrations(true);
    try {
      const payload: { geminiApiKey?: string; googleDriveRefreshToken?: string } = {};
      if (geminiApiKeyInput.trim()) payload.geminiApiKey = geminiApiKeyInput.trim();
      if (driveRefreshTokenInput.trim()) payload.googleDriveRefreshToken = driveRefreshTokenInput.trim();

      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { integrations?: IntegrationStatus; error?: string };
      if (!res.ok || !data.integrations) {
        toast.error(data.error ?? "Failed to save integration settings.");
        return;
      }
      setIntegrations(data.integrations);
      setGeminiApiKeyInput("");
      setDriveRefreshTokenInput("");
      setIntegrationsDialogOpen(false);
      toast.success("Integration credentials saved.");
    } catch {
      toast.error("Error saving integration credentials.");
    } finally {
      setSavingIntegrations(false);
    }
  };

  const applicantCountsByJob = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of candidates) {
      if (c.job_id) {
        counts.set(c.job_id, (counts.get(c.job_id) ?? 0) + 1);
      }
    }
    return counts;
  }, [candidates]);

  const stats = useMemo(() => {
    const total = candidates.length;
    const topMatches = candidates.filter((c) => c.match_score >= 75).length;
    const shortlisted = candidates.filter((c) => c.status === "shortlisted").length;
    const pending = candidates.filter((c) => c.status === "pending").length;
    const avgScore = total > 0 ? Math.round(candidates.reduce((sum, c) => sum + c.match_score, 0) / total) : 0;

    return { total, topMatches, shortlisted, pending, avgScore };
  }, [candidates]);

  const rankedCandidates = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...candidates]
      .sort((a, b) => b.match_score - a.match_score)
      .filter((c) => {
        if (statusFilter !== "all" && c.status !== statusFilter) return false;
        if (jobFilter !== "all" && c.job_id !== jobFilter) return false;
        if (!query) return true;
        return (
          c.name.toLowerCase().includes(query) ||
          c.email.toLowerCase().includes(query) ||
          (c.job_title?.toLowerCase().includes(query) ?? false) ||
          c.ai_summary.toLowerCase().includes(query) ||
          c.extracted_skills.some((s) => s.toLowerCase().includes(query))
        );
      });
  }, [candidates, searchQuery, statusFilter, jobFilter]);

  const driveFolderUrl = `https://drive.google.com/drive/folders/${integrations.driveFolderId}`;
  const needsSetup = !integrations.googleDriveConnected || !integrations.geminiConfigured;
  const activeJobsCount = jobs.filter((j) => j.is_active).length;

  return (
    <div className="flex min-w-0 flex-col gap-6">
      {/* Top Header */}
      <div className="flex min-w-0 flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-semibold text-[clamp(1.45rem,2.2vw+0.85rem,2rem)] leading-tight tracking-tight">
              AI-HR Recruitment Dashboard
            </h1>
            <Badge
              variant="outline"
              className="gap-1 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
            >
              <span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
              <span>{integrations.supabaseConnected ? "Supabase Connected" : "Supabase Disconnected"}</span>
            </Badge>
            <Badge
              variant="outline"
              className={
                integrations.googleDriveConnected
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              }
            >
              {integrations.googleDriveConnected ? "Google Drive Connected" : "Drive Not Connected"}
            </Badge>
            <Badge
              variant="outline"
              className={
                integrations.geminiConfigured
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              }
            >
              {integrations.geminiConfigured ? "Gemini AI Ready" : "Gemini Key Needed"}
            </Badge>
          </div>
          <p className="wrap-break-word text-muted-foreground text-sm">
            {activeJobsCount} open {activeJobsCount === 1 ? "role" : "roles"} •{" "}
            <a
              href={driveFolderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 underline decoration-border underline-offset-4 hover:text-foreground"
            >
              Drive CV Folder
              <ExternalLink className="size-3 shrink-0" />
            </a>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={openNewJobModal}>
            <Plus className="mr-1.5 size-3.5" />
            Add New Job
          </Button>
          <Button variant="outline" size="sm" onClick={() => setIntegrationsDialogOpen(true)}>
            <Settings2 className="mr-1.5 size-3.5" />
            Integrations
          </Button>
          <Button variant="outline" size="sm" onClick={refreshData} disabled={refreshing}>
            <RefreshCw className={`mr-1.5 size-3.5 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button asChild variant="outline" size="sm">
            <Link href="/apply" prefetch={false}>
              Openings View
              <ArrowUpRight className="ml-1.5 size-3.5" />
            </Link>
          </Button>
        </div>
      </div>

      {/* Setup Alert Banner */}
      {needsSetup && (
        <Card className="border-amber-500/40 bg-amber-500/5">
          <CardContent className="flex flex-col justify-between gap-4 py-4 sm:flex-row sm:items-center">
            <div className="flex min-w-0 items-start gap-3">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0 space-y-1">
                <p className="wrap-break-word font-medium text-sm">
                  Complete integration setup to enable live CV uploads & AI scoring
                </p>
                <p className="wrap-break-word text-muted-foreground text-xs leading-relaxed">
                  {!integrations.googleDriveConnected &&
                    "Authorize Google Drive so candidate PDFs upload into your shared folder. "}
                  {!integrations.geminiConfigured &&
                    "Add your Google Gemini API Key so CVs are scored against the 0–100 rubric."}
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              {!integrations.googleDriveConnected && (
                <Button asChild size="sm" variant="default">
                  <a href="/api/google-drive/auth">Connect Google Drive</a>
                </Button>
              )}
              <Button size="sm" variant="outline" onClick={() => setIntegrationsDialogOpen(true)}>
                <KeyRound className="mr-1.5 size-3.5" />
                Configure Keys
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Key Stats Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="font-medium text-muted-foreground text-sm">Total Applicants</CardTitle>
            <Users className="size-4 shrink-0 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="font-bold text-3xl">{stats.total}</div>
            <p className="mt-1 text-muted-foreground text-xs">Across {jobs.length} job postings</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="font-medium text-muted-foreground text-sm">Top Matches (75+)</CardTitle>
            <Sparkles className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          </CardHeader>
          <CardContent>
            <div className="font-bold text-3xl">{stats.topMatches}</div>
            <p className="mt-1 text-muted-foreground text-xs">Candidates scoring 75–100 / 100</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="font-medium text-muted-foreground text-sm">Shortlisted</CardTitle>
            <Award className="size-4 shrink-0 text-primary" />
          </CardHeader>
          <CardContent>
            <div className="font-bold text-3xl">{stats.shortlisted}</div>
            <p className="mt-1 text-muted-foreground text-xs">Human-approved for interview</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="font-medium text-muted-foreground text-sm">Pending & Avg Score</CardTitle>
            <Clock className="size-4 shrink-0 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="font-bold text-3xl">
              {stats.pending}{" "}
              <span className="font-normal text-base text-muted-foreground">/ {stats.avgScore} avg</span>
            </div>
            <p className="mt-1 text-muted-foreground text-xs">Awaiting recruiter decision</p>
          </CardContent>
        </Card>
      </div>

      {/* Job Openings Management */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <CardTitle>Job Openings ({jobs.length})</CardTitle>
            <CardDescription className="wrap-break-word">
              Add new job roles, edit requirements, or pause openings. Active jobs appear on the applicant portal.
            </CardDescription>
          </div>
          <Button size="sm" variant="outline" onClick={openNewJobModal} className="w-full shrink-0 sm:w-auto">
            <Plus className="mr-1.5 size-3.5" />
            Add New Job
          </Button>
        </CardHeader>
        <CardContent>
          {jobs.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-8 text-center">
              <Briefcase className="size-7 text-muted-foreground" />
              <p className="text-muted-foreground text-sm">No jobs posted yet. Add your first opening.</p>
              <Button size="sm" onClick={openNewJobModal}>
                <Plus className="mr-1.5 size-3.5" />
                Add New Job
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 2xl:grid-cols-3">
              {jobs.map((job) => (
                <div key={job.id} className="flex min-w-0 flex-col justify-between gap-4 rounded-xl border p-4">
                  <div className="min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant={job.is_active ? "default" : "secondary"}>
                            {job.is_active ? "Open" : "Closed"}
                          </Badge>
                          <Badge variant="outline">{job.department}</Badge>
                        </div>
                        <h3 className="wrap-break-word font-semibold text-base leading-snug">{job.title}</h3>
                      </div>
                      <span className="shrink-0 font-mono text-muted-foreground text-xs">
                        {applicantCountsByJob.get(job.id) ?? 0} applied
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-muted-foreground text-xs">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="size-3 shrink-0" />
                        <span className="wrap-break-word">{job.location}</span>
                      </span>
                      <span>•</span>
                      <span className="wrap-break-word">{job.employment_type}</span>
                    </div>

                    <p className="whitespace-pre-line wrap-break-word text-muted-foreground text-xs leading-relaxed">
                      {job.description}
                    </p>

                    {(job.must_have_skills.length > 0 || job.nice_to_have_skills.length > 0) && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {job.must_have_skills.map((skill) => (
                          <Badge key={skill} variant="secondary" className="text-[11px]">
                            {skill}
                          </Badge>
                        ))}
                        {job.nice_to_have_skills.map((skill) => (
                          <Badge key={skill} variant="outline" className="text-[11px]">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={togglingJobId === job.id}
                      onClick={() => handleToggleJobActive(job)}
                    >
                      {job.is_active ? "Close Role" : "Reopen Role"}
                    </Button>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="icon-sm"
                        variant="outline"
                        aria-label={`Edit ${job.title}`}
                        onClick={() => openEditJobModal(job)}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        size="icon-sm"
                        variant="outline"
                        aria-label={`Delete ${job.title}`}
                        disabled={togglingJobId === job.id}
                        onClick={() => handleDeleteJob(job)}
                        className="text-rose-600 hover:text-rose-700 dark:text-rose-400"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Ranked Candidates Table */}
      <Card>
        <CardHeader className="gap-4">
          <div className="flex min-w-0 flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <CardTitle>Ranked Candidates</CardTitle>
              <CardDescription className="wrap-break-word">
                Sorted from highest Gemini match score to lowest. Click View CV to open the PDF in Google Drive.
              </CardDescription>
            </div>

            <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              <div className="relative w-full sm:w-56">
                <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search name, email, or skill..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>

              <Select value={jobFilter} onValueChange={setJobFilter}>
                <SelectTrigger className="w-full sm:w-52">
                  <SelectValue placeholder="Filter by Job" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Job Openings</SelectItem>
                  {jobs.map((job) => (
                    <SelectItem key={job.id} value={job.id}>
                      {job.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Tabs
                value={statusFilter}
                onValueChange={(v) => setStatusFilter(v as "all" | CandidateStatus)}
                className="w-full sm:w-auto"
              >
                <TabsList className="w-full sm:w-auto">
                  <TabsTrigger value="all">All</TabsTrigger>
                  <TabsTrigger value="pending">Pending</TabsTrigger>
                  <TabsTrigger value="shortlisted">Shortlisted</TabsTrigger>
                  <TabsTrigger value="rejected">Rejected</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {rankedCandidates.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed py-12 text-center">
              <FileText className="size-8 text-muted-foreground" />
              <div className="space-y-1 px-4">
                <p className="font-medium text-sm">
                  {candidates.length === 0 ? "No applications submitted yet" : "No candidates match your filter"}
                </p>
                <p className="wrap-break-word text-muted-foreground text-xs">
                  {candidates.length === 0
                    ? "Applicants can subscribe and submit PDF CVs from /login to appear here ranked by match score."
                    : "Try clearing the search query, job filter, or status tabs."}
                </p>
              </div>
            </div>
          ) : (
            <>
              {/* Mobile Stacked Cards (< md) — zero horizontal scrolling needed */}
              <div className="flex flex-col gap-3 md:hidden">
                {rankedCandidates.map((candidate, index) => (
                  <div key={candidate.id} className="min-w-0 space-y-3 rounded-xl border p-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono font-semibold text-muted-foreground text-xs">#{index + 1}</span>
                          <span className="wrap-break-word font-semibold text-base">{candidate.name}</span>
                        </div>
                        <p className="break-all text-muted-foreground text-xs">{candidate.email}</p>
                      </div>
                      <Badge variant={getStatusBadgeVariant(candidate.status)} className="shrink-0 capitalize">
                        {candidate.status}
                      </Badge>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant="outline"
                        className={`font-semibold text-sm ${getScoreBadgeClasses(candidate.match_score)}`}
                      >
                        {candidate.match_score} / 100
                      </Badge>
                      {candidate.job_title && (
                        <Badge variant="outline" className="text-xs">
                          {candidate.job_title}
                        </Badge>
                      )}
                    </div>

                    <div className="text-muted-foreground text-xs">
                      Skills {candidate.must_have_score}/50 • Exp {candidate.experience_score}/30 • Fit{" "}
                      {candidate.bonus_score}/20 • Exp: {candidate.years_experience} •{" "}
                      {format(new Date(candidate.created_at), "MMM d, yyyy")}
                    </div>

                    <p className="wrap-break-word text-sm leading-relaxed">{candidate.ai_summary}</p>

                    {candidate.extracted_skills.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {candidate.extracted_skills.map((skill) => (
                          <Badge key={skill} variant="secondary" className="text-[11px]">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    )}

                    <div className="flex flex-wrap gap-2 border-t pt-3">
                      <Button asChild size="sm" variant="outline" className="flex-1">
                        <a href={candidate.cv_url} target="_blank" rel="noopener noreferrer">
                          View CV
                          <ExternalLink className="ml-1 size-3.5" />
                        </a>
                      </Button>
                      <Button
                        size="sm"
                        variant={candidate.status === "shortlisted" ? "default" : "outline"}
                        disabled={updatingId === candidate.id || candidate.status === "shortlisted"}
                        onClick={() => handleStatusChange(candidate.id, "shortlisted")}
                        className="flex-1 text-emerald-600 hover:text-emerald-700 disabled:opacity-60 dark:text-emerald-400"
                      >
                        {updatingId === candidate.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : (
                          <>
                            <Check className="mr-1 size-3.5" />
                            Shortlist
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant={candidate.status === "rejected" ? "destructive" : "outline"}
                        disabled={updatingId === candidate.id || candidate.status === "rejected"}
                        onClick={() => handleStatusChange(candidate.id, "rejected")}
                        className="flex-1 text-rose-600 hover:text-rose-700 disabled:opacity-60 dark:text-rose-400"
                      >
                        <X className="mr-1 size-3.5" />
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tablet & Desktop Table (md+) */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-14">Rank</TableHead>
                      <TableHead className="w-1/5 min-w-44">Candidate & Role</TableHead>
                      <TableHead className="w-44">Match Score (0–100)</TableHead>
                      <TableHead className="min-w-64">AI Reasoning & Extracted Skills</TableHead>
                      <TableHead className="w-28">Status</TableHead>
                      <TableHead className="w-60 text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rankedCandidates.map((candidate, index) => (
                      <TableRow key={candidate.id}>
                        <TableCell className="font-mono font-semibold text-muted-foreground">#{index + 1}</TableCell>
                        <TableCell>
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="wrap-break-word font-medium">{candidate.name}</span>
                            <span className="break-all text-muted-foreground text-xs">{candidate.email}</span>
                            {candidate.job_title && (
                              <Badge variant="outline" className="mt-0.5 w-fit text-[11px]">
                                {candidate.job_title}
                              </Badge>
                            )}
                            <span className="text-muted-foreground text-xs">
                              Exp: {candidate.years_experience} •{" "}
                              {format(new Date(candidate.created_at), "MMM d, yyyy")}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-col gap-1.5">
                            <Badge
                              variant="outline"
                              className={`w-fit font-semibold text-sm ${getScoreBadgeClasses(candidate.match_score)}`}
                            >
                              {candidate.match_score} / 100
                            </Badge>
                            <div className="text-muted-foreground text-xs leading-relaxed">
                              Skills {candidate.must_have_score}/50 • Exp {candidate.experience_score}/30 • Fit{" "}
                              {candidate.bonus_score}/20
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex min-w-0 flex-col gap-2">
                            <p className="wrap-break-word text-sm leading-relaxed">{candidate.ai_summary}</p>
                            {candidate.extracted_skills.length > 0 && (
                              <div className="flex flex-wrap gap-1">
                                {candidate.extracted_skills.map((skill) => (
                                  <Badge key={skill} variant="secondary" className="text-[11px]">
                                    {skill}
                                  </Badge>
                                ))}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant={getStatusBadgeVariant(candidate.status)} className="capitalize">
                            {candidate.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button asChild size="sm" variant="outline">
                              <a href={candidate.cv_url} target="_blank" rel="noopener noreferrer">
                                View CV
                                <ExternalLink className="ml-1 size-3.5" />
                              </a>
                            </Button>
                            <Button
                              size="sm"
                              variant={candidate.status === "shortlisted" ? "default" : "outline"}
                              disabled={updatingId === candidate.id || candidate.status === "shortlisted"}
                              onClick={() => handleStatusChange(candidate.id, "shortlisted")}
                              className="text-emerald-600 hover:text-emerald-700 disabled:opacity-60 dark:text-emerald-400"
                            >
                              {updatingId === candidate.id ? (
                                <Loader2 className="size-3.5 animate-spin" />
                              ) : (
                                <>
                                  <Check className="mr-1 size-3.5" />
                                  Shortlist
                                </>
                              )}
                            </Button>
                            <Button
                              size="sm"
                              variant={candidate.status === "rejected" ? "destructive" : "outline"}
                              disabled={updatingId === candidate.id || candidate.status === "rejected"}
                              onClick={() => handleStatusChange(candidate.id, "rejected")}
                              className="text-rose-600 hover:text-rose-700 disabled:opacity-60 dark:text-rose-400"
                            >
                              <X className="mr-1 size-3.5" />
                              Reject
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Rubric & Guardrails Info */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">0–100 Weighted Scoring Rubric (Gemini AI)</CardTitle>
            <CardDescription>Consistent structured evaluation against the selected Job Description</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
            <div className="rounded-lg border p-3">
              <p className="font-semibold">Must-Have Skills</p>
              <p className="font-mono text-primary text-xs">50 pts</p>
              <p className="mt-1 text-muted-foreground text-xs leading-relaxed">Core stack required by the JD</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="font-semibold">Experience</p>
              <p className="font-mono text-primary text-xs">30 pts</p>
              <p className="mt-1 text-muted-foreground text-xs leading-relaxed">Hands-on years & real projects</p>
            </div>
            <div className="rounded-lg border p-3">
              <p className="font-semibold">Bonus & Fit</p>
              <p className="font-mono text-primary text-xs">20 pts</p>
              <p className="mt-1 text-muted-foreground text-xs leading-relaxed">Nice-to-have skills & domain</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>HR Guardrails & Ethical AI Rules</span>
            </CardTitle>
            <CardDescription>Enforced on every CV submission</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-1 gap-2.5 text-xs leading-relaxed sm:grid-cols-2">
            <div className="rounded-lg border p-2.5">
              <span className="font-semibold">Grounded Extraction:</span> Lists only skills & years explicitly in the
              CV.
            </div>
            <div className="rounded-lg border p-2.5">
              <span className="font-semibold">Duplicate Prevention:</span> Unique per-job email & Drive file_id checks.
            </div>
            <div className="rounded-lg border p-2.5">
              <span className="font-semibold">Bias-Free Evaluation:</span> Ignores name, age, gender, photo &
              demographics.
            </div>
            <div className="rounded-lg border p-2.5">
              <span className="font-semibold">Human-in-the-Loop:</span> Recruiters control Shortlist & Reject decisions.
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Add / Edit Job Opening Dialog (Scrollable Body + Pinned Header & Footer) */}
      <Dialog open={jobDialogOpen} onOpenChange={setJobDialogOpen}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>{editingJobId ? "Edit Job Opening" : "Add New Job Opening"}</DialogTitle>
            <DialogDescription>
              Published openings appear immediately on the login & applicant portal and define the Gemini scoring
              rubric.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveJob} className="flex min-h-0 flex-1 flex-col gap-4">
            <DialogBody className="space-y-4 py-1">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="jd-title">Role Title</Label>
                  <Input
                    id="jd-title"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder="e.g. AI Backend Engineer"
                    required
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="jd-dept">Department</Label>
                  <Input
                    id="jd-dept"
                    value={jobDepartment}
                    onChange={(e) => setJobDepartment(e.target.value)}
                    placeholder="e.g. Engineering"
                    required
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="jd-location">Location</Label>
                  <Input
                    id="jd-location"
                    value={jobLocation}
                    onChange={(e) => setJobLocation(e.target.value)}
                    placeholder="e.g. Remote / Hybrid"
                    required
                  />
                </div>
                <div className="min-w-0 space-y-1.5">
                  <Label htmlFor="jd-type">Employment Type</Label>
                  <Input
                    id="jd-type"
                    value={jobType}
                    onChange={(e) => setJobType(e.target.value)}
                    placeholder="e.g. Full-time"
                    required
                  />
                </div>
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="jd-desc">Job Description</Label>
                <Textarea
                  id="jd-desc"
                  rows={4}
                  value={jobDescription}
                  onChange={(e) => setJobDescription(e.target.value)}
                  placeholder="Describe responsibilities, impact, and role expectations..."
                  required
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="jd-must">Must-Have Skills (comma-separated • 50 pts)</Label>
                <Input
                  id="jd-must"
                  value={mustHaveInput}
                  onChange={(e) => setMustHaveInput(e.target.value)}
                  placeholder="Python, FastAPI, PostgreSQL, LLMs"
                />
              </div>
              <div className="min-w-0 space-y-1.5">
                <Label htmlFor="jd-nice">Nice-to-Have Skills (comma-separated • 20 pts)</Label>
                <Input
                  id="jd-nice"
                  value={niceToHaveInput}
                  onChange={(e) => setNiceToHaveInput(e.target.value)}
                  placeholder="Docker, Kubernetes, Next.js"
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setJobDialogOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={savingJob}>
                {savingJob ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                {editingJobId ? "Save Changes" : "Publish Job Opening"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Integrations Dialog (Scrollable Body + Pinned Header & Footer) */}
      <Dialog open={integrationsDialogOpen} onOpenChange={setIntegrationsDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Google Drive & Gemini Integrations</DialogTitle>
            <DialogDescription>
              Connect Google Drive OAuth for CV storage and set your Gemini API Key for AI scoring.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveIntegrations} className="flex min-h-0 flex-1 flex-col gap-4">
            <DialogBody className="space-y-4 py-1">
              <div className="rounded-lg border p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-semibold text-sm">1. Google Drive Storage</p>
                    <p className="break-all text-muted-foreground">Folder ID: {integrations.driveFolderId}</p>
                  </div>
                  <Button asChild size="sm">
                    <a href="/api/google-drive/auth">
                      {integrations.googleDriveConnected ? "Reconnect Drive" : "Connect Google Drive"}
                    </a>
                  </Button>
                </div>
                <p className="mt-2 wrap-break-word text-muted-foreground leading-relaxed">
                  Ensure{" "}
                  <code className="break-all rounded bg-muted px-1 py-0.5 font-mono">
                    {origin}/api/google-drive/callback
                  </code>{" "}
                  is added as an Authorized Redirect URI in your Google Cloud OAuth client.
                </p>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="gemini-key-input">2. Google Gemini API Key</Label>
                <Input
                  id="gemini-key-input"
                  type="password"
                  placeholder={integrations.geminiConfigured ? "Configured (enter new key to replace)" : "AIza..."}
                  value={geminiApiKeyInput}
                  onChange={(e) => setGeminiApiKeyInput(e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="drive-token-input">Or paste Google Drive Refresh Token manually (optional)</Label>
                <Input
                  id="drive-token-input"
                  type="password"
                  placeholder={integrations.googleDriveConnected ? "Connected (enter new token to replace)" : "1//0..."}
                  value={driveRefreshTokenInput}
                  onChange={(e) => setDriveRefreshTokenInput(e.target.value)}
                />
              </div>
            </DialogBody>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setIntegrationsDialogOpen(false)}>
                Close
              </Button>
              <Button type="submit" disabled={savingIntegrations}>
                {savingIntegrations ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
                Save Credentials
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
