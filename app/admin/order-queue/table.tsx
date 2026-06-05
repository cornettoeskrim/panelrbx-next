"use client";

import { useEffect, useState } from "react";

type QueueOrder = {
  id: number;
  panel_username: string;
  gamepass_link: string;
  gamepass_name: string | null;
  seller: string | null;
  price: number;
  note: string | null;
  status: "pending" | "success";
  message: string | null;
  created_at: string | null;
  done_at: string | null;
};

type QueueResponse = {
  status: boolean;
  message?: string;
  orders?: QueueOrder[];
  counts?: {
    total: number;
    pending: number;
    success: number;
  };
};

export function AdminOrderQueueTable() {
  const [filter, setFilter] = useState<"all" | "pending" | "success">("all");
  const [search, setSearch] = useState("");
  const [orders, setOrders] = useState<QueueOrder[]>([]);
  const [counts, setCounts] = useState({ total: 0, pending: 0, success: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ status: filter });
      if (search.trim()) params.set("search", search.trim());

      fetch(`/api/admin/order-queue?${params.toString()}`, {
        signal: controller.signal,
      })
        .then((res) => res.json())
        .then((data: QueueResponse) => {
          setOrders(data.status ? data.orders || [] : []);
          setCounts(data.counts || { total: 0, pending: 0, success: 0 });
          setError(data.status ? "" : data.message || "Gagal memuat queue");
          setLoading(false);
        })
        .catch((err: Error) => {
          if (err.name === "AbortError") return;
          setOrders([]);
          setError("Gagal memuat queue");
          setLoading(false);
        });
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [filter, search]);

  function refresh() {
    setLoading(true);
    setSearch((value) => value);
    const params = new URLSearchParams({ status: filter });
    if (search.trim()) params.set("search", search.trim());
    fetch(`/api/admin/order-queue?${params.toString()}`)
      .then((res) => res.json())
      .then((data: QueueResponse) => {
        setOrders(data.status ? data.orders || [] : []);
        setCounts(data.counts || { total: 0, pending: 0, success: 0 });
        setError(data.status ? "" : data.message || "Gagal memuat queue");
        setLoading(false);
      })
      .catch(() => {
        setOrders([]);
        setError("Gagal memuat queue");
        setLoading(false);
      });
  }

  return (
    <section className="ui-card mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Semua Orderan Queue</h1>
          <p className="mt-1 text-sm text-slate-500">Monitoring queue semua user tanpa proses cookie admin.</p>
        </div>
        <button className="ui-btn ui-btn-cyan" onClick={refresh} type="button">
          Refresh
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          className="ui-input min-w-[260px] flex-1"
          placeholder="Cari user, seller, gamepass, note, message"
          value={search}
          onChange={(event) => {
            setLoading(true);
            setSearch(event.target.value);
          }}
        />
        <div className="flex gap-2">
          <FilterButton active={filter === "all"} count={counts.total} label="Semua" onClick={() => setFilter("all")} />
          <FilterButton active={filter === "pending"} count={counts.pending} label="Pending" onClick={() => setFilter("pending")} />
          <FilterButton active={filter === "success"} count={counts.success} label="Success" onClick={() => setFilter("success")} />
        </div>
      </div>

      {error ? <div className="mt-3 text-sm text-red-300">{error}</div> : null}

      <div className="mt-4 overflow-x-auto">
        <table className="ui-table min-w-[1120px]">
          <thead>
            <tr>
              <th>Waktu</th>
              <th>User</th>
              <th>Seller</th>
              <th>Harga</th>
              <th>Gamepass</th>
              <th>Catatan</th>
              <th>Status</th>
              <th>Message</th>
              <th>Selesai</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="py-6 text-center text-slate-500" colSpan={9}>
                  Memuat...
                </td>
              </tr>
            ) : orders.length ? (
              orders.map((order) => (
                <tr key={order.id}>
                  <td className="ui-table-meta">{formatDate(order.created_at)}</td>
                  <td className="font-bold text-violet-300">{order.panel_username || "-"}</td>
                  <td>{order.seller || "-"}</td>
                  <td className="ui-table-price">{formatNumber(order.price)} RBX</td>
                  <td>
                    {order.gamepass_link ? (
                      <a className="ui-table-link" href={order.gamepass_link} rel="noreferrer" target="_blank">
                        {shortLink(order.gamepass_link)}
                      </a>
                    ) : (
                      "-"
                    )}
                  </td>
                  <td className="ui-table-meta">{order.note || "-"}</td>
                  <td>
                    <span
                      className={`ui-badge ui-badge-compact ${
                        order.status === "success"
                          ? "ui-badge-success"
                          : "ui-badge-warning"
                      }`}
                    >
                      {order.status === "success" ? "Success" : "Pending"}
                    </span>
                  </td>
                  <td className="ui-table-meta">{order.message || "-"}</td>
                  <td className="ui-table-meta">{formatDate(order.done_at)}</td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="py-6 text-center text-slate-500" colSpan={9}>
                  Tidak ada orderan queue
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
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

function shortLink(link: string) {
  const clean = link.replace("https://www.roblox.com/game-pass/", "");
  return clean.length > 42 ? `${clean.slice(0, 42)}...` : clean;
}
