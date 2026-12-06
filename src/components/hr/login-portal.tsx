"use client";

import { useState } from "react";

import { useRouter } from "next/navigation";

import {
  ArrowRight,
  Briefcase,
  Clock,
  Loader2,
  Lock,
  Mail,
  MapPin,
  ShieldCheck,
  Sparkles,
  User,
  UserPlus,
} from "lucide-react";

import { LandingThemeSwitcher } from "@/app/(external)/_components/landing-theme-switcher";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { JobDescription } from "@/lib/db";

interface LoginPortalProps {
  jobs: JobDescription[];
  initialJobId?: string;
  dbError?: string;
}

export function LoginPortal({ jobs, initialJobId, dbError }: LoginPortalProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"signin" | "subscribe">("signin");
  const [selectedJobId, setSelectedJobId] = useState<string>(initialJobId ?? jobs[0]?.id ?? "");

  // Sign-in state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState("");

  // Applicant subscribe state
  const [regName, setRegName] = useState("");
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [regLoading, setRegLoading] = useState(false);
  const [regError, setRegError] = useState("");

  const selectedJob = jobs.find((j) => j.id === selectedJobId) ?? null;

  const handleSelectOpening = (jobId: string) => {
    setSelectedJobId(jobId);
    setActiveTab("subscribe");
  };

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginLoading(true);
    setLoginError("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: loginEmail.trim(), password: loginPassword }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        role?: "admin" | "applicant";
        redirectTo?: string;
        message?: string;
      };

      if (res.ok && data.success) {
        let destination = "/apply";
        if (data.role === "admin") {
          destination = "/admin";
        } else if (selectedJobId) {
          destination = `/apply?job=${encodeURIComponent(selectedJobId)}`;
        }
        router.push(destination);
        router.refresh();
      } else {
        setLoginError(data.message ?? "Invalid email or password.");
      }
    } catch {
      setLoginError("Unable to sign in right now. Please try again.");
    } finally {
      setLoginLoading(false);
    }
  };

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError("");

    if (regPassword.length < 6) {
      setRegError("Password must be at least 6 characters long.");
      return;
    }

    if (regPassword !== regConfirmPassword) {
      setRegError("Passwords do not match.");
      return;
    }

    setRegLoading(true);
    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
        }),
      });

      const data = (await res.json()) as {
        success?: boolean;
        message?: string;
      };

      if (res.ok && data.success) {
        const destination = selectedJobId ? `/apply?job=${encodeURIComponent(selectedJobId)}` : "/apply";
        router.push(destination);
        router.refresh();
      } else {
        setRegError(data.message ?? "Unable to create applicant account.");
      }
    } catch {
      setRegError("Unable to register right now. Please try again.");
    } finally {
      setRegLoading(false);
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
            <span className="wrap-break-word">AI-HR Careers & Portal</span>
          </div>
          <LandingThemeSwitcher />
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-10 lg:py-12">
        <div className="mb-6 flex flex-col gap-2.5 sm:mb-8">
          <div className="inline-flex w-fit max-w-full flex-wrap items-center gap-1.5 rounded-full border bg-muted/50 px-3 py-1 text-muted-foreground text-xs">
            <ShieldCheck className="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span className="wrap-break-word">
              Skills-first, bias-free recruitment • {jobs.length} open {jobs.length === 1 ? "position" : "positions"}
            </span>
          </div>
          <h1 className="font-semibold text-[clamp(1.625rem,2.5vw+0.85rem,2.375rem)] leading-tight tracking-tight">
            Explore Open Roles & Sign In
          </h1>
          <p className="max-w-2xl text-muted-foreground text-sm leading-relaxed sm:text-base">
            Browse all active job openings below. Create an applicant account to apply with your CV, or sign in with
            your existing credentials.
          </p>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12 lg:gap-8">
          {/* Left: All Active Job Openings */}
          <div className="min-w-0 space-y-4 lg:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-semibold text-lg tracking-tight">Current Job Openings</h2>
              <Badge variant="secondary">{jobs.length} Active</Badge>
            </div>

            {dbError && (
              <Card className="border-destructive/40 bg-destructive/10">
                <CardContent className="py-4 text-destructive text-sm">
                  <p className="font-medium">Database connection error</p>
                  <p className="mt-1 wrap-break-word text-xs">{dbError}</p>
                </CardContent>
              </Card>
            )}

            {jobs.length === 0 ? (
              <Card>
                <CardContent className="py-10 text-center text-muted-foreground text-sm">
                  No open positions are listed at the moment. Please check back soon.
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                {jobs.map((job) => {
                  const isSelected = job.id === selectedJobId;
                  return (
                    <Card
                      key={job.id}
                      className={`min-w-0 transition-colors ${
                        isSelected ? "border-primary ring-1 ring-primary/30" : "hover:border-muted-foreground/40"
                      }`}
                    >
                      <CardHeader className="pb-3">
                        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                          <div className="min-w-0 flex-1 space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <Badge variant="secondary" className="gap-1">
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
                            <CardTitle className="wrap-break-word pt-0.5 text-lg sm:text-xl">{job.title}</CardTitle>
                          </div>

                          <Button
                            size="sm"
                            variant={isSelected ? "default" : "outline"}
                            onClick={() => handleSelectOpening(job.id)}
                            className="w-full shrink-0 sm:w-auto"
                          >
                            Apply for Role
                            <ArrowRight className="ml-1.5 size-3.5" />
                          </Button>
                        </div>
                        <CardDescription className="pt-1.5 whitespace-pre-line wrap-break-word text-sm leading-relaxed">
                          {job.description}
                        </CardDescription>
                      </CardHeader>

                      {(job.must_have_skills.length > 0 || job.nice_to_have_skills.length > 0) && (
                        <CardContent className="flex flex-wrap gap-1.5 pt-0">
                          {job.must_have_skills.map((skill) => (
                            <Badge key={skill} variant="default" className="text-xs">
                              {skill}
                            </Badge>
                          ))}
                          {job.nice_to_have_skills.map((skill) => (
                            <Badge key={skill} variant="outline" className="text-xs">
                              {skill}
                            </Badge>
                          ))}
                        </CardContent>
                      )}
                    </Card>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Unified Sign In & Applicant Subscribe */}
          <Card className="min-w-0 lg:sticky lg:top-6 lg:col-span-5">
            <CardHeader>
              <CardTitle>Portal Access</CardTitle>
              <CardDescription className="wrap-break-word">
                {selectedJob
                  ? `Selected opening: ${selectedJob.title}`
                  : "Sign in or register as an applicant to submit your CV."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs
                value={activeTab}
                onValueChange={(value) => setActiveTab(value as "signin" | "subscribe")}
                className="space-y-4"
              >
                <TabsList className="grid w-full grid-cols-2">
                  <TabsTrigger value="signin">Sign In</TabsTrigger>
                  <TabsTrigger value="subscribe">Applicant Sign Up</TabsTrigger>
                </TabsList>

                <TabsContent value="signin">
                  <form onSubmit={handleSignIn} className="space-y-4" autoComplete="on">
                    {loginError && (
                      <div className="wrap-break-word rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-destructive text-xs leading-relaxed">
                        {loginError}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="login-email">Email Address</Label>
                      <div className="relative">
                        <Mail className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="login-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          required
                          value={loginEmail}
                          onChange={(e) => setLoginEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="pl-9"
                          disabled={loginLoading}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="login-password">Password</Label>
                      <div className="relative">
                        <Lock className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="login-password"
                          name="password"
                          type="password"
                          autoComplete="current-password"
                          required
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Enter your password"
                          className="pl-9"
                          disabled={loginLoading}
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full" size="lg" disabled={loginLoading}>
                      {loginLoading ? (
                        <>
                          <Loader2 className="mr-2 size-4 animate-spin" />
                          Signing in...
                        </>
                      ) : (
                        <>
                          Sign In
                          <ArrowRight className="ml-2 size-4" />
                        </>
                      )}
                    </Button>
                  </form>
                </TabsContent>

                <TabsContent value="subscribe">
                  <form onSubmit={handleSubscribe} className="space-y-4" autoComplete="on">
                    <div className="wrap-break-word rounded-lg border bg-muted/40 p-3 text-muted-foreground text-xs leading-relaxed">
                      Applicant registration only. Once registered, you can apply to any open role with your PDF CV.
                    </div>

                    {regError && (
                      <div className="wrap-break-word rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-destructive text-xs leading-relaxed">
                        {regError}
                      </div>
                    )}

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-name">Full Name</Label>
                      <div className="relative">
                        <User className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="reg-name"
                          name="name"
                          type="text"
                          autoComplete="name"
                          required
                          value={regName}
                          onChange={(e) => setRegName(e.target.value)}
                          placeholder="e.g. Ayesha Khan"
                          className="pl-9"
                          disabled={regLoading}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-email">Email Address</Label>
                      <div className="relative">
                        <Mail className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="reg-email"
                          name="email"
                          type="email"
                          autoComplete="email"
                          required
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="you@example.com"
                          className="pl-9"
                          disabled={regLoading}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-password">Password (min 6 characters)</Label>
                      <div className="relative">
                        <Lock className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="reg-password"
                          name="new-password"
                          type="password"
                          autoComplete="new-password"
                          required
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Create a password"
                          className="pl-9"
                          disabled={regLoading}
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="reg-confirm-password">Confirm Password</Label>
                      <div className="relative">
                        <Lock className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          id="reg-confirm-password"
                          name="new-password"
                          type="password"
                          autoComplete="new-password"
                          required
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Repeat your password"
                          className="pl-9"
                          disabled={regLoading}
                        />
                      </div>
                    </div>

                    <Button type="submit" className="w-full" size="lg" disabled={regLoading}>
                      {regLoading ? (
                        <>
                          <Loader2 className="mr-2 size-4 animate-spin" />
                          Creating Account...
                        </>
                      ) : (
                        <>
                          <UserPlus className="mr-2 size-4" />
                          Create Applicant Account
                        </>
                      )}
                    </Button>
                  </form>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
