"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

export function LoginForm() {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setLoading(true);
    setMessage("");

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();

      if (!data.status) {
        setMessage(data.message || "Login gagal");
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
    <form onSubmit={onSubmit} className="space-y-4">
      {message ? (
        <div className="ui-badge ui-badge-danger min-h-10 w-full justify-start px-4">
          {message}
        </div>
      ) : null}

      <input
        className="ui-input min-h-12 w-full"
        placeholder="Username kamu"
        autoComplete="username"
        value={username}
        onChange={(event) => setUsername(event.target.value)}
        required
      />
      <input
        className="ui-input min-h-12 w-full"
        placeholder="Password kamu"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        required
      />

      <button
        className="ui-btn ui-btn-primary min-h-12 w-full"
        disabled={loading}
      >
        {loading ? "Masuk..." : "Masuk"}
      </button>

      <p className="text-center text-sm text-slate-500">
        Belum punya akun?{" "}
        <Link className="font-semibold text-cyan-300 hover:text-cyan-200" href="/register">
          Daftar
        </Link>
      </p>
    </form>
  );
}
