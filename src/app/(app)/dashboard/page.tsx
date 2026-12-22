import type { Metadata } from "next";
import { PageHeader } from "@/components/app/page";
import { requireSession } from "@/server/session";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const { user, workspace } = await requireSession();
  return <PageHeader title={workspace.name} description={`Welcome, ${user.name}.`} />;
}
