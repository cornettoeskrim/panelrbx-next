import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { PackageOrdersTable } from "./table";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminPackageOrdersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  return (
    <AppShell active="admin-package-orders" subtitle="Riwayat Paket Admin" title="Riwayat Paket" user={user}>
      <PackageOrdersTable />
    </AppShell>
  );
}
