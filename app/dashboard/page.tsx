import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/auth";
import { robloxRequest } from "@/lib/roblox";
import { AppShell } from "@/app/components/app-shell";
import { OrdersTable } from "./orders-table";
import { CookieForm } from "./cookie-form";
import { PackageActions } from "./package-actions";

export const dynamic = "force-dynamic";
export const revalidate = 0;

type DashboardData = {
  account: {
    username: string;
    role: string;
    package: string | null;
    expires_at: string | null | Date;
    locked: boolean;
  };
  roblox: {
    username: string;
    display_name: string;
    avatar: string;
    balance: number;
    is_premium: boolean;
    has_cookie: boolean;
  };
  stats: {
    total_orders: number;
    total_success: number;
    total_failed: number;
    total_robux: number;
    today_success: number;
    today_robux: number;
  };
};

type CookieRow = {
  cookie: string;
  roblox_username: string | null;
  display_name: string | null;
  avatar: string | null;
  balance: number | null;
  is_premium: number | null;
};

type RobloxAuth = {
  id?: number;
  name?: string;
  displayName?: string;
  errors?: Array<{ message?: string }>;
};

type RobloxBalance = {
  robux?: number;
  errors?: Array<{ message?: string }>;
};

async function loadLiveRobloxProfile(panelUsername: string, cookie: CookieRow | undefined) {
  if (!cookie?.cookie) {
    return emptyRobloxProfile();
  }

  const auth = await robloxRequest<RobloxAuth>(
    "https://users.roblox.com/v1/users/authenticated",
    cookie.cookie
  );

  if (auth.error || !auth.data || auth.data.errors?.length || !auth.data.id) {
    await db.execute("DELETE FROM cookies WHERE panel_username=?", [panelUsername]);
    return emptyRobloxProfile();
  }

  const balanceRes = await robloxRequest<RobloxBalance>(
    `https://economy.roblox.com/v1/users/${auth.data.id}/currency`,
    cookie.cookie
  );

  if (
    balanceRes.error ||
    balanceRes.status !== 200 ||
    !balanceRes.data ||
    balanceRes.data.errors?.length ||
    typeof balanceRes.data.robux !== "number"
  ) {
    await db.execute("DELETE FROM cookies WHERE panel_username=?", [panelUsername]);
    return emptyRobloxProfile();
  }

  const balance = Number(balanceRes.data.robux || 0);
  const robloxUsername = auth.data.name || cookie.roblox_username || "-";
  const displayName = auth.data.displayName || cookie.display_name || robloxUsername;

  await db.execute(
    `UPDATE cookies
     SET roblox_username=?, roblox_user_id=?, display_name=?, balance=?, is_active=1, updated_at=NOW()
     WHERE panel_username=?`,
    [robloxUsername, auth.data.id, displayName, balance, panelUsername]
  );

  return {
    username: robloxUsername,
    display_name: displayName,
    avatar: cookie.avatar || "",
    balance,
    is_premium: Number(cookie.is_premium || 0) === 1,
    has_cookie: true,
  };
}

function emptyRobloxProfile() {
  return {
    username: "-",
    display_name: "-",
    avatar: "",
    balance: 0,
    is_premium: false,
    has_cookie: false,
  };
}

async function loadDashboard(username: string, role: string): Promise<DashboardData> {
  const [accountRows] = await db.execute(
    `SELECT username, package, expires_at, is_active,
            (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
     FROM users
     WHERE username = ?
     LIMIT 1`,
    [username]
  );
  const account = (
    accountRows as Array<{
      username: string;
      package: string | null;
      expires_at: string | Date | null;
      is_active: number;
      is_expired: number;
    }>
  )[0];

  if (!account) redirect("/login");

  const [cookieRows] = await db.execute(
    `SELECT cookie, roblox_username, display_name, avatar, balance, is_premium
     FROM cookies
     WHERE panel_username = ?
     LIMIT 1`,
    [username]
  );
  const cookie = (cookieRows as CookieRow[])[0];
  const robloxProfile = await loadLiveRobloxProfile(username, cookie);

  const [statRows] = await db.execute(
    `SELECT
        COUNT(*) AS total_orders,
        SUM(status = 1) AS total_success,
        SUM(status = 0) AS total_failed,
        COALESCE(SUM(CASE WHEN status=1 THEN price END),0) AS total_robux,
        SUM(status=1 AND DATE(created_at)=CURDATE()) AS today_success,
        COALESCE(SUM(CASE WHEN status=1 AND DATE(created_at)=CURDATE() THEN price END),0) AS today_robux
     FROM orders
     WHERE panel_username = ?`,
    [username]
  );
  const stat = (
    statRows as Array<{
      total_orders: number | null;
      total_success: number | null;
      total_failed: number | null;
      total_robux: number | null;
      today_success: number | null;
      today_robux: number | null;
    }>
  )[0];

  const locked = Number(account.is_active) !== 1 || Number(account.is_expired) === 1;

  return {
    account: {
      username: account.username,
      role,
      package: account.package,
      expires_at: account.expires_at,
      locked,
    },
    roblox: robloxProfile,
    stats: {
      total_orders: Number(stat?.total_orders || 0),
      total_success: Number(stat?.total_success || 0),
      total_failed: Number(stat?.total_failed || 0),
      total_robux: Number(stat?.total_robux || 0),
      today_success: Number(stat?.today_success || 0),
      today_robux: Number(stat?.today_robux || 0),
    },
  };
}

