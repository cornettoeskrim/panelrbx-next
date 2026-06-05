"use client";

import { useEffect, useMemo, useState } from "react";

type Order = {
  id: number;
  roblox_username: string | null;
  gamepass_link: string;
  seller: string;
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
  orders: Order[];
  message?: string;
};

const LIMIT = 15;

export function OrdersTable({
  totalSuccess,
  totalFailed,
}: {
  totalSuccess: number;
  totalFailed: number;
}) {
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    let cancelled = false;

    async function loadOrders() {
      setLoading(true);
      setError("");

      const query = new URLSearchParams({
        page: String(page),
        limit: String(LIMIT),
      });
      if (status !== "all") query.set("status", status);
      if (debouncedSearch) query.set("search", debouncedSearch);

      try {
        const res = await fetch(`/api/orders?${query.toString()}`);
        const data = (await res.json()) as OrdersResponse;
        if (cancelled) return;

        if (!data.status) {
          setError(data.message || "Gagal memuat pesanan");
          setOrders([]);
          setTotal(0);
          return;
        }

        setOrders(data.orders || []);
        setTotal(Number(data.total || 0));
      } catch {
        if (!cancelled) {
          setError("Tidak bisa memuat pesanan");
          setOrders([]);
          setTotal(0);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    loadOrders();
    return () => {
      cancelled = true;
    };
  }, [page, status, debouncedSearch]);

  const pageCount = Math.max(1, Math.ceil(total / LIMIT));
  const pages = useMemo(() => {
    const start = Math.max(1, page - 2);
    const end = Math.min(pageCount, page + 4);
    return Array.from({ length: end - start + 1 }, (_, index) => start + index);
  }, [page, pageCount]);

  function setFilter(nextStatus: string) {
    setStatus(nextStatus);
    setPage(1);
  }

  return (
    <section className="ui-card mt-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">Riwayat Pesanan</h2>
        <div className="flex gap-2 text-xs font-bold">
          <FilterButton active={status === "all"} onClick={() => setFilter("all")}>
            Semua {formatNumber(total)}
          </FilterButton>
          <FilterButton active={status === "1"} onClick={() => setFilter("1")}>
            Success {formatNumber(totalSuccess)}
          </FilterButton>
          <FilterButton active={status === "0"} onClick={() => setFilter("0")}>
            Failed {formatNumber(totalFailed)}
          </FilterButton>
        </div>
      </div>

      <input
        className="ui-input mb-4 w-full max-w-md"
        placeholder="Cari seller, gamepass, sender, message..."
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />

      <div className="overflow-x-auto">
        <table className="ui-table min-w-[860px]">
          <thead>
            <tr>
              <th>#</th>
              <th>Tanggal</th>
              <th>Username</th>
              <th>Price</th>
              <th>Gamepass</th>
              <th>Status</th>
              <th>Sender</th>
              <th>Message</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <EmptyRow text="Memuat..." />
            ) : error ? (
              <EmptyRow text={error} />
            ) : orders.length === 0 ? (
              <EmptyRow text="Tidak ada pesanan" />
            ) : (
              orders.map((order, index) => (
                <tr key={order.id}>
                  <td className="ui-table-meta">
                    {(page - 1) * LIMIT + index + 1}
                  </td>
                  <td className="ui-table-meta">
                    {order.created_at}
                  </td>
                  <td className="font-semibold">{order.seller || "-"}</td>
                  <td className="ui-table-price">
                    {formatNumber(Number(order.price || 0))} RBX
                  </td>
                  <td className="max-w-[260px] truncate">
                    <a
                      className="ui-table-link"
                      href={order.gamepass_link}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {shortGamepass(order.gamepass_link)}
                    </a>
                  </td>
                  <td>
                    {Number(order.status) === 1 ? (
                      <span className="ui-badge ui-badge-compact ui-badge-success">
                        SUCCESS
                      </span>
                    ) : (
                      <span className="ui-badge ui-badge-compact ui-badge-danger">
                        FAILED
                      </span>
                    )}
                  </td>
                  <td>
                    <span className="ui-badge ui-badge-compact ui-badge-info">
                      {order.roblox_username || "-"}
                    </span>
                  </td>
                  <td className="ui-table-meta">{order.message || "-"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {pageCount > 1 ? (
        <div className="mt-4 flex flex-wrap gap-2">
          {pages.map((item) => (
            <button
              key={item}
              className={`ui-btn ui-btn-sm ${
                item === page
                  ? "ui-btn-primary"
                  : "ui-btn-soft"
              }`}
              onClick={() => setPage(item)}
            >
              {item}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}

function FilterButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      className={`ui-filter ${active ? "ui-filter-active" : ""}`}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function EmptyRow({ text }: { text: string }) {
  return (
    <tr>
      <td className="px-3 py-8 text-center text-slate-500" colSpan={8}>
        {text}
      </td>
    </tr>
  );
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(value);
}

function shortGamepass(link: string) {
  const value = String(link || "").replace("https://www.roblox.com/game-pass/", "");
  return value.length > 35 ? `${value.slice(0, 35)}...` : value || "-";
}
