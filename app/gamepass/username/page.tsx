import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { GamepassUsernameTool } from "./tool";

export default async function GamepassUsernamePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <AppShell active="gamepass-username" subtitle="Cari gamepass dari username Roblox" title="Gamepass By Username" user={user}>
      <GamepassUsernameTool />
    </AppShell>
  );
}
