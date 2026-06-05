import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { MyPackageOrdersTable } from "./table";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function PackageOrdersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <AppShell active="package-orders" subtitle="Riwayat pemesanan paket saya" title="Riwayat Paket" user={user}>
      <MyPackageOrdersTable />
    </AppShell>
  );
}
