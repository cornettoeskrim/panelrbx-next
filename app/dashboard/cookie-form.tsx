"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useState } from "react";

export function CookieForm() {
  const router = useRouter();
  const [cookie, setCookie] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const res = await fetch("/api/cookie/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cookie }),
      });
      const data = await res.json();

      if (!data.status) {
        setMessage(data.message || "Cookie tidak valid");
        return;
      }

      setCookie("");
      setMessage(`Berhasil: ${data.username} | ${Number(data.balance || 0).toLocaleString("id-ID")} RBX`);
      router.refresh();
    } catch {
      setMessage("Tidak bisa menghubungi server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="ui-card mt-5" onSubmit={submit}>
      <label className="mb-3 block text-sm font-bold">Roblox Cookie</label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          className="ui-input flex-1"
          placeholder="Paste .ROBLOSECURITY cookie"
          value={cookie}
          onChange={(event) => setCookie(event.target.value)}
        />
        <button
          className="ui-btn ui-btn-warning ui-btn-sm"
          disabled={loading}
        >
          {loading ? "Checking..." : "Check Cookie"}
        </button>
      </div>
      {message ? <div className="mt-3 text-sm text-slate-300">{message}</div> : null}
    </form>
  );
}
