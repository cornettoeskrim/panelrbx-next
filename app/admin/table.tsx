"use client";

import { useCallback, useEffect, useState } from "react";

type OrderRow = {
  id: number;
  panel_username: string;
  roblox_username: string | null;
  gamepass_link: string;
  seller: string | null;
  price: number;
  status: number;
  message: string | null;
  created_at: string;
};

type OrdersResponse = {
  status: boolean;
  total: number;
  page: number;
  limit: number;
  orders: OrderRow[];
};

export function AdminOrdersTable({
  totalAll,
  totalFailed,
  totalSuccess,
}: {
  totalAll: number;
  totalFailed: number;
  totalSuccess: number;
}) {
  const [filter, setFilter] = useState<"all" | "1" | "0">("all");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ all: "1", page: String(page), limit: "15" });
    if (filter !== "all") params.set("status", filter);
    if (search.trim()) params.set("search", search.trim());

    const res = await fetch(`/api/orders?${params.toString()}`);
    const data = (await res.json().catch(() => null)) as OrdersResponse | null;
    setOrders(data?.status ? data.orders || [] : []);
    setTotal(data?.status ? Number(data.total || 0) : 0);
    setLoading(false);
  }, [filter, page, search]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadOrders();
    }, 250);
    return () => clearTimeout(timer);
  }, [loadOrders]);

  const maxPage = Math.max(1, Math.ceil(total / 15));

  return (
    <section className="ui-card mt-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">Riwayat Pesanan Semua User</h2>
          <p className="mt-1 text-sm text-slate-500">Monitoring transaksi global dari tabel orders.</p>
        </div>
        <div className="flex gap-2">
          <FilterButton active={filter === "all"} count={totalAll} label="Semua" onClick={() => changeFilter("all")} />
          <FilterButton active={filter === "1"} count={totalSuccess} label="Success" onClick={() => changeFilter("1")} />
          <FilterButton active={filter === "0"} count={totalFailed} label="Failed" onClick={() => changeFilter("0")} />
        </div>
      </div>

      <input
        className="ui-input mt-4 w-full"
        placeholder="Cari user, seller, sender, gamepass, message"
        value={search}
        onChange={(event) => {
          setPage(1);
          setLoading(true);
          setSearch(event.target.value);
        }}
      />

      <div className="mt-4 overflow-x-auto">
        <table className="ui-table min-w-[1040px]">
          <thead>
            <tr>
              <th>Tanggal</th>
              <th>User</th>
              <th>Seller</th>
              <th>Price</th>
              <th>Gamepass</th>
              <th>Status</th>
              <th>Sender</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="py-6 text-center text-slate-500" colSpan={8}>
                  Memuat...
                </td>
              </tr>
            ) : orders.length ? (
              orders.map((order) => (
                <tr key={order.id}>
                  <td className="ui-table-meta">{order.created_at}</td>
                  <td className="font-bold text-violet-300">{order.panel_username || "-"}</td>
                  <td>{order.seller || "-"}</td>
                  <td className="ui-table-price">{formatNumber(order.price)} RBX</td>
                  <td>
                    <a className="ui-table-link" href={order.gamepass_link} rel="noreferrer" target="_blank">
                      {shortLink(order.gamepass_link)}
                    </a>
                  </td>
                  <td>
                    <span
                      className={`ui-badge ui-badge-compact ${
                        Number(order.status) === 1 ? "ui-badge-success" : "ui-badge-danger"
                      }`}
                    >
                      {Number(order.status) === 1 ? "SUCCESS" : "FAILED"}
                    </span>
                  </td>
                  <td>
                    <span className="ui-badge ui-badge-compact ui-badge-info">
                      {order.roblox_username || "-"}
                    </span>
                  </td>
                  <td className="ui-table-meta">{order.message || "-"}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="py-6 text-center text-slate-500" colSpan={8}>
                  Tidak ada pesanan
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
    </section>
  );

  function changeFilter(next: "all" | "1" | "0") {
    setFilter(next);
    setPage(1);
    setLoading(true);
  }
}

function FilterButton({
  active,
  count,
  label,
  onClick,
}: {
  active: boolean;
  count: number;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      className={`ui-filter ${active ? "ui-filter-active" : ""}`}
      onClick={onClick}
      type="button"
    >
      {label} <span className="text-slate-500">{formatNumber(count)}</span>
    </button>
  );
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(Number(value || 0));
}

function shortLink(link: string) {
  const clean = link.replace("https://www.roblox.com/game-pass/", "");
  return clean.length > 32 ? `${clean.slice(0, 32)}...` : clean;
}
