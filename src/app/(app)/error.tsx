"use client";

import { TriangleAlert } from "lucide-react";
import { EmptyState, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";

export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <Panel>
      <EmptyState
        heading="h1"
        icon={TriangleAlert}
        title="This page didn't load"
        action={<Button onClick={reset}>Try again</Button>}
      >
        Your saved data is safe. If it keeps happening, check that the database is running.
      </EmptyState>
    </Panel>
  );
}
