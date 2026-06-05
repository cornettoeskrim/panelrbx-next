"use client";

import { useMemo, useState } from "react";

type ResultRow = {
  raw: string;
  status: boolean;
  url?: string;
  price?: number;
  seller?: string;
  placeId?: number | null;
  region?: boolean;
  message?: string;
};

function gamepassId(link: string) {
  const match = link.match(/game-pass\/(\d+)/i);
  return match?.[1] || link.replace(/[^0-9]/g, "");
}

export function GamepassIdTool() {
  const [input, setInput] = useState("");
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);

  const lines = useMemo(() => input.split("\n").map((line) => line.trim()).filter(Boolean), [input]);
  const valid = rows.filter((row) => row.status).length;
  const invalid = rows.filter((row) => !row.status).length;
  const totalRobux = rows.reduce((sum, row) => sum + (row.status ? Number(row.price || 0) : 0), 0);

  async function start() {
    if (running || lines.length === 0) return;
    setRunning(true);
    setRows([]);
    setProgress(0);

    const nextRows: ResultRow[] = [];
    for (let index = 0; index < lines.length; index++) {
      const raw = lines[index];
      const id = gamepassId(raw);
      const res = await fetch(`/api/gamepass/id?id=${encodeURIComponent(id)}`);
      const data = (await res.json().catch(() => ({ status: false, message: "Gagal request API" }))) as ResultRow;
      nextRows.push({ ...data, raw });
      setRows([...nextRows]);
      setProgress(Math.round(((index + 1) / lines.length) * 100));
      await new Promise((resolve) => setTimeout(resolve, 500));
    }

    setRunning(false);
  }

  return (
    <>
      <section className="mt-5 grid gap-4 sm:grid-cols-3">
        <Stat title="Total RBX" value={formatNumber(totalRobux)} color="#fbbf24" />
        <Stat title="Valid" value={formatNumber(valid)} color="#22c55e" />
        <Stat title="Invalid" value={formatNumber(invalid)} color="#ef4444" />
      </section>

      <section className="ui-card mt-5">
        <textarea
          className="ui-input h-52 w-full resize-none"
          placeholder="Paste Gamepass Links atau ID"
          value={input}
          onChange={(event) => setInput(event.target.value)}
        />
        <button
          className="ui-btn ui-btn-primary mt-4"
          disabled={running || lines.length === 0}
          onClick={start}
          type="button"
        >
          {running ? "Processing..." : "Start Check"}
        </button>
      </section>

      <div className="ui-progress mt-5">
        <div className="ui-progress-bar" style={{ width: `${progress}%` }}>
          {progress}%
        </div>
      </div>

      <section className="ui-card mt-5 overflow-x-auto">
        <table className="ui-table min-w-[920px]">
          <thead>
            <tr>
              <th>#</th>
              <th>Gamepass</th>
              <th>Price</th>
              <th>Seller</th>
              <th>PlaceId</th>
              <th>Status</th>
              <th>Region</th>
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((row, index) => (
                <tr key={`${row.raw}-${index}`}>
                  <td className="ui-table-meta">{index + 1}</td>
                  <td className="max-w-[360px] truncate">
                    {row.status && row.url ? (
                      <a className="ui-table-link" href={row.url} rel="noreferrer" target="_blank">
                        {row.url}
                      </a>
                    ) : (
                      row.raw
                    )}
                  </td>
                  <td className="ui-table-price">{row.status ? `${formatNumber(row.price || 0)} RBX` : "-"}</td>
                  <td>{row.status ? row.seller || "-" : "-"}</td>
                  <td className="ui-table-meta">{row.status ? row.placeId || "-" : "-"}</td>
                  <td>
                    <span className={`ui-badge ui-badge-compact ${row.status ? "ui-badge-success" : "ui-badge-danger"}`}>
                      {row.status ? "Valid" : "Invalid"}
                    </span>
                  </td>
                  <td>
                    <span className={`ui-badge ui-badge-compact ${row.region ? "ui-badge-danger" : "ui-badge-success"}`}>
                      {row.status ? String(Boolean(row.region)) : "-"}
                    </span>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td className="px-3 py-8 text-center text-slate-500" colSpan={7}>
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
