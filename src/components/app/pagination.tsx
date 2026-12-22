import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

export function Pagination({ page, pages, href }: { page: number; pages: number; href: (page: number) => string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label="Pages" className="flex items-center justify-between gap-3 border-t px-4 py-3 sm:px-5">
      <PageLink label="Previous" href={page > 1 ? href(page - 1) : null} before />
      <span className="text-sm text-muted-foreground">
        Page {page} of {pages}
      </span>
      <PageLink label="Next" href={page < pages ? href(page + 1) : null} />
    </nav>
  );
}

function PageLink({ label, href, before }: { label: string; href: string | null; before?: boolean }) {
  const content = (
    <>
      {before && <ChevronLeft aria-hidden="true" />}
      {label}
      {!before && <ChevronRight aria-hidden="true" />}
    </>
  );
  if (!href) {
    return (
      <Button variant="outline" size="sm" disabled>
        {content}
      </Button>
    );
  }
  return (
    <Button asChild variant="outline" size="sm">
      <Link href={href}>{content}</Link>
    </Button>
  );
}
