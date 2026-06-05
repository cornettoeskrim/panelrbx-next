import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { UsersManager } from "./users-manager";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export default async function AdminUsersPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  return (
    <AppShell active="users" subtitle="Kelola status paket dan akses user" title="Manajemen User" user={user}>
      <UsersManager />
    </AppShell>
  );
}
