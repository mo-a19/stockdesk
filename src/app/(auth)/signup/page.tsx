import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SignUpForm } from "@/components/app/auth-forms";
import { getUser } from "@/server/session";

export const metadata: Metadata = { title: "Create a company" };

export default async function SignUpPage() {
  if (await getUser()) redirect("/dashboard");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Create a company</h1>
      <p className="mt-1 text-muted-foreground">
        You&apos;ll be its admin. Already have an account?{" "}
        <Link href="/login" className="font-medium text-primary underline underline-offset-4">
          Log in
        </Link>
      </p>
      <SignUpForm />
    </>
  );
}
