"use client";

import { useEffect, useState } from "react";

type ProxyItem = {
  id: number;
  label: string;
  proxy_host: string;
  proxy_port: number;
  proxy_type: "http" | "socks5";
  proxy_user: string | null;
  proxy_pass: string | null;
  proxy_country: string | null;
  is_active: number;
};

type WebshareState = {
  configured: boolean;
  masked_key: string;
};

export function ProxyManager() {
  const [items, setItems] = useState<ProxyItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [webshare, setWebshare] = useState<WebshareState>({ configured: false, masked_key: "" });
  const [webshareForm, setWebshareForm] = useState({ apiKey: "", limit: "100" });
  const [form, setForm] = useState({
    label: "",
    host: "",
    port: "",
    type: "http",
    user: "",
    pass: "",
    country: "",
  });

  async function load() {
    setLoading(true);
    const res = await fetch("/api/proxies");
    const data = await res.json();
    setItems(data.data || []);
    setWebshare(data.webshare || { configured: false, masked_key: "" });
    setLoading(false);
  }

  useEffect(() => {
    let cancelled = false;

    async function initialLoad() {
      setLoading(true);
      const res = await fetch("/api/proxies");
      const data = await res.json();
      if (!cancelled) {
        setItems(data.data || []);
        setWebshare(data.webshare || { configured: false, masked_key: "" });
        setLoading(false);
      }
    }

    initialLoad();
    return () => {
      cancelled = true;
    };
  }, []);

  async function action(payload: Record<string, unknown>) {
    setMessage("");
    setBusy(true);
    try {
      const res = await fetch("/api/proxies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      setMessage(data.message || (data.status ? "Berhasil" : "Gagal"));
      if (data.webshare) setWebshare(data.webshare);
      await load();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Request gagal");
    } finally {
      setBusy(false);
    }
  }

  async function addProxy() {
    await action({
      action: "add",
      ...form,
      port: Number(form.port),
    });
    setForm({ label: "", host: "", port: "", type: "http", user: "", pass: "", country: "" });
  }

  return (
    <section className="mt-5 space-y-5">
      <div className="ui-card">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Webshare</h2>
            <p className="mt-1 text-sm text-slate-400">
              {webshare.configured ? `API key tersimpan: ${webshare.masked_key}` : "API key belum disimpan"}
            </p>
          </div>
          <span className={`ui-badge ui-badge-compact ${webshare.configured ? "ui-badge-success" : "ui-badge-danger"}`}>
            {webshare.configured ? "Configured" : "Empty"}
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-[minmax(220px,1fr)_120px_auto_auto_auto]">
          <Input
            placeholder="Webshare API key"
            value={webshareForm.apiKey}
            onChange={(value) => setWebshareForm({ ...webshareForm, apiKey: value })}
          />
          <Input
            placeholder="Limit"
            value={webshareForm.limit}
            onChange={(value) => setWebshareForm({ ...webshareForm, limit: value.replace(/[^0-9]/g, "") })}
          />
          <button
            className="ui-btn ui-btn-outline"
            disabled={busy}
            onClick={() => action({ action: "save_webshare_key", apiKey: webshareForm.apiKey })}
          >
            Simpan Key
          </button>
          <button
            className="ui-btn ui-btn-cyan"
            disabled={busy}
            onClick={() =>
              action({
                action: "import_webshare",
                apiKey: webshareForm.apiKey,
                limit: Number(webshareForm.limit || 100),
                check: false,
              })
            }
          >
            Import
          </button>
          <button
            className="ui-btn ui-btn-outline"
            disabled={busy}
            onClick={() => action({ action: "check_all", limit: Number(webshareForm.limit || 100) })}
          >
            Check
          </button>
        </div>
      </div>

      <div className="ui-card">
        <h2 className="mb-4 text-lg font-bold">Tambah Proxy</h2>
        <div className="grid gap-3 md:grid-cols-7">
          <Input placeholder="Label" value={form.label} onChange={(value) => setForm({ ...form, label: value })} />
          <Input placeholder="Host / IP" value={form.host} onChange={(value) => setForm({ ...form, host: value })} />
          <Input placeholder="Port" value={form.port} onChange={(value) => setForm({ ...form, port: value })} />
          <select
            className="ui-input"
            value={form.type}
            onChange={(event) => setForm({ ...form, type: event.target.value })}
          >
            <option value="http">HTTP</option>
            <option value="socks5">SOCKS5</option>
          </select>
          <Input placeholder="User" value={form.user} onChange={(value) => setForm({ ...form, user: value })} />
          <Input placeholder="Pass" value={form.pass} onChange={(value) => setForm({ ...form, pass: value })} />
          <button className="ui-btn ui-btn-cyan" onClick={addProxy}>
            Tambah
          </button>
        </div>
        {message ? <p className="mt-3 text-sm text-slate-300">{message}</p> : null}
      </div>

      <div className="ui-card overflow-x-auto">
        <h2 className="mb-4 text-lg font-bold">Daftar Proxy</h2>
        <table className="ui-table min-w-[860px]">
          <thead>
            <tr>
              <th>#</th>
              <th>Label</th>
              <th>Host</th>
              <th>Tipe</th>
              <th>Negara</th>
              <th>Status</th>
              <th>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">Memuat...</td></tr>
            ) : items.length === 0 ? (
              <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-500">Belum ada proxy</td></tr>
            ) : (
              items.map((item, index) => (
                <tr key={item.id}>
                  <td className="ui-table-meta">{index + 1}</td>
                  <td>{item.label}</td>
                  <td>{item.proxy_host}:{item.proxy_port}</td>
                  <td>{item.proxy_type.toUpperCase()}</td>
                  <td className="ui-table-meta">{item.proxy_country || "-"}</td>
                  <td>
                    <span className={`ui-badge ui-badge-compact ${item.is_active ? "ui-badge-success" : "ui-badge-danger"}`}>
                      {item.is_active ? "Aktif" : "Nonaktif"}
                    </span>
                  </td>
                  <td>
                    <div className="flex gap-2">
                    <button className="ui-btn ui-btn-action ui-btn-action-cyan ui-btn-sm" onClick={() => action({ action: "test", id: item.id })}>Test</button>
                    <button className="ui-btn ui-btn-action ui-btn-action-warning ui-btn-sm" onClick={() => action({ action: "toggle", id: item.id })}>Toggle</button>
                    <button className="ui-btn ui-btn-action ui-btn-action-danger ui-btn-sm" onClick={() => action({ action: "delete", id: item.id })}>Hapus</button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function Input({
  placeholder,
  value,
  onChange,
}: {
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      className="ui-input"
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
