import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { AppShell } from "@/app/components/app-shell";
import { AdminOrdersTable } from "./table";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type AdminStats = {
  total_users: number | null;
  total_robux_all: number | null;
  total_orders_all: number | null;
  total_success_all: number | null;
  total_failed_all: number | null;
  today_robux_all: number | null;
  today_orders_all: number | null;
};

async function loadStats() {
  const [rows] = await db.execute(
    `SELECT
        (SELECT COUNT(*) FROM users) AS total_users,
        COALESCE(SUM(CASE WHEN status=1 THEN price END), 0) AS total_robux_all,
        COUNT(*) AS total_orders_all,
        SUM(status = 1) AS total_success_all,
        SUM(status = 0) AS total_failed_all,
        COALESCE(SUM(CASE WHEN status=1 AND DATE(created_at)=CURDATE() THEN price END), 0) AS today_robux_all,
        SUM(status=1 AND DATE(created_at)=CURDATE()) AS today_orders_all
     FROM orders`
  );
  return (rows as AdminStats[])[0];
}

export default async function AdminPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");

  const stat = await loadStats();

  return (
    <AppShell active="admin" subtitle="Admin Overview" title="Admin Panel" user={user}>
      <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <StatCard title="Total User" value={formatNumber(stat?.total_users)} color="#a78bfa" />
          <StatCard title="Total Robux" value={`${formatNumber(stat?.total_robux_all)} RBX`} color="#00d4ff" />
          <StatCard title="Total Pesanan" value={formatNumber(stat?.total_orders_all)} color="#fbbf24" />
          <StatCard title="Pesanan Hari Ini" value={formatNumber(stat?.today_orders_all)} color="#f472b6" />
          <StatCard title="Robux Hari Ini" value={`${formatNumber(stat?.today_robux_all)} RBX`} color="#22c55e" />
      </section>

      <AdminOrdersTable
        totalAll={Number(stat?.total_orders_all || 0)}
        totalFailed={Number(stat?.total_failed_all || 0)}
        totalSuccess={Number(stat?.total_success_all || 0)}
      />
    </AppShell>
  );
}

function StatCard({ title, value, color }: { title: string; value: string; color: string }) {
  return (
    <div className="ui-card">
      <div className="text-sm font-semibold" style={{ color }}>
        {title}
      </div>
      <div className="mt-3 text-2xl font-bold">{value}</div>
    </div>
  );
}

function formatNumber(value: number | null | undefined) {
  return new Intl.NumberFormat("id-ID").format(Number(value || 0));
}
