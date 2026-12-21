"use client";
import { useEffect, useState } from "react";

export function Avatar({ username, name, size = "small" }: {
  username: string | null | undefined;
  name: string | null | undefined;
  size?: "small" | "medium";
}) {
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const changed = () => { setFailed(false); setRevision((value) => value + 1); };
    window.addEventListener("tpc:avatar-updated", changed);
    return () => window.removeEventListener("tpc:avatar-updated", changed);
  }, []);
  const initials = (name ?? "TPC").trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0]?.toUpperCase()).join("") || "TPC";
  return (
    <span className={`avatar avatar-${size}`} aria-hidden="true">
      {username && !failed ? (
        // The private media proxy must receive the current browser session.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={`/avatar/${username}/${size}${revision ? `?v=${revision}` : ""}`} alt="" onError={() => setFailed(true)} />
      ) : initials}
    </span>
  );
}
