import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { GamepassIdTool } from "./tool";

export default async function GamepassIdPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <AppShell active="gamepass-id" subtitle="Cek validitas dan harga gamepass dari link atau ID" title="Gamepass By Id" user={user}>
      <GamepassIdTool />
    </AppShell>
  );
}
