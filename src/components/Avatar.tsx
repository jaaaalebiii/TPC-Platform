"use client";
import { useEffect, useState } from "react";

export function Avatar({ username, name, size = "small", onPresenceChange }: {
  username: string | null | undefined;
  name: string | null | undefined;
  size?: "small" | "medium";
  onPresenceChange?: (present: boolean) => void;
}) {
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => setReady(true), 0);
    const changed = () => { setFailed(false); setRevision((value) => value + 1); };
    window.addEventListener("tpc:avatar-updated", changed);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("tpc:avatar-updated", changed);
    };
  }, []);
  const initials = (name ?? "TPC").trim().split(/\s+/).slice(0, 2)
    .map((part) => part[0]?.toUpperCase()).join("") || "TPC";
  return (
    <span className={`avatar avatar-${size}`} aria-hidden="true">
      {username && ready && !failed ? (
        // The private media proxy must receive the current browser session.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`/avatar/${username}/${size}${revision ? `?v=${revision}` : ""}`}
          alt=""
          onLoad={() => onPresenceChange?.(true)}
          onError={() => { setFailed(true); onPresenceChange?.(false); }}
        />
      ) : initials}
    </span>
  );
}
