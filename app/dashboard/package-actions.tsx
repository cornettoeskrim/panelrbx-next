"use client";

import { useState } from "react";

const plans = [
  { id: "1day", label: "1 Hari", price: "Rp 5.000", desc: "Coba dulu" },
  { id: "7days", label: "7 Hari", price: "Rp 25.000", desc: "Populer" },
  { id: "30days", label: "1 Bulan", price: "Rp 75.000", desc: "Hemat" },
  { id: "custom", label: "Custom", price: "Nego", desc: "Hub. admin" },
];

const gradientButton =
  "border-cyan-300/50 bg-[linear-gradient(135deg,#10d9ff_0%,#4f7cff_48%,#7c5cff_100%)] text-white shadow-[0_10px_22px_rgba(79,124,255,0.22)] hover:border-cyan-200/70 hover:bg-[linear-gradient(135deg,#35e3ff_0%,#638cff_48%,#8b6dff_100%)] hover:shadow-[0_12px_26px_rgba(79,124,255,0.3)] disabled:opacity-60";

export function PackageActions({ label }: { label: string }) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState("7days");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit() {
    if (selected === "custom") {
      setMessage("Silakan hubungi admin untuk paket custom.");
      return;
    }

    setLoading(true);
    setMessage("Menghubungkan ke Midtrans...");
    const res = await fetch("/api/package-orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "create", package: selected }),
    });
    const data = (await res.json().catch(() => null)) as { status?: boolean; message?: string; redirect_url?: string } | null;
    setLoading(false);

    if (!data?.status) {
      setMessage(data?.message || "Gagal membuat pembayaran");
      return;
    }

    if (data.redirect_url) {
      window.location.href = data.redirect_url;
      return;
    }

    setMessage("Transaksi dibuat, tetapi link pembayaran tidak tersedia.");
  }

  return (
    <>
      <button
        className={`ui-btn mt-4 w-full ${gradientButton}`}
        onClick={() => {
          setMessage("");
          setOpen(true);
        }}
        type="button"
      >
        {label}
      </button>

      {open ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 px-5" onClick={() => setOpen(false)}>
          <div className="ui-card w-full max-w-xl bg-[#131326]" onClick={(event) => event.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h2 className="font-bold">{label}</h2>
              <button className="text-slate-500 hover:text-white" onClick={() => setOpen(false)} type="button">
                X
              </button>
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {plans.map((plan) => (
                <button
                  className={`ui-option-card ${selected === plan.id ? "ui-option-card-active" : ""}`}
                  key={plan.id}
                  onClick={() => {
                    setSelected(plan.id);
                    setMessage("");
                  }}
                  type="button"
                >
                  <div className="text-lg font-bold">{plan.label}</div>
                  <div className="mt-1 text-sm font-semibold text-amber-300">{plan.price}</div>
                  <div className="mt-2 text-xs text-slate-500">{plan.desc}</div>
                </button>
              ))}
            </div>
            <button
              className={`ui-btn mt-5 w-full ${gradientButton}`}
              disabled={loading}
              onClick={submit}
              type="button"
            >
              {loading ? "Membuat pembayaran..." : "Pilih Paket"}
            </button>
            {message ? <div className="mt-3 text-center text-sm text-slate-300">{message}</div> : null}
          </div>
        </div>
      ) : null}
    </>
  );
}
