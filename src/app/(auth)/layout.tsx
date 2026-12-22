import Link from "next/link";
import { Logo } from "@/components/app/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground lg:flex">
        <Link href="/" className="text-sidebar-accent-foreground">
          <Logo />
        </Link>
        <p className="max-w-sm text-3xl leading-snug font-medium tracking-tight text-balance text-sidebar-accent-foreground">
          Know what you have, where it is, and what it really cost.
        </p>
        <p className="text-sm">A personal demo project. All companies and people are made up.</p>
      </aside>
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="self-start lg:hidden">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
    </div>
  );
}
