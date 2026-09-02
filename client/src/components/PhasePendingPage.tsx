import { PageHeader } from "./PageHeader";
import { Construction } from "lucide-react";

interface PhasePendingPageProps {
  title: string;
  description: string;
  phase: string;
}

export function PhasePendingPage({ title, description, phase }: PhasePendingPageProps) {
  return (
    <div>
      <PageHeader title={title} description={description} />
      <div className="border border-dashed border-border rounded-lg p-10 flex flex-col items-center justify-center text-center gap-3 bg-card">
        <Construction className="text-muted-foreground" size={28} />
        <p className="text-sm font-medium">This module is scheduled for {phase}</p>
        <p className="text-xs text-muted-foreground max-w-md">
          The route, layout, and navigation entry are wired up now. The full
          feature — data tables, charts, and AI analysis — will be built in
          its dedicated build phase.
        </p>
      </div>
    </div>
  );
}
