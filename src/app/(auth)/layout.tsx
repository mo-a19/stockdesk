import Link from "next/link";
import dashboardDark from "@/assets/landing/dashboard-dark.webp";
import dashboardLight from "@/assets/landing/dashboard-light.webp";
import { Logo } from "@/components/app/logo";
import { Screenshot } from "@/components/app/screenshot";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="landing grid min-h-dvh bg-background text-foreground lg:grid-cols-2">
      <main className="flex flex-col px-5 py-6 sm:px-10">
        <Link href="/" className="self-start">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">{children}</div>
      </main>
      <aside
        aria-label="About StockDesk"
        className="sticky top-3 m-3 hidden h-[calc(100dvh-1.5rem)] flex-col overflow-hidden rounded-3xl bg-(--tint-sky) pt-14 pl-14 lg:flex"
      >
        <p className="max-w-md pr-10 text-4xl leading-tight font-semibold tracking-tight text-balance">
          Know what to order, when, and what it really costs
        </p>
        <p className="mt-4 pr-10">A personal demo project. All companies and people are made up.</p>
        <Screenshot
          light={dashboardLight}
          dark={dashboardDark}
          alt=""
          sizes="1000px"
          className="mt-12 w-[62rem] rounded-r-none rounded-b-none border-r-0 border-b-0 shadow-2xl shadow-black/20"
        />
      </aside>
    </div>
  );
}
