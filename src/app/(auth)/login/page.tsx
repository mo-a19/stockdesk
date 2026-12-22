import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignInForm } from "@/components/app/auth-forms";
import { DemoRoleButtons } from "@/components/app/demo-buttons";
import { getUser } from "@/server/session";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage() {
  if (await getUser()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Log in</h1>
      <p className="mt-1 text-muted-foreground">
        New here?{" "}
        <Link href="/signup" className="font-medium text-primary underline underline-offset-4">
          Create a company
        </Link>
      </p>
      <SignInForm />
      <DemoRoleButtons />
    </>
  );
}
