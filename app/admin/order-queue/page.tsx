import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { AdminOrderQueueTable } from "./table";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminOrderQueuePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  return (
    <AppShell active="admin-queue" subtitle="Semua orderan queue user" title="Semua Orderan Queue" user={user}>
      <AdminOrderQueueTable />
    </AppShell>
  );
}
