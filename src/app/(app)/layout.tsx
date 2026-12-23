import { type NavUser, PhoneHeader, PhoneTabs, Sidebar } from "@/components/app/nav";
import { getDb } from "@/db";
import { countLowStock } from "@/server/services/reorder";
import { requireSession } from "@/server/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, workspace, ctx } = await requireSession();
  const navUser: NavUser = {
    name: user.name,
    email: user.email,
    role: ctx.role,
    company: workspace.name,
    lowStock: await countLowStock(await getDb(), ctx),
  };
  return (
    <>
      <a
        href="#main"
        className="sr-only z-50 rounded-lg bg-card px-4 py-2 font-medium focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Sidebar user={navUser} />
      <PhoneHeader user={navUser} />
      <main id="main" tabIndex={-1} className="outline-none px-4 pt-6 pb-28 md:ml-60 md:px-8 md:pt-8 md:pb-12">
        <div className="mx-auto max-w-6xl">
          {workspace.isDemo && (
            <p className="mb-6 rounded-lg bg-warning-soft px-4 py-2.5 text-sm text-warning">
              Shared demo company. Changes are reset every day.
            </p>
          )}
          {children}
        </div>
      </main>
      <PhoneTabs user={navUser} />
    </>
  );
}
