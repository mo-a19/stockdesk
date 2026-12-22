import { SearchX } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/app/page";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-[60dvh] items-center justify-center">
      <EmptyState
        heading="h1"
        icon={SearchX}
        title="We couldn't find that page"
        action={
          <Button asChild>
            <Link href="/dashboard">Go to dashboard</Link>
          </Button>
        }
      >
        The link may be old, or the item may have been removed.
      </EmptyState>
    </main>
  );
}
