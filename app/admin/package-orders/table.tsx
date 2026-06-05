"use client";

import { useEffect, useState } from "react";

type PackageOrder = {
  order_id: string;
  panel_username: string;
  package: string;
  package_label: string;
  days: number;
  amount: number;
  status: "PENDING" | "PAID" | "EXPIRED" | "DENIED" | "CANCEL" | "FAILED";
  payment_type: string | null;
  redirect_url: string | null;
  midtrans_transaction_id: string | null;
  paid_at: string | null;
  created_at: string;
};

type PackageOrdersResponse = {
  status: boolean;
  message?: string;
  orders?: PackageOrder[];
  counts?: {
    total: number;
    pending: number;
    paid: number;
    failed: number;
  };
};

export function PackageOrdersTable() {
  const [orders, setOrders] = useState<PackageOrder[]>([]);
  const [counts, setCounts] = useState({ total: 0, pending: 0, paid: 0, failed: 0 });
  const [filter, setFilter] = useState<"all" | "PENDING" | "PAID" | "FAILED">("all");
  const [search, setSearch] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ scope: "all", limit: "200" });
      if (filter !== "all") params.set("status", filter);
      if (search.trim()) params.set("search", search.trim());

      fetch(`/api/package-orders?${params.toString()}`, { signal: controller.signal })
        .then((res) => res.json())
        .then((data: PackageOrdersResponse) => {
          setOrders(data.status ? data.orders || [] : []);
          setCounts(data.counts || { total: 0, pending: 0, paid: 0, failed: 0 });
          setError(data.status ? "" : data.message || "Gagal memuat transaksi paket");
          setLoading(false);
        })
        .catch((err: Error) => {
          if (err.name === "AbortError") return;
          setOrders([]);
          setError("Gagal memuat transaksi paket");
          setLoading(false);
        });
    }, 250);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [filter, refreshKey, search]);

  return (
    <section className="ui-card mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Semua Transaksi Pembelian Paket</h1>
          <p className="mt-1 text-sm text-slate-500">Monitoring order paket dari tabel package_orders.</p>
        </div>
        <button
          className="ui-btn ui-btn-cyan"
          onClick={() => {
            setLoading(true);
            setRefreshKey((value) => value + 1);
          }}
          type="button"
        >
          Refresh
        </button>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <input
          className="ui-input min-w-[260px] flex-1"
          placeholder="Cari order ID, user, paket, pembayaran"
          value={search}
          onChange={(event) => {
            setLoading(true);
            setSearch(event.target.value);
          }}
        />
        <div className="flex gap-2">
          <FilterButton active={filter === "all"} count={counts.total} label="Semua" onClick={() => setFilter("all")} />
          <FilterButton active={filter === "PENDING"} count={counts.pending} label="Pending" onClick={() => setFilter("PENDING")} />
          <FilterButton active={filter === "PAID"} count={counts.paid} label="Paid" onClick={() => setFilter("PAID")} />
          <FilterButton active={filter === "FAILED"} count={counts.failed} label="Failed" onClick={() => setFilter("FAILED")} />
        </div>
      </div>

      {error ? <div className="mt-3 text-sm text-red-300">{error}</div> : null}

      <div className="mt-4 overflow-x-auto">
        <table className="ui-table min-w-[1080px]">
          <thead>
            <tr>
              <th>Order ID</th>
              <th>User</th>
              <th>Paket</th>
              <th>Harga</th>
              <th>Status</th>
              <th>Pembayaran</th>
              <th>Tanggal</th>
              <th>Aksi</th>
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
                <tr key={order.order_id}>
                  <td className="ui-table-link">{order.order_id}</td>
                  <td className="font-bold text-violet-300">{order.panel_username || "-"}</td>
                  <td>
                    {order.package_label} <span className="text-xs text-slate-500">({Number(order.days)} hari)</span>
                  </td>
                  <td className="ui-table-price">Rp {formatNumber(order.amount)}</td>
                  <td>
                    <StatusBadge status={order.status} />
                  </td>
                  <td className="ui-table-meta">{order.payment_type || "-"}</td>
                  <td className="ui-table-meta">{order.created_at || "-"}</td>
                  <td>
                    {order.status === "PENDING" && order.redirect_url ? (
                      <a className="ui-btn ui-btn-action ui-btn-sm" href={order.redirect_url} rel="noreferrer" target="_blank">
                        Bayar
                      </a>
                    ) : (
                      <span className="text-xs text-slate-600">-</span>
                    )}
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="py-6 text-center text-slate-500" colSpan={8}>
                  Belum ada pemesanan paket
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

function StatusBadge({ status }: { status: PackageOrder["status"] }) {
  if (status === "PAID") {
    return <span className="ui-badge ui-badge-compact ui-badge-success">PAID</span>;
  }
  if (status === "PENDING") {
    return <span className="ui-badge ui-badge-compact ui-badge-warning">PENDING</span>;
  }
  return <span className="ui-badge ui-badge-compact ui-badge-danger">{status || "FAILED"}</span>;
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(Number(value || 0));
}
