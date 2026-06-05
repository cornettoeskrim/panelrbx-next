import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { OrderQueueTool } from "./order-queue-tool";

export default async function OrderQueuePage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  return (
    <AppShell active="order-queue" subtitle="Input dan monitoring orderan queue" title="Input Orderan" user={user}>
      <OrderQueueTool />
    </AppShell>
  );
}
