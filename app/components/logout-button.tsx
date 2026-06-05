"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function LogoutButton() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function logout() {
    setLoading(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      className="ui-btn ui-btn-danger ui-btn-sm"
      disabled={loading}
      onClick={logout}
      type="button"
    >
      {loading ? "..." : "Logout"}
    </button>
  );
}
