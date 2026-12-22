import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Panel } from "@/components/app/page";
import { Button } from "@/components/ui/button";

export const metadata: Metadata = { title: "No access" };

export default function NoAccessPage() {
  return (
    <Panel>
      <EmptyState
        heading="h1"
        icon={Lock}
        title="Your role can't open that page"
        action={
          <Button asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        }
      >
        Ask an admin in your company if you need access.
      </EmptyState>
    </Panel>
  );
}
