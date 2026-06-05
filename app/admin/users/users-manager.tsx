"use client";

import { useCallback, useEffect, useState } from "react";

type AdminUser = {
  id: number;
  username: string;
  role: "admin" | "user";
  is_active: number;
  last_login: string | null;
  last_ip: string | null;
  package: string | null;
  expires_at: string | null;
  total_orders: number;
  success_orders: number;
  total_robux: number;
};

type UsersResponse = {
  status: boolean;
  message?: string;
  data?: AdminUser[];
  total?: number;
  page?: number;
  limit?: number;
  self?: string;
};

type ActionResponse = {
  status: boolean;
  message: string;
};

export function UsersManager() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [self, setSelf] = useState("");
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [extendUser, setExtendUser] = useState<string | null>(null);
  const [extendDays, setExtendDays] = useState("7");

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: String(page) });
    if (search.trim()) params.set("search", search.trim());

    const res = await fetch(`/api/admin/users?${params.toString()}`);
    const data = (await res.json().catch(() => null)) as UsersResponse | null;
    setUsers(data?.status ? data.data || [] : []);
    setTotal(data?.status ? Number(data.total || 0) : 0);
    setSelf(data?.self || "");
    setLoading(false);
  }, [page, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadUsers();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadUsers]);

  const maxPage = Math.max(1, Math.ceil(total / 20));

  async function runAction(action: string, username: string, extra: Record<string, unknown> = {}) {
    const res = await fetch("/api/admin/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, username, ...extra }),
    });
    const data = (await res.json().catch(() => null)) as ActionResponse | null;
    setMessage({ ok: Boolean(data?.status), text: data?.message || "Gagal memproses action" });
    if (data?.status) await loadUsers();
  }

  async function deleteUser(username: string) {
    if (!confirm(`Hapus user "${username}"? Cookie dan settings akan dihapus, riwayat order tetap disimpan.`)) return;
    await runAction("delete", username);
  }

  async function submitExtend() {
    if (!extendUser) return;
    const days = Number(extendDays);
    if (!days || days < 1 || days > 3650) {
      setMessage({ ok: false, text: "Jumlah hari tidak valid (1-3650)" });
      return;
    }
    await runAction("extend", extendUser, { days });
    setExtendUser(null);
  }

  return (
    <section className="ui-card mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Daftar User Terdaftar</h1>
          <p className="mt-1 text-sm text-slate-500">Kelola status paket dan akses user.</p>
        </div>
        <div className="ui-badge ui-badge-violet min-h-10 px-3 text-sm">
          {formatNumber(total)} user
        </div>
      </div>

      <input
        className="ui-input mt-4 w-full"
        placeholder="Cari username"
        value={search}
        onChange={(event) => {
          setPage(1);
          setLoading(true);
          setSearch(event.target.value);
        }}
      />

      {message ? (
        <div className={`mt-3 text-sm ${message.ok ? "text-emerald-300" : "text-red-300"}`}>{message.text}</div>
      ) : null}

      <div className="mt-4 overflow-x-auto">
        <table className="ui-table min-w-[1180px]">
          <thead>
            <tr>
              <th>Username</th>
              <th>Role</th>
              <th>Paket</th>
              <th>Status</th>
              <th>Berlaku Hingga</th>
              <th>Success</th>
              <th>Total</th>
              <th>Total Robux</th>
              <th>Last Login</th>
              <th>Last IP</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="py-6 text-center text-slate-500" colSpan={11}>
                  Memuat...
                </td>
              </tr>
            ) : users.length ? (
              users.map((user) => {
                const isSelf = user.username === self;
                return (
                  <tr key={user.id}>
                    <td className="font-bold text-white">{user.username}</td>
                    <td>
                      <Badge color={user.role === "admin" ? "violet" : "slate"}>{user.role === "admin" ? "Admin" : "User"}</Badge>
                    </td>
                    <td>
                      <PackageBadge value={user.package} />
                    </td>
                    <td>
                      <Badge color={Number(user.is_active) === 1 ? "green" : "red"}>
                        {Number(user.is_active) === 1 ? "Aktif" : "Nonaktif"}
                      </Badge>
                    </td>
                    <td className="ui-table-meta">{formatExpiry(user.expires_at, user.is_active)}</td>
                    <td className="font-bold text-emerald-300">{formatNumber(user.success_orders)}</td>
                    <td className="ui-table-price">{formatNumber(user.total_orders)}</td>
                    <td className="font-bold text-cyan-300">{formatNumber(user.total_robux)} RBX</td>
                    <td className="ui-table-meta">{formatDate(user.last_login)}</td>
                    <td className="ui-table-meta">{user.last_ip || "-"}</td>
                    <td>
                      {isSelf ? (
                        <span className="text-xs text-slate-600">-</span>
                      ) : (
                        <div className="flex gap-2">
                          <button
                            className="ui-btn ui-btn-action ui-btn-action-cyan ui-btn-sm"
                            onClick={() => runAction("toggle_status", user.username)}
                            type="button"
                          >
                            {Number(user.is_active) === 1 ? "Nonaktifkan" : "Aktifkan"}
                          </button>
                          <button
                            className="ui-btn ui-btn-action ui-btn-action-warning ui-btn-sm"
                            onClick={() => {
                              setExtendUser(user.username);
                              setExtendDays("7");
                            }}
                            type="button"
                          >
                            Perpanjang
                          </button>
                          <button
                            className="ui-btn ui-btn-action ui-btn-action-danger ui-btn-sm"
                            onClick={() => deleteUser(user.username)}
                            type="button"
                          >
                            Hapus
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td className="py-6 text-center text-slate-500" colSpan={11}>
                  Tidak ada user
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {Array.from({ length: Math.min(7, maxPage) }, (_, index) => {
          const start = Math.max(1, Math.min(page - 2, maxPage - 6));
          const item = start + index;
          if (item > maxPage) return null;
          return (
            <button
              className={`ui-filter ${item === page ? "ui-filter-active" : ""}`}
              key={item}
              onClick={() => setPage(item)}
              type="button"
            >
              {item}
            </button>
          );
        })}
      </div>

      {extendUser ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5" onClick={() => setExtendUser(null)}>
          <div className="ui-card w-full max-w-sm bg-[#131326]" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Perpanjang Paket</h2>
              <button className="text-slate-500 hover:text-white" onClick={() => setExtendUser(null)} type="button">
                X
              </button>
            </div>
            <p className="mt-2 text-sm text-slate-400">
              User: <span className="font-bold text-white">{extendUser}</span>
            </p>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {[
                ["1", "+1 Hari"],
                ["7", "+7 Hari"],
                ["30", "+1 Bulan"],
                ["custom", "Custom"],
              ].map(([value, label]) => (
                <button
                  className={`ui-option-card text-center text-sm font-bold ${extendDays === value ? "ui-option-card-active" : ""}`}
                  key={value}
                  onClick={() => setExtendDays(value)}
                  type="button"
                >
                  {label}
                </button>
              ))}
            </div>
            {extendDays === "custom" ? (
              <input
                className="ui-input mt-3 w-full"
                max={3650}
                min={1}
                onChange={(event) => setExtendDays(event.target.value)}
                placeholder="Jumlah hari"
                type="number"
              />
            ) : null}
            <button className="ui-btn ui-btn-cyan mt-4 w-full" onClick={submitExtend} type="button">
              Perpanjang
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function Badge({ children, color }: { children: React.ReactNode; color: "green" | "red" | "slate" | "violet" }) {
  const classes = {
    green: "ui-badge-success",
    red: "ui-badge-danger",
    slate: "ui-badge-muted",
    violet: "ui-badge-violet",
  };
  return <span className={`ui-badge ui-badge-compact ${classes[color]}`}>{children}</span>;
}

function PackageBadge({ value }: { value: string | null }) {
  const label: Record<string, string> = { "1day": "1 Hari", "7days": "7 Hari", "30days": "1 Bulan", custom: "Custom" };
  return <Badge color="violet">{label[value || ""] || "-"}</Badge>;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(Number(value || 0));
}

function formatDate(value: string | null) {
  if (!value) return "-";
  return new Intl.DateTimeFormat("id-ID", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatExpiry(value: string | null, active: number) {
  if (value) return formatDate(value);
  return Number(active) === 1 ? "Tanpa batas" : "-";
}
