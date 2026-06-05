"use client";

import { useEffect, useState } from "react";

type PackageOrder = {
  order_id: string;
  package_label: string;
  days: number;
  amount: number;
  status: "PENDING" | "PAID" | "EXPIRED" | "DENIED" | "CANCEL" | "FAILED";
  payment_type: string | null;
  redirect_url: string | null;
  created_at: string;
};

type PackageOrdersResponse = {
  status: boolean;
  message?: string;
  orders?: PackageOrder[];
};

export function MyPackageOrdersTable() {
  const [orders, setOrders] = useState<PackageOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadOrders() {
    setLoading(true);
    const res = await fetch("/api/package-orders?limit=50");
    const data = (await res.json().catch(() => null)) as PackageOrdersResponse | null;
    setOrders(data?.status ? data.orders || [] : []);
    setError(data?.status ? "" : data?.message || "Gagal memuat riwayat paket");
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;
    fetch("/api/package-orders?limit=50")
      .then((res) => res.json())
      .then((data: PackageOrdersResponse) => {
        if (cancelled) return;
        setOrders(data?.status ? data.orders || [] : []);
        setError(data?.status ? "" : data?.message || "Gagal memuat riwayat paket");
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setOrders([]);
        setError("Gagal memuat riwayat paket");
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="ui-card mt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold">Riwayat Pemesanan Paket Saya</h1>
          <p className="mt-1 text-sm text-slate-500">Pantau status pembayaran paket akun panel.</p>
        </div>
        <button className="ui-btn ui-btn-cyan" onClick={loadOrders} type="button">
          Refresh
        </button>
      </div>

      {error ? <div className="mt-3 text-sm text-red-300">{error}</div> : null}

      <div className="mt-4 overflow-x-auto">
        <table className="ui-table min-w-[860px]">
          <thead>
            <tr>
              <th>Order ID</th>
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
                <td className="py-6 text-center text-slate-500" colSpan={7}>
                  Memuat...
                </td>
              </tr>
            ) : orders.length ? (
              orders.map((order) => (
                <tr key={order.order_id}>
                  <td className="ui-table-link">{order.order_id}</td>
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
                      <a className="ui-btn ui-btn-action ui-btn-action-cyan ui-btn-sm" href={order.redirect_url} rel="noreferrer" target="_blank">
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
                <td className="py-6 text-center text-slate-500" colSpan={7}>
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
