"use client";

import { useMemo, useState } from "react";

type ResultRow = {
  status: boolean;
  link?: string;
  seller?: string;
  price?: number;
  message?: string;
  sender?: string;
  duplicate?: boolean;
};

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function gamepassId(link: string) {
  const match = link.match(/game-pass\/(\d+)/i);
  return match?.[1] || link.replace(/[^0-9]/g, "");
}

const gradientButton =
  "border-cyan-300/50 bg-[linear-gradient(135deg,#10d9ff_0%,#4f7cff_48%,#7c5cff_100%)] text-white shadow-[0_10px_22px_rgba(79,124,255,0.22)] hover:border-cyan-200/70 hover:bg-[linear-gradient(135deg,#35e3ff_0%,#638cff_48%,#8b6dff_100%)] hover:shadow-[0_12px_26px_rgba(79,124,255,0.3)] disabled:opacity-60";

export function AutopayTool() {
  const [links, setLinks] = useState("");
  const [rows, setRows] = useState<ResultRow[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const success = rows.filter((row) => row.status).length;
  const failed = rows.filter((row) => !row.status).length;

  const cleanLinks = useMemo(() => {
    const seen = new Set<string>();
    return links
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean)
      .filter((item) => {
        const id = gamepassId(item);
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
      });
  }, [links]);

  async function start() {
    if (running || cleanLinks.length === 0) return;
    setRunning(true);
    setRows([]);
    setProgress(0);

    const nextRows: ResultRow[] = [];
    for (let index = 0; index < cleanLinks.length; index++) {
      const res = await fetch("/api/process", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: cleanLinks[index] }),
      });
      const data = (await res.json()) as ResultRow;
      nextRows.push(data);
      setRows([...nextRows]);
      setProgress(Math.round(((index + 1) / cleanLinks.length) * 100));
      if (index < cleanLinks.length - 1) await sleep(8600);
    }

    setRunning(false);
  }

  return (
    <>
        <section className="mt-5 grid gap-4 sm:grid-cols-3">
          <Stat title="Queued" value={cleanLinks.length} color="#fbbf24" />
          <Stat title="Success" value={success} color="#22c55e" />
          <Stat title="Failed" value={failed} color="#ef4444" />
        </section>

        <section className="ui-card mt-5">
          <textarea
            className="ui-input h-52 w-full resize-none"
            placeholder="Paste Gamepass Links"
            value={links}
            onChange={(event) => setLinks(event.target.value)}
          />
          <button
            className={`ui-btn mt-4 ${gradientButton}`}
            onClick={start}
            disabled={running || cleanLinks.length === 0}
          >
            {running ? "Processing..." : "Start Process"}
          </button>
        </section>

        <div className="ui-progress mt-5">
          <div
            className="ui-progress-bar"
            style={{ width: `${progress}%` }}
          >
            {progress}%
          </div>
        </div>

        <section className="ui-card mt-5 overflow-x-auto">
          <table className="ui-table min-w-[760px]">
            <thead>
              <tr>
                <th>#</th>
                <th>Seller</th>
                <th>Price</th>
                <th>Gamepass</th>
                <th>Status</th>
                <th>Sender</th>
                <th>Message</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td className="px-3 py-8 text-center text-slate-500" colSpan={7}>
                    Belum ada hasil
                  </td>
                </tr>
              ) : (
                rows.map((row, index) => (
                  <tr key={index}>
                    <td className="ui-table-meta">{index + 1}</td>
                    <td>{row.seller || "-"}</td>
                    <td className="ui-table-price">
                      {row.price ?? "-"} RBX
                    </td>
                    <td className="max-w-[260px] truncate">
                      {row.link ? (
                        <a className="ui-table-link" href={row.link} target="_blank" rel="noreferrer">
                          {row.link.replace("https://www.roblox.com/game-pass/", "")}
                        </a>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td>
                      <span className={`ui-badge ui-badge-compact ${row.status ? "ui-badge-success" : "ui-badge-danger"}`}>
                        {row.duplicate ? "DUPLICATE" : row.status ? "SUCCESS" : "FAILED"}
                      </span>
                    </td>
                    <td className="ui-table-meta">{row.sender || "-"}</td>
                    <td className="ui-table-meta">{row.message || "-"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
    </>
  );
}

function Stat({ title, value, color }: { title: string; value: number; color: string }) {
  return (
    <div className="ui-card">
      <div className="text-sm font-semibold" style={{ color }}>
        {title}
      </div>
      <div className="mt-3 text-2xl font-bold">{value}</div>
    </div>
  );
}
