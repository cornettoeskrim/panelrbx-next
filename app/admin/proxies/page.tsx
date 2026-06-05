import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { ProxyManager } from "./proxy-manager";

export default async function ProxiesPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  return (
    <AppShell active="proxies" subtitle="Proxy Manager" title="Proxy Manager" user={user}>
      <ProxyManager />
    </AppShell>
  );
}
