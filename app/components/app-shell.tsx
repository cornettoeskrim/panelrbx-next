import Link from "next/link";
import { db } from "@/lib/db";
import { SessionUser } from "@/lib/auth";
import { LogoutButton } from "./logout-button";

type AppShellProps = {
  active: string;
  children: React.ReactNode;
  subtitle?: string;
  title: string;
  user: SessionUser;
};

async function isLocked(username: string) {
  const [rows] = await db.execute(
    `SELECT is_active, (expires_at IS NOT NULL AND expires_at < NOW()) AS is_expired
     FROM users
     WHERE username=?
     LIMIT 1`,
    [username]
  );
  const account = (rows as Array<{ is_active: number; is_expired: number }>)[0];
  return !account || Number(account.is_active) !== 1 || Number(account.is_expired) === 1;
}

export async function AppShell({ active, children, subtitle, title, user }: AppShellProps) {
  const locked = await isLocked(user.username);

  return (
    <main className="min-h-screen bg-[#0b0b14] text-white">
      <div className="flex min-h-screen">
        <Sidebar active={active} locked={locked} role={user.role} />

        <div className="min-w-0 flex-1 px-5 py-6 lg:px-10">
          <header className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <h1 className="text-2xl font-bold">{title}</h1>
              {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
            </div>
            <div className="flex items-center gap-3">
              <div className="ui-btn ui-btn-soft">
                {user.username} <span className="text-slate-500">({user.role})</span>
              </div>
              <LogoutButton />
            </div>
          </header>

          {children}
        </div>
      </div>
    </main>
  );
}

function Sidebar({ active, locked, role }: { active: string; locked: boolean; role: string }) {
  return (
    <aside className="hidden w-[250px] shrink-0 border-r border-white/5 bg-[#10101f] px-5 py-7 lg:block">
      <div className="text-2xl font-bold tracking-wide text-[#00d4ff]">SKYRBX</div>

      <nav className="mt-2 space-y-2">
        <NavGroup title="Utama">
          <SideLink active={active === "dashboard"} href="/dashboard">
            Dashboard
          </SideLink>
          <SideLink active={active === "package-orders"} href="/package-orders">
            Riwayat Paket
          </SideLink>
        </NavGroup>

        <NavGroup title="Order">
          <SideLink active={active === "order-queue"} disabled={locked} href="/order-queue">
            Input Orderan
          </SideLink>
        </NavGroup>

        <NavGroup title="Gamepass">
          <SideLink active={active === "autopay"} disabled={locked} href="/autopay">
            Gamepass Autopay
          </SideLink>
          <SideLink active={active === "gamepass-id"} disabled={locked} href="/gamepass/id">
            Gamepass By Id
          </SideLink>
          <SideLink active={active === "gamepass-username"} disabled={locked} href="/gamepass/username">
            Gamepass By Username
          </SideLink>
        </NavGroup>

        {role === "admin" ? (
          <NavGroup title="Admin">
            <SideLink active={active === "admin"} href="/admin">
              Admin Panel
            </SideLink>
            <SideLink active={active === "users"} href="/admin/users">
              Manajemen User
            </SideLink>
            <SideLink active={active === "admin-queue"} href="/admin/order-queue">
              Semua Orderan Queue
            </SideLink>
            <SideLink active={active === "admin-package-orders"} href="/admin/package-orders">
              Riwayat Paket Admin
            </SideLink>
            <SideLink active={active === "proxies"} href="/admin/proxies">
              Proxy Manager
            </SideLink>
          </NavGroup>
        ) : null}
      </nav>
    </aside>
  );
}

function NavGroup({ children, title }: { children: React.ReactNode; title: string }) {
  return (
    <div className="border-b border-white/10 pb-6 last:border-0">
      <div className="mb-3 px-4 text-[11px] font-bold uppercase tracking-[0.22em] text-slate-600">{title}</div>
      <div className="space-y-1">{children}</div>
    </div>
  );
}

function SideLink({
  active = false,
  children,
  disabled = false,
  href,
}: {
  active?: boolean;
  children: React.ReactNode;
  disabled?: boolean;
  href: string;
}) {
  if (disabled) {
    return <span className="block rounded-[10px] px-4 py-2.5 font-medium text-slate-700">{children}</span>;
  }

  return (
    <Link
      className={`block rounded-[10px] px-4 py-2.5 font-medium ${
        active
          ? "bg-[linear-gradient(135deg,#00d4ff,#7a5cff)] text-white"
          : "text-slate-400 hover:bg-white/[0.05] hover:text-white"
      }`}
      href={href}
    >
      {children}
    </Link>
  );
}
