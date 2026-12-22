import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { SetupForm } from "@/components/app/auth-forms";
import { Button } from "@/components/ui/button";
import { signOut } from "@/server/actions/auth";
import { getSession, getUser } from "@/server/session";

export const metadata: Metadata = { title: "Set up your company" };

export default async function SetupPage() {
  const user = await getUser();
  if (!user) redirect("/login");
  if (await getSession()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Set up your company</h1>
      <p className="mt-1 text-muted-foreground">
        You&apos;re logged in as {user.email}, but you don&apos;t belong to a company yet.
      </p>
      <SetupForm />
      <form action={signOut} className="mt-3">
        <Button type="submit" variant="ghost" className="w-full">
          Log out
        </Button>
      </form>
    </>
  );
}
