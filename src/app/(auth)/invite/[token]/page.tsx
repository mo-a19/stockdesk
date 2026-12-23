import type { Metadata } from "next";
import Link from "next/link";
import { JoinForm, JoinSignUpForm } from "@/components/app/auth-forms";
import { Button } from "@/components/ui/button";
import { getDb } from "@/db";
import { roleLabels } from "@/lib/permissions";
import { signOut } from "@/server/actions/auth";
import { findInvite } from "@/server/services/team";
import { getSession, getUser } from "@/server/session";

export const metadata: Metadata = {
  title: "Join a company",
  robots: { index: false },
  // The address holds the secret of the link, so it is never passed on to other sites.
  referrer: "no-referrer",
};

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const user = await getUser();
  const invite = token.length <= 100 ? await findInvite(await getDb(), token) : null;
  const session = await getSession();

  if (!invite) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">This link doesn&apos;t work any more</h1>
        <p className="mt-1 text-muted-foreground">
          It was used, removed or is too old. Ask the person who sent it for a new one.
        </p>
        <Button asChild className="mt-6 self-start">
          <Link href={session ? "/dashboard" : "/login"}>{session ? "Go to dashboard" : "Log in"}</Link>
        </Button>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Join {invite.company}</h1>
      <p className="mt-1 text-muted-foreground">Your role will be {roleLabels[invite.role].toLowerCase()}.</p>
      {session ? (
        <>
          <p className="mt-6 rounded-lg bg-warning-soft px-4 py-3 text-warning">
            You&apos;re logged in as {user?.email}, which already belongs to {session.workspace.name}. A login can only
            belong to one company. Log out and open the link again to join with another email.
          </p>
          <form action={signOut} className="mt-4">
            <Button type="submit" variant="outline">
              Log out
            </Button>
          </form>
        </>
      ) : user ? (
        <JoinForm token={token} email={user.email} />
      ) : (
        <>
          <JoinSignUpForm token={token} />
          <p className="mt-6 text-sm text-muted-foreground">
            Already have a login without a company?{" "}
            <Link href="/login" className="font-medium text-primary underline underline-offset-4">
              Log in
            </Link>
            , then open this link again.
          </p>
        </>
      )}
    </>
  );
}
