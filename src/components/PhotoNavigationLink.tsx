"use client";

import Link from "next/link";
import type { Route } from "next";
import type { ReactNode } from "react";

const originKey = (photo: string) => `tpc:photo-origin:${photo}`;

export function PhotoNavigationLink({
  href,
  photoId,
  children,
  className,
}: {
  href: Route;
  photoId: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={href}
      className={className}
      onClick={(event) => {
        if (
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey
        )
          return;
        try {
          sessionStorage.setItem(
            originKey(photoId),
            JSON.stringify({
              href: location.pathname + location.search,
              scrollY: window.scrollY,
              createdAt: Date.now(),
            }),
          );
        } catch {
          // Navigation remains reliable when storage is unavailable.
        }
      }}
    >
      {children}
    </Link>
  );
}

export function photoOriginKey(photo: string) {
  return originKey(photo);
}
