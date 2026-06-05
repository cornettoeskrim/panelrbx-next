import nodeFetch, { RequestInit, Response } from "node-fetch";
import { HttpsProxyAgent } from "https-proxy-agent";
import { SocksProxyAgent } from "socks-proxy-agent";
import { db } from "@/lib/db";

export type ProxyRow = {
  id: number;
  label: string;
  proxy_host: string;
  proxy_port: number;
  proxy_type: "http" | "socks5";
  proxy_user: string | null;
  proxy_pass: string | null;
  proxy_country: string | null;
  is_active: number;
  last_check_ok: number | null;
  checked_at: string | null;
};

const proxyCache = new Map<string, ProxyRow | null>();

function crc32(input: string) {
  let crc = 0xffffffff;
  for (let i = 0; i < input.length; i++) {
    crc ^= input.charCodeAt(i);
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function normalizeProxyHost(host: string) {
  const value = String(host || "").trim();
  if (value === "p.webshare") return "p.webshare.io";
  return value;
}

function proxyUrl(proxy: ProxyRow) {
  const scheme = proxy.proxy_type === "socks5" ? "socks5" : "http";
  const host = normalizeProxyHost(proxy.proxy_host);
  const auth =
    proxy.proxy_user && proxy.proxy_pass
      ? `${encodeURIComponent(proxy.proxy_user)}:${encodeURIComponent(proxy.proxy_pass)}@`
      : "";
  return `${scheme}://${auth}${host}:${proxy.proxy_port}`;
}

export function proxyLabel(proxy: ProxyRow | null) {
  if (!proxy) return "none";
  return `${proxy.label || `Proxy #${proxy.id}`} (${normalizeProxyHost(proxy.proxy_host)}:${proxy.proxy_port})`;
}

export function proxyAgent(proxy: ProxyRow | null) {
  if (!proxy) return undefined;
  const url = proxyUrl(proxy);
  return proxy.proxy_type === "socks5" ? new SocksProxyAgent(url) : new HttpsProxyAgent(url);
}

export async function getAllActiveProxies() {
  const [rows] = await db.execute(
    "SELECT * FROM proxies WHERE is_active = 1 ORDER BY id ASC"
  );
  return rows as ProxyRow[];
}

async function ensureCookiesProxyColumn() {
  try {
    await db.execute("ALTER TABLE cookies ADD COLUMN proxy_id INT NULL");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.toLowerCase().includes("duplicate")) throw error;
  }

  try {
    await db.execute("ALTER TABLE cookies ADD INDEX idx_cookies_proxy_id (proxy_id)");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.toLowerCase().includes("duplicate")) throw error;
  }
}

async function getLockedProxy(panelUsername: string) {
  await ensureCookiesProxyColumn();
  const [rows] = await db.execute(
    `SELECT p.*
     FROM cookies c
     JOIN proxies p ON p.id = c.proxy_id
     WHERE c.panel_username = ?
       AND p.is_active = 1
     LIMIT 1`,
    [panelUsername]
  );
  return (rows as ProxyRow[])[0] || null;
}

async function pickProxy(panelUsername: string) {
  const proxies = await getAllActiveProxies();
  if (proxies.length === 0) return null;

  return proxies[crc32(panelUsername) % proxies.length];
}

export async function getStickyProxy(panelUsername: string) {
  const lockedProxy = await getLockedProxy(panelUsername);
  if (lockedProxy) {
    proxyCache.set(panelUsername, lockedProxy);
    return lockedProxy;
  }

  const proxy = await pickProxy(panelUsername);
  if (!proxy) {
    return null;
  }

  await db.execute("UPDATE cookies SET proxy_id=? WHERE panel_username=?", [proxy.id, panelUsername]);
  proxyCache.set(panelUsername, proxy);
  return proxy;
}

export async function prepareStickyProxy(panelUsername: string) {
  await ensureCookiesProxyColumn();
  const proxy = await getStickyProxy(panelUsername);
  return proxy;
}

export async function clearStickyProxyCache(panelUsername: string) {
  proxyCache.delete(panelUsername);
}

export async function markProxyFailed(proxyId: number) {
  await db.execute("UPDATE proxies SET last_check_ok=0, checked_at=NOW() WHERE id=?", [
    proxyId,
  ]);
}

export async function fetchWithProxy(
  url: string,
  init: RequestInit = {},
  proxy: ProxyRow | null = null
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 30000);

  return nodeFetch(url, {
    ...init,
    signal: init.signal || controller.signal,
    agent: proxyAgent(proxy),
  }).finally(() => clearTimeout(timeout));
}
