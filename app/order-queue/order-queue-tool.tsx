"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

type QueueOrder = {
  id: number;
  gamepass_id: string;
  gamepass_link: string;
  gamepass_name: string;
  seller: string;
  price: number;
  note: string | null;
  status: "pending" | "success";
  message: string | null;
  created_at: string;
};

type ApiResult = {
  status: boolean;
  message?: string;
  order?: QueueOrder;
  orders?: QueueOrder[];
  matched_count?: number;
};

export function OrderQueueTool() {
  const [tab, setTab] = useState<"link" | "username">("link");
  const [filter, setFilter] = useState<"all" | "pending" | "success">("all");
  const [orders, setOrders] = useState<QueueOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [linkForm, setLinkForm] = useState({ link: "", note: "" });
  const [usernameForm, setUsernameForm] = useState({ username: "", price: "", note: "" });
  const [submitting, setSubmitting] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const res = await fetch(`/api/order-queue?status=${filter}`);
    const data = (await res.json().catch(() => null)) as ApiResult | null;
    setOrders(data?.status ? data.orders || [] : []);
    setLoading(false);
  }, [filter]);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/order-queue?status=${filter}`)
      .then((res) => res.json())
      .then((data: ApiResult) => {
        if (cancelled) return;
        setOrders(data?.status ? data.orders || [] : []);
        setLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setOrders([]);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [filter]);

  const counts = useMemo(
    () => ({
      all: orders.length,
      pending: orders.filter((order) => order.status === "pending").length,
      success: orders.filter((order) => order.status === "success").length,
    }),
    [orders]
  );

  async function submitLink() {
    if (!linkForm.link.trim()) {
      setMessage({ text: "Link tidak boleh kosong", ok: false });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    const res = await fetch("/api/order-queue?action=add", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(linkForm),
    });
    const data = (await res.json().catch(() => null)) as ApiResult | null;
    setSubmitting(false);

    if (data?.status && data.order) {
      setMessage({ text: `${data.order.gamepass_name} - ${formatNumber(data.order.price)} RBX`, ok: true });
      setLinkForm({ link: "", note: "" });
      await loadOrders();
      return;
    }
    setMessage({ text: data?.message || "Gagal menambah order", ok: false });
  }

  async function submitUsername() {
    if (!usernameForm.username.trim()) {
      setMessage({ text: "Username Roblox wajib diisi", ok: false });
      return;
    }
    if (!Number(usernameForm.price)) {
      setMessage({ text: "Harga gamepass wajib diisi", ok: false });
      return;
    }

    setSubmitting(true);
    setMessage(null);
    const res = await fetch("/api/order-queue?action=add_username", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(usernameForm),
    });
    const data = (await res.json().catch(() => null)) as ApiResult | null;
    setSubmitting(false);

    if (data?.status && data.order) {
      const extra = data.matched_count && data.matched_count > 1 ? ` (${data.matched_count} match)` : "";
      setMessage({ text: `${data.order.gamepass_name} - ${formatNumber(data.order.price)} RBX${extra}`, ok: true });
      setUsernameForm({ username: "", price: "", note: "" });
      await loadOrders();
      return;
    }
    setMessage({ text: data?.message || "Gagal menambah order", ok: false });
  }

  async function runAction(id: number, action: "send" | "done" | "delete") {
    if (action === "send" && !confirm("Kirim Robux untuk order ini?")) return;
    if (action === "delete" && !confirm("Hapus orderan ini?")) return;

    setBusyId(id);
    const res = await fetch(`/api/order-queue?action=${action}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    const data = (await res.json().catch(() => null)) as ApiResult | null;
    setBusyId(null);

    setMessage({ text: data?.message || (data?.status ? "Berhasil" : "Gagal"), ok: Boolean(data?.status) });
    await loadOrders();
  }

  return (
    <>
      <section className="ui-card mt-6">
        <div className="flex gap-5 border-b border-white/10">
          <button
            className={`pb-3 text-sm font-bold ${tab === "link" ? "border-b-2 border-[#7a5cff] text-white" : "text-slate-500"}`}
            onClick={() => setTab("link")}
            type="button"
          >
            Link Gamepass
          </button>
          <button
            className={`pb-3 text-sm font-bold ${tab === "username" ? "border-b-2 border-[#7a5cff] text-white" : "text-slate-500"}`}
            onClick={() => setTab("username")}
            type="button"
          >
            Username
          </button>
        </div>

        {tab === "link" ? (
          <div className="mt-4 grid gap-3 md:grid-cols-[1fr_280px_140px]">
            <input
              className="ui-input"
              placeholder="Link gamepass"
              value={linkForm.link}
              onChange={(event) => setLinkForm((form) => ({ ...form, link: event.target.value }))}
            />
            <input
              className="ui-input"
              placeholder="Catatan"
              value={linkForm.note}
              onChange={(event) => setLinkForm((form) => ({ ...form, note: event.target.value }))}
            />
            <button
              className="ui-btn ui-btn-warning"
              disabled={submitting}
              onClick={submitLink}
              type="button"
            >
              {submitting ? "Memproses" : "+ Tambah"}
            </button>
          </div>
        ) : (
          <div className="mt-4 grid gap-3 md:grid-cols-[1fr_180px_260px_140px]">
            <input
              className="ui-input"
              placeholder="Username Roblox"
              value={usernameForm.username}
              onChange={(event) => setUsernameForm((form) => ({ ...form, username: event.target.value }))}
            />
            <input
              className="ui-input"
              placeholder="Harga"
              type="number"
              value={usernameForm.price}
              onChange={(event) => setUsernameForm((form) => ({ ...form, price: event.target.value }))}
            />
            <input
              className="ui-input"
              placeholder="Catatan"
              value={usernameForm.note}
              onChange={(event) => setUsernameForm((form) => ({ ...form, note: event.target.value }))}
            />
            <button
              className="ui-btn ui-btn-warning"
              disabled={submitting}
              onClick={submitUsername}
              type="button"
            >
              {submitting ? "Memproses" : "+ Tambah"}
            </button>
          </div>
        )}

        {message ? (
          <div className={`mt-3 text-sm ${message.ok ? "text-emerald-300" : "text-red-300"}`}>
            {message.text}
          </div>
        ) : null}
      </section>

      <section className="ui-card mt-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-bold">Daftar Orderan</h2>
          <div className="flex gap-2">
            {(["all", "pending", "success"] as const).map((item) => (
              <button
                className={`ui-filter ${filter === item ? "ui-filter-active" : ""}`}
                key={item}
                onClick={() => {
                  setLoading(true);
                  setFilter(item);
                }}
                type="button"
              >
                {item === "all" ? "Semua" : item === "pending" ? "Pending" : "Success"}{" "}
                <span className="text-slate-500">{counts[item]}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="ui-table min-w-[980px]">
            <thead>
              <tr>
                <th>Waktu</th>
                <th>Seller</th>
                <th>Harga</th>
                <th>Gamepass</th>
                <th>Catatan</th>
                <th>Status</th>
                <th>Message</th>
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
                  <tr key={order.id}>
                    <td className="ui-table-meta">{formatDate(order.created_at)}</td>
                    <td className="font-semibold">{order.seller}</td>
                    <td className="ui-table-price">{formatNumber(order.price)} RBX</td>
                    <td>
                      <a
                        className="ui-table-link"
                        href={order.gamepass_link}
                        rel="noreferrer"
                        target="_blank"
                      >
                        {shortLink(order.gamepass_link)}
                      </a>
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
                    <td>
                      <div className="flex gap-2">
                        {order.status === "pending" ? (
                          <>
                            <button
                              className="ui-btn ui-btn-action ui-btn-action-cyan ui-btn-sm"
                              disabled={busyId === order.id}
                              onClick={() => runAction(order.id, "send")}
                              type="button"
                            >
                              Kirim Robux
                            </button>
                            <button
                              className="ui-btn ui-btn-action ui-btn-action-success ui-btn-sm"
                              disabled={busyId === order.id}
                              onClick={() => runAction(order.id, "done")}
                              type="button"
                            >
                              Selesai
                            </button>
                          </>
                        ) : null}
                        <button
                          className="ui-btn ui-btn-action ui-btn-action-danger ui-btn-sm"
                          disabled={busyId === order.id}
                          onClick={() => runAction(order.id, "delete")}
                          type="button"
                        >
                          Hapus
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td className="py-6 text-center text-slate-500" colSpan={8}>
                    Tidak ada orderan
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(Number(value || 0));
}

function formatDate(value: string) {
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
  return link.replace("https://www.roblox.com/game-pass/", "").slice(0, 42);
}
