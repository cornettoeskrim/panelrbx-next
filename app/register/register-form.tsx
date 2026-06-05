"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function RegisterForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, confirmPassword }),
      });
      const data = await res.json();

      if (!data.status) {
        setMessage(data.message || "Register gagal");
        return;
      }

      router.replace("/dashboard");
      router.refresh();
    } catch {
      setMessage("Tidak bisa menghubungi server");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      {message ? (
        <div className="ui-badge ui-badge-danger min-h-10 w-full justify-start px-4">
          {message}
        </div>
      ) : null}

      <input
        autoComplete="username"
        className="ui-input min-h-12 w-full"
        onChange={(event) => setUsername(event.target.value)}
        placeholder="Username baru"
        required
        value={username}
      />
      <input
        autoComplete="new-password"
        className="ui-input min-h-12 w-full"
        onChange={(event) => setPassword(event.target.value)}
        placeholder="Password"
        required
        type="password"
        value={password}
      />
      <input
        autoComplete="new-password"
        className="ui-input min-h-12 w-full"
        onChange={(event) => setConfirmPassword(event.target.value)}
        placeholder="Ulangi password"
        required
        type="password"
        value={confirmPassword}
      />

      <button className="ui-btn ui-btn-primary min-h-12 w-full" disabled={loading}>
        {loading ? "Mendaftar..." : "Daftar"}
      </button>

      <p className="text-center text-sm text-slate-500">
        Sudah punya akun?{" "}
        <Link className="font-semibold text-cyan-300 hover:text-cyan-200" href="/login">
          Masuk
        </Link>
      </p>
    </form>
  );
}
