import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/app/page";
import { NameForm, PasswordForm } from "@/components/app/settings-forms";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Your login" };

export default async function AccountPage() {
  const { ctx, user } = await requireSession();
  return (
    <div className="max-w-xl">
      <PageHeader title="Your login" description={`You log in with ${user.email}.`} />
      {ctx.isDemo ? (
        <Panel>
          <p className="p-4 text-muted-foreground sm:p-5">
            Everyone shares the demo logins, so their name and password can&apos;t be changed.
          </p>
        </Panel>
      ) : (
        <div className="flex flex-col gap-4">
          <Panel title="Name">
            <NameForm name={user.name} />
          </Panel>
          <Panel title="Password">
            <PasswordForm />
          </Panel>
        </div>
      )}
    </div>
  );
}
