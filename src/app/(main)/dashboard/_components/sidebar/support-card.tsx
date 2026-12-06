import { ShieldCheck } from "lucide-react";

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export function SupportCard() {
  return (
    <Card size="sm" className="overflow-hidden shadow-none group-data-[collapsible=icon]:hidden">
      <CardHeader className="min-w-0 px-4">
        <CardTitle className="flex items-center gap-1.5 text-sm">
          <ShieldCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
          <span>Ethical AI Guardrails</span>
        </CardTitle>
        <CardDescription className="text-xs leading-relaxed">
          Grounded CV extraction, duplicate prevention, bias-free 0–100 rubric scoring, and human-in-the-loop review.
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
