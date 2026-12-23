"use client";
// Minimal live backend health indicator used in the footer.

import { useEffect, useState } from "react";

import { getHealth } from "@/lib/api/client";

type Status = "checking" | "online" | "offline";

export function BackendStatusDot() {
  const [status, setStatus] = useState<Status>("checking");

  useEffect(() => {
    let active = true;
    getHealth()
      .then((res) => {
        if (!active) return;
        setStatus(res.status === "ok" && res.database === "ok" ? "online" : "offline");
      })
      .catch(() => {
        if (active) setStatus("offline");
      });
    return () => {
      active = false;
    };
  }, []);

  const dotClass =
    status === "online"
      ? "bg-emerald-500"
      : status === "offline"
        ? "bg-red-500"
        : "bg-amber-400 animate-pulse";

  const label =
    status === "online"
      ? "All systems operational"
      : status === "offline"
        ? "Backend offline"
        : "Checking API status…";

  return (
    <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
      <span className={`h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
