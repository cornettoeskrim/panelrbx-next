type RobloxResponse<T> = {
  data: T | null;
  error: string;
  status: number;
};

export async function robloxRequest<T>(
  url: string,
  cookie?: string,
  init: RequestInit = {}
): Promise<RobloxResponse<T>> {
  try {
    const headers = new Headers(init.headers);
    headers.set("User-Agent", "Mozilla/5.0");
    if (cookie) headers.set("Cookie", `.ROBLOSECURITY=${cookie}`);

    const res = await fetch(url, {
      ...init,
      headers,
      cache: "no-store",
    });
    const text = await res.text();
    const data = text ? (JSON.parse(text) as T) : null;

    return {
      data,
      error: "",
      status: res.status,
    };
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : String(error),
      status: 0,
    };
  }
}

export function cookieLooksValid(cookie: string) {
  return cookie.includes("_|WARNING:-DO-NOT-SHARE-THIS");
}

function csrfLooksValid(token: string) {
  return token.trim().length >= 8;
}

function rbxRefreshLog(tag: string, message: string) {
  console.log(`[${new Date().toISOString()}] [COOKIE_REFRESH][${tag}] ${message}`);
}

function maskCookie(cookie: string) {
  if (!cookie) return "-";
  return `${cookie.slice(0, 28)}...${cookie.slice(-12)}`;
}

export async function fetchRobloxCsrfToken(cookie: string) {
  try {
    const res = await fetch("https://auth.roblox.com/v2/logout", {
      method: "POST",
      headers: {
        "User-Agent": "Mozilla/5.0",
        Cookie: `.ROBLOSECURITY=${cookie}`,
        "Content-Length": "0",
      },
      cache: "no-store",
    });
    const token = res.headers.get("x-csrf-token") || "";
    rbxRefreshLog("CSRF", `HTTP ${res.status}`);
    return csrfLooksValid(token) ? token : "";
  } catch (error) {
    rbxRefreshLog("CSRF", error instanceof Error ? error.message : String(error));
    return "";
  }
}

export async function generateRobloxAuthTicket(cookie: string) {
  const csrf = await fetchRobloxCsrfToken(cookie);
  if (!csrf) return "";

  try {
    const res = await fetch("https://auth.roblox.com/v1/authentication-ticket", {
      method: "POST",
      headers: {
        "User-Agent": "Mozilla/5.0",
        Cookie: `.ROBLOSECURITY=${cookie}`,
        "X-CSRF-TOKEN": csrf,
        Referer: "https://www.roblox.com/",
        "Content-Type": "application/json",
        "Content-Length": "0",
      },
      cache: "no-store",
    });
    const ticket = res.headers.get("rbx-authentication-ticket") || "";
    rbxRefreshLog("TICKET", `HTTP ${res.status}`);
    if (ticket) rbxRefreshLog("TICKET", `Auth ticket didapat: ${maskCookie(ticket)}`);
    return ticket;
  } catch (error) {
    rbxRefreshLog("TICKET", error instanceof Error ? error.message : String(error));
    return "";
  }
}

export async function redeemRobloxAuthTicket(authTicket: string) {
  if (!authTicket) return "";

  try {
    const res = await fetch("https://auth.roblox.com/v1/authentication-ticket/redeem", {
      method: "POST",
      body: JSON.stringify({ authenticationTicket: authTicket }),
      headers: {
        "User-Agent": "Mozilla/5.0",
        RBXAuthenticationNegotiation: "1",
        "Content-Type": "application/json",
      },
      cache: "no-store",
    });
    const setCookie = res.headers.get("set-cookie") || "";
    rbxRefreshLog("REDEEM", `HTTP ${res.status}`);
    const refreshed =
      setCookie
        .match(
          /(_\|WARNING:-DO-NOT-SHARE-THIS\.--Sharing-this-will-allow-someone-to-log-in-as-you-and-to-steal-your-ROBUX-and-items\.\|_[^\s;]+)/
        )?.[1]
        ?.trim() || "";
    if (refreshed) {
      rbxRefreshLog("REDEEM", `Cookie baru didapat, panjang: ${refreshed.length} | preview: ${maskCookie(refreshed)}`);
    }
    return refreshed;
  } catch (error) {
    rbxRefreshLog("REDEEM", error instanceof Error ? error.message : String(error));
    return "";
  }
}

export async function refreshRobloxCookie(cookie: string) {
  const ticket = await generateRobloxAuthTicket(cookie);
  if (!ticket) return "";

  const refreshed = await redeemRobloxAuthTicket(ticket);
  return cookieLooksValid(refreshed) ? refreshed : "";
}
