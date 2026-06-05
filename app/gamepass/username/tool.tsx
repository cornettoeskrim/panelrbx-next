"use client";

import { useMemo, useState } from "react";

type Gamepass = {
  id: number;
  name: string;
  price: number;
  link: string;
};

type Game = {
  placeId: number | null;
  universeId: number;
  universeName: string | null;
  gamePasses: Gamepass[];
};

type ApiResponse = {
  success: boolean;
  message?: string;
  user?: {
    id: number;
    username: string;
    displayName: string;
  };
  totalGames?: number;
  games?: Game[];
};

export function GamepassUsernameTool() {
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ApiResponse | null>(null);

  const passes = useMemo(() => {
    return (data?.games || []).flatMap((game) =>
      game.gamePasses.map((pass) => ({
        ...pass,
        universeName: game.universeName,
        placeId: game.placeId,
      }))
    );
  }, [data]);
  const totalRobux = passes.reduce((sum, pass) => sum + Number(pass.price || 0), 0);

  async function search() {
    if (!username.trim()) return;
    setLoading(true);
    setData(null);
    const res = await fetch(`/api/gamepass/username?username=${encodeURIComponent(username.trim())}`);
    const next = (await res.json().catch(() => ({ success: false, message: "Gagal request API" }))) as ApiResponse;
    setData(next);
    setLoading(false);
  }

  return (
    <>
      <section className="mt-5 grid gap-4 sm:grid-cols-3">
        <Stat title="Total Game" value={formatNumber(data?.totalGames || 0)} color="#fbbf24" />
        <Stat title="Gamepass" value={formatNumber(passes.length)} color="#22c55e" />
        <Stat title="Total RBX" value={`${formatNumber(totalRobux)} RBX`} color="#00d4ff" />
      </section>

      <section className="ui-card mt-5">
        <div className="grid gap-3 md:grid-cols-[1fr_150px]">
          <input
            className="ui-input"
            placeholder="Username Roblox"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") void search();
            }}
          />
          <button
            className="ui-btn ui-btn-cyan"
            disabled={loading || !username.trim()}
            onClick={search}
            type="button"
          >
            {loading ? "Mencari..." : "Cari"}
          </button>
        </div>
        {data && !data.success ? <div className="mt-3 text-sm text-red-300">{data.message || "Gagal mencari gamepass"}</div> : null}
        {data?.success && data.user ? (
          <div className="mt-3 text-sm text-slate-400">
            {data.user.displayName} <span className="text-slate-600">@{data.user.username}</span>
          </div>
        ) : null}
      </section>

      <section className="ui-card mt-5 overflow-x-auto">
        <table className="ui-table min-w-[860px]">
          <thead>
            <tr>
              <th>#</th>
              <th>Game</th>
              <th>PlaceId</th>
              <th>Gamepass</th>
              <th>Price</th>
              <th>Link</th>
            </tr>
          </thead>
          <tbody>
            {passes.length ? (
              passes.map((pass, index) => (
                <tr key={`${pass.id}-${index}`}>
                  <td className="ui-table-meta">{index + 1}</td>
                  <td>{pass.universeName || "-"}</td>
                  <td className="ui-table-meta">{pass.placeId || "-"}</td>
                  <td>{pass.name || "-"}</td>
                  <td className="ui-table-price">{formatNumber(pass.price)} RBX</td>
                  <td className="max-w-[300px] truncate">
                    <a className="ui-table-link" href={pass.link} rel="noreferrer" target="_blank">
                      {pass.link.replace("https://www.roblox.com/game-pass/", "")}
                    </a>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-3 py-8 text-center text-slate-500" colSpan={6}>
                  Belum ada hasil
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </section>
    </>
  );
}

function Stat({ title, value, color }: { title: string; value: string; color: string }) {
  return (
    <div className="ui-card">
      <div className="text-sm font-semibold" style={{ color }}>
        {title}
      </div>
      <div className="mt-3 text-2xl font-bold">{value}</div>
    </div>
  );
}

function formatNumber(value: number) {
  return new Intl.NumberFormat("id-ID").format(Number(value || 0));
}
