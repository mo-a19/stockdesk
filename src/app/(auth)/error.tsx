"use client";

import { Button } from "@/components/ui/button";

export default function AuthError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">This page didn&apos;t load</h1>
      <p className="mt-1 text-muted-foreground">Please try again in a moment.</p>
      <Button onClick={reset} className="mt-6 self-start">
        Try again
      </Button>
    </>
  );
}