export default async function DashboardPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");

  const data = await loadDashboard(user.username, user.role);

  return (
    <AppShell active="dashboard" subtitle="Ringkasan akun dan riwayat pesanan" title="Dashboard" user={user}>
      <section className="ui-alert mt-6">
        <p>- Proses sudah otomatis support menggunakan akun PLUS.</p>
        <p>- Bagian input Orderan sekarang bisa dari via link gamepass dan via username.</p>
         <p>- Bagian input Orderan sekarang OTOMATIS, jadi tiggal input link dan stock BOT akan jalan</p>
      </section>

      {!data.account.locked ? <CookieForm /> : null}

      <section className="mt-5 grid gap-4 lg:grid-cols-[1fr_380px]">
        <div className="ui-card">
          <div className="flex items-center gap-5">
            <div className="h-24 w-24 overflow-hidden rounded-full bg-slate-700">
              {data.roblox.has_cookie && data.roblox.avatar ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img className="h-full w-full object-cover" src={data.roblox.avatar} alt="Avatar" />
              ) : null}
            </div>
            <div>
              <div className="text-xl font-bold">
                {data.roblox.has_cookie ? data.roblox.display_name : "-"}
                {data.roblox.has_cookie && data.roblox.is_premium ? (
                  <span className="ui-badge ui-badge-warning ml-2">
                    PLUS
                  </span>
                ) : null}
              </div>
              <div className="mt-1 text-sm text-slate-400">@{data.roblox.has_cookie ? data.roblox.username : "-"}</div>
              <div className="ui-badge ui-badge-warning mt-4 pa">
                {formatNumber(data.roblox.has_cookie ? data.roblox.balance : 0)} RBX
              </div>
            </div>
          </div>
        </div>

        <div className="ui-card">
          <InfoRow label="Username" value={data.account.username} />
          <InfoRow label="Paket" value={data.account.package || "-"} />
          <InfoRow label="Aktif sampai" value={formatDate(data.account.expires_at)} />
          <PackageActions label={data.account.package ? "Perpanjang Paket" : "Beli Paket"} />
        </div>
      </section>

      {data.account.locked ? (
        <section className="ui-card mt-5 border-amber-300/20 bg-amber-300/10 text-sm text-amber-100">
          Akun belum aktif atau paket sudah expired. Fitur tools akan dibuka setelah paket aktif.
        </section>
      ) : null}

      <section className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Robux Terkirim" tone="info" value={`${formatNumber(data.stats.total_robux)} RBX`} />
        <StatCard title="Total Pesanan" tone="warning" value={formatNumber(data.stats.total_orders)} />
        <StatCard title="Robux Hari Ini" tone="violet" value={`${formatNumber(data.stats.today_robux)} RBX`} />
        <StatCard title="Pesanan Hari Ini" tone="danger" value={formatNumber(data.stats.today_success)} />
      </section>

      <OrdersTable
        totalSuccess={data.stats.total_success}
        totalFailed={data.stats.total_failed}
      />
    </AppShell>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="ui-info-row">
      <span className="text-slate-500">{label}</span>
      <span className="ui-badge ui-badge-muted">{value}</span>
    </div>
  );
}

function StatCard({ title, value, tone }: { title: string; value: string; tone: "info" | "warning" | "violet" | "danger" }) {
  const titleClass = {
    info: "text-cyan-300",
    warning: "text-amber-300",
    violet: "text-violet-300",
    danger: "text-pink-300",
  }[tone];

  return (
    <div className="ui-card">
      <div className={`text-sm font-semibold ${titleClass}`}>{title}</div>
      <div className="mt-3 text-2xl font-bold">{value}</div>
    </div>
  );
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

function formatDate(value: string | Date | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}
