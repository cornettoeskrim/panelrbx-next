import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { AutopayTool } from "./autopay-tool";

export default async function AutopayPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <AppShell active="autopay" subtitle="Gamepass Autopay" title="Gamepass Autopay" user={user}>
      <AutopayTool />
    </AppShell>
  );
}
