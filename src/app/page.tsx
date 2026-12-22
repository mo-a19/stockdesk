import Link from "next/link";
import { TryDemoButton } from "@/components/app/demo-buttons";
import { Logo } from "@/components/app/logo";
import { Button } from "@/components/ui/button";

export default function LandingPage() {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-8">
        <Logo />
        <Button asChild variant="ghost">
          <Link href="/login">Log in</Link>
        </Button>
      </header>
      <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-16 sm:px-8">
        <h1 className="max-w-2xl text-4xl leading-tight font-semibold tracking-tight sm:text-5xl">
          Know what you have, where it is, and what it really cost.
        </h1>
        <p className="mt-5 max-w-xl text-lg text-muted-foreground">
          StockDesk tracks stock and purchase orders for small businesses that buy from suppliers and keep
          goods in more than one place.
        </p>
        <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-start">
          <TryDemoButton className="w-full" />
          <Button asChild size="lg" variant="outline">
            <Link href="/signup">Create a company</Link>
          </Button>
        </div>
      </main>
      <footer className="mx-auto w-full max-w-6xl px-4 py-6 text-sm text-muted-foreground sm:px-8">
        A personal demo project. All companies and people are made up.
      </footer>
    </div>
  );
}
