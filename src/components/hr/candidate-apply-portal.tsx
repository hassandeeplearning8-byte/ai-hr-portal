"use client";

import { useRef, useState } from "react";

import { useRouter } from "next/navigation";

import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  LogOut,
  MapPin,
  ShieldCheck,
  Sparkles,
  Upload,
  X,
} from "lucide-react";

import { LandingThemeSwitcher } from "@/app/(external)/_components/landing-theme-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { JobDescription } from "@/lib/db";

interface CandidateApplyPortalProps {
  jobs: JobDescription[];
  user: {
    name: string;
    email: string;
  };
  initialAppliedJobIds: string[];
  initialSelectedJobId?: string;
}

export function CandidateApplyPortal({
  jobs,
  user,
  initialAppliedJobIds,
  initialSelectedJobId,
}: CandidateApplyPortalProps) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const defaultJob = jobs.find((j) => j.id === initialSelectedJobId) ?? jobs[0] ?? null;
  const [selectedJobId, setSelectedJobId] = useState<string>(defaultJob?.id ?? "");
  const [appliedJobIds, setAppliedJobIds] = useState<string[]>(initialAppliedJobIds);

  const [name, setName] = useState(user.name);
  const [email] = useState(user.email);
  const [file, setFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submittedCandidate, setSubmittedCandidate] = useState<{
    name: string;
    email: string;
    job_title: string;
    cv_filename: string;
  } | null>(null);

  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;
  const alreadyAppliedToSelected = selectedJob ? appliedJobIds.includes(selectedJob.id) : false;

  const handleSignOut = async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const handleFileSelect = (selected: File | null) => {
    setError(null);
    if (!selected) {
      setFile(null);
      return;
    }

    const isPdf = selected.type === "application/pdf" || selected.name.toLowerCase().endsWith(".pdf");
    if (!isPdf) {
      setError("Please upload a valid PDF file (.pdf).");
      return;
    }

    if (selected.size > 10 * 1024 * 1024) {
      setError("PDF file size must be 10 MB or smaller.");
      return;
    }

    setFile(selected);
  };

  const handleDrop = (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFile = e.dataTransfer.files?.[0] ?? null;
    handleFileSelect(droppedFile);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedJob) {
      setError("Please select an open job position.");
      return;
    }
    if (!name.trim()) {
      setError("Please enter your full name.");
      return;
    }
    if (!file) {
      setError("Please attach your CV in PDF format.");
      return;
    }

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append("name", name.trim());
      formData.append("email", email.trim());
      formData.append("jobId", selectedJob.id);
      formData.append("cv", file);

      const res = await fetch("/api/apply", {
        method: "POST",
        body: formData,
      });

      const data = (await res.json()) as {
        success?: boolean;
        error?: string;
        candidate?: { name: string; email: string; job_id: string; job_title: string; cv_filename: string };
      };

      if (!res.ok || !data.success || !data.candidate) {
        setError(data.error ?? "Unable to submit your application. Please try again.");
        return;
      }

      setAppliedJobIds((prev) => (prev.includes(selectedJob.id) ? prev : [...prev, selectedJob.id]));
      setSubmittedCandidate({
        name: data.candidate.name,
        email: data.candidate.email,
        job_title: data.candidate.job_title,
        cv_filename: data.candidate.cv_filename,
      });
      setFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch {
      setError("Network error while submitting your application. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <header className="border-b bg-card/50 backdrop-blur-sm">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
          <div className="flex min-w-0 items-center gap-2 font-semibold text-base tracking-tight">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Sparkles className="size-4" />
            </span>
            <span className="wrap-break-word">AI-HR Careers Portal</span>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="hidden min-w-0 text-right sm:block">
              <p className="wrap-break-word font-medium text-xs leading-snug">{user.name}</p>
              <p className="mt-0.5 break-all text-muted-foreground text-xs leading-snug">{user.email}</p>
            </div>
            <LandingThemeSwitcher />
            <Button variant="outline" size="sm" onClick={handleSignOut}>
              <LogOut className="mr-1.5 size-3.5" />
              Sign Out
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10">
        <div className="mb-6 flex flex-col gap-2.5 sm:mb-8">
          <div className="inline-flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-full border bg-muted/50 px-3 py-1 text-muted-foreground text-xs">
            <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>Bias-free, skills-first screening with human HR review</span>
          </div>
          <h1 className="font-semibold text-[clamp(1.625rem,2.5vw+0.85rem,2.375rem)] leading-tight tracking-tight">
            Open Job Positions
          </h1>
          <p className="max-w-2xl text-muted-foreground text-sm leading-relaxed sm:text-base">
            Select an opening below to review its requirements and submit your PDF CV.
          </p>
        </div>

        {jobs.length === 0 ? (
          <Card>
            <CardContent className="py-12 text-center text-muted-foreground text-sm">
              There are currently no open roles accepting applications. Please check back later.
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Left: All Open Jobs Selector */}
            <div className="min-w-0 space-y-3 lg:col-span-5">
              {jobs.map((job) => {
                const isSelected = job.id === selectedJobId;
                const isApplied = appliedJobIds.includes(job.id);
                return (
                  <button
                    key={job.id}
                    type="button"
                    onClick={() => {
                      setSelectedJobId(job.id);
                      setSubmittedCandidate(null);
                      setError(null);
                    }}
                    className={`w-full min-w-0 cursor-pointer rounded-xl border p-4 text-left transition-all ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-1 ring-primary/30"
                        : "bg-card hover:border-muted-foreground/40"
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Badge variant="secondary" className="gap-1 text-xs">
                            <Briefcase className="size-3 shrink-0" />
                            <span>{job.department}</span>
                          </Badge>
                          <span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
                            <MapPin className="size-3 shrink-0" />
                            <span className="wrap-break-word">{job.location}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
                            <Clock className="size-3 shrink-0" />
                            <span className="wrap-break-word">{job.employment_type}</span>
                          </span>
                        </div>
                        <p className="wrap-break-word font-semibold text-base leading-snug">{job.title}</p>
                      </div>
                      {isApplied && (
                        <Badge
                          variant="outline"
                          className="shrink-0 border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        >
                          Applied
                        </Badge>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Right: Selected Role Details + Application Form */}
            {selectedJob && (
              <div className="min-w-0 space-y-6 lg:col-span-7">
                <Card className="min-w-0">
                  <CardHeader>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="secondary" className="gap-1">
                        <Briefcase className="size-3 shrink-0" />
                        <span>{selectedJob.department}</span>
                      </Badge>
                      <span className="wrap-break-word text-muted-foreground text-xs">
                        {selectedJob.location} • {selectedJob.employment_type}
                      </span>
                    </div>
                    <CardTitle className="wrap-break-word pt-1 text-xl sm:text-2xl">{selectedJob.title}</CardTitle>
                    <CardDescription className="whitespace-pre-line wrap-break-word text-sm leading-relaxed">
                      {selectedJob.description}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <p className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
                        Must-Have Skills
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedJob.must_have_skills.map((skill) => (
                          <Badge key={skill} variant="default">
                            {skill}
                          </Badge>
                        ))}
                      </div>
                    </div>

                    {selectedJob.nice_to_have_skills.length > 0 && (
                      <div className="space-y-2">
                        <p className="font-medium text-muted-foreground text-xs uppercase tracking-wider">
                          Bonus / Domain Fit
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {selectedJob.nice_to_have_skills.map((skill) => (
                            <Badge key={skill} variant="outline">
                              {skill}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="min-w-0">
                  <CardHeader>
                    <CardTitle className="wrap-break-word">Apply for {selectedJob.title}</CardTitle>
                    <CardDescription className="wrap-break-word">
                      Your registered profile email is used for tracking. Attach your latest PDF CV below.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {submittedCandidate && (
                      <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5">
                        <div className="flex items-start gap-3">
                          <CheckCircle2 className="mt-0.5 size-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                          <div className="min-w-0 space-y-1">
                            <h2 className="font-semibold text-lg">Application Submitted</h2>
                            <p className="wrap-break-word text-muted-foreground text-sm leading-relaxed">
                              Thank you, <span className="font-medium text-foreground">{submittedCandidate.name}</span>.
                              Your application for{" "}
                              <span className="font-medium text-foreground">{submittedCandidate.job_title}</span> (
                              <code className="break-all font-mono text-xs">{submittedCandidate.cv_filename}</code>) has
                              been received by our hiring team.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}
                    {!submittedCandidate && alreadyAppliedToSelected && (
                      <div className="flex items-start gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-5 text-sm">
                        <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        <div className="min-w-0">
                          <p className="font-medium">You have already applied for this role</p>
                          <p className="mt-1 wrap-break-word text-muted-foreground text-xs leading-relaxed">
                            Select another open role if you would like to submit an application for a different
                            position.
                          </p>
                        </div>
                      </div>
                    )}
                    {!submittedCandidate && !alreadyAppliedToSelected && (
                      <form onSubmit={handleSubmit} className="space-y-5">
                        {error && (
                          <div className="flex items-start gap-2.5 rounded-lg border border-destructive/40 bg-destructive/10 p-3.5 text-destructive text-sm">
                            <AlertCircle className="mt-0.5 size-4 shrink-0" />
                            <span className="min-w-0 wrap-break-word leading-relaxed">{error}</span>
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                          <div className="min-w-0 space-y-2">
                            <Label htmlFor="candidate-name">Full Name</Label>
                            <Input
                              id="candidate-name"
                              type="text"
                              value={name}
                              onChange={(e) => setName(e.target.value)}
                              disabled={submitting}
                              required
                            />
                          </div>

                          <div className="min-w-0 space-y-2">
                            <Label htmlFor="candidate-email">Account Email</Label>
                            <Input id="candidate-email" type="email" value={email} disabled readOnly />
                          </div>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="candidate-cv">Upload CV (PDF only, max 10 MB)</Label>
                          <input
                            ref={fileInputRef}
                            id="candidate-cv"
                            type="file"
                            accept="application/pdf,.pdf"
                            className="sr-only"
                            disabled={submitting}
                            onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
                          />

                          {file ? (
                            <div className="flex items-center justify-between gap-3 rounded-lg border bg-muted/40 p-3.5">
                              <div className="flex min-w-0 flex-1 items-center gap-3">
                                <div className="flex size-10 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                                  <FileText className="size-5" />
                                </div>
                                <div className="min-w-0 flex-1">
                                  <p className="break-all font-medium text-sm">{file.name}</p>
                                  <p className="text-muted-foreground text-xs">
                                    {(file.size / 1024).toFixed(1)} KB • PDF
                                  </p>
                                </div>
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-sm"
                                className="shrink-0"
                                disabled={submitting}
                                onClick={() => handleFileSelect(null)}
                                aria-label="Remove selected PDF"
                              >
                                <X className="size-4" />
                              </Button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => fileInputRef.current?.click()}
                              onDragOver={(e) => {
                                e.preventDefault();
                                setIsDragging(true);
                              }}
                              onDragLeave={() => setIsDragging(false)}
                              onDrop={handleDrop}
                              className={`flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${
                                isDragging
                                  ? "border-primary bg-primary/5"
                                  : "border-muted-foreground/25 hover:border-primary/60 hover:bg-muted/30"
                              }`}
                            >
                              <div className="flex size-11 items-center justify-center rounded-full bg-muted">
                                <Upload className="size-5 text-muted-foreground" />
                              </div>
                              <div className="space-y-0.5">
                                <p className="font-medium text-sm">Click to upload or drag and drop your CV</p>
                                <p className="text-muted-foreground text-xs">PDF format up to 10 MB</p>
                              </div>
                            </button>
                          )}
                        </div>

                        <Button type="submit" className="w-full" size="lg" disabled={submitting}>
                          {submitting ? (
                            <>
                              <Loader2 className="mr-2 size-4 animate-spin" />
                              Submitting Application...
                            </>
                          ) : (
                            "Submit Application"
                          )}
                        </Button>
                      </form>
                    )}
                  </CardContent>
                </Card>
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
