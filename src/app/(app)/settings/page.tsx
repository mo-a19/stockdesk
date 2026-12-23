import type { Metadata } from "next";
import { PageHeader, Panel } from "@/components/app/page";
import { CompanyForm, DeleteCompanyForm } from "@/components/app/settings-forms";
import { getDb } from "@/db";
import { canChangeCurrency } from "@/server/services/settings";
import { requirePageAccess } from "@/server/session";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { ctx, workspace } = await requirePageAccess("settings.manage");
  const { name, email, phone, address, taxNumber, currency } = workspace;
  return (
    <div className="max-w-3xl">
      <PageHeader title="Settings" description="Your company details are printed on every purchase order." />
      <div className="flex flex-col gap-4">
        <Panel title="Company">
          <CompanyForm
            company={{ name, email, phone, address, taxNumber, currency }}
            canChangeCurrency={await canChangeCurrency(await getDb(), ctx)}
          />
        </Panel>
        <Panel title="Delete company">
          {ctx.isDemo ? (
            <p className="p-4 text-muted-foreground sm:p-5">The demo company can&apos;t be deleted.</p>
          ) : (
            <DeleteCompanyForm name={name} />
          )}
        </Panel>
      </div>
    </div>
  );
}
