"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { Aperture, ArrowDownLeft, ArrowUpRight } from "lucide-react";
import type { PublicMember } from "@/content/members";
import { honeycombRows } from "@/content/member-layout";
import styles from "./members.module.css";

function MemberTile({ member, compact = false }: { member: PublicMember; compact?: boolean }) {
  const [flipped, setFlipped] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const front = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef(false);
  const showBack = () => {
    returnFocus.current = true;
    setFlipped(true);
  };
  const showFront = () => {
    returnFocus.current = true;
    setFlipped(false);
  };

  useEffect(() => {
    if (!returnFocus.current) return;
    (flipped ? back : front).current?.focus();
    returnFocus.current = false;
  }, [flipped]);

  return (
    <li className={styles.tileItem} data-testid="member-tile">
      <div className={styles.tile}>
        <div className={`${styles.faces} ${flipped ? styles.flipped : ""}`}>
          <button
            ref={front}
            className={`${styles.face} ${styles.front}`}
            data-testid="member-front"
            type="button"
            aria-expanded={flipped}
            aria-hidden={flipped}
            tabIndex={flipped ? -1 : 0}
            disabled={flipped}
            onClick={showBack}
          >
            {member.portrait && !portraitFailed ? (
              // Curated portraits must be explicitly approved local assets.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                className={styles.portrait}
                src={member.portrait.src}
                alt={member.portrait.alt}
                loading="lazy"
                onError={() => setPortraitFailed(true)}
              />
            ) : compact ? (
              <span className={styles.monogram} aria-hidden="true">
                {member.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("")}
              </span>
            ) : (
              <span className={styles.portraitPlaceholder} aria-hidden="true">
                <Aperture className={styles.placeholderMark} />
                <span>Portrait pending approval</span>
              </span>
            )}
            <span className={styles.frontName}>{member.name}</span>
            <span className={styles.frontRole}>{member.role}</span>
          </button>

          <div
            className={`${styles.face} ${styles.back}`}
            aria-hidden={!flipped}
            inert={!flipped}
            onClick={(event) => {
              if (!(event.target as HTMLElement).closest("a, button")) showFront();
            }}
          >
            <span className={styles.backIndex}>TPC / COLLECTIVE</span>
            <h2>{member.name}</h2>
            <p className={styles.role}>{member.role}</p>
            {member.interests?.length ? (
              <p className={styles.interests}>{member.interests.join(" · ")}</p>
            ) : (
              <p className={styles.interests}>Interests not shared publicly.</p>
            )}
            <div className={styles.memberLinks}>
              {member.instagramUrl && (
                <a
                  href={member.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Instagram for ${member.name} (opens in a new tab)`}
                  onClick={(event) => event.stopPropagation()}
                >
                  Instagram <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              )}
              {member.profileHref && (
                <Link
                  href={member.profileHref as Route}
                  aria-label={`Public TPC profile for ${member.name}`}
                  onClick={(event) => event.stopPropagation()}
                >
                  TPC profile <ArrowUpRight size={15} aria-hidden="true" />
                </Link>
              )}
            </div>
            <button
              ref={back}
              className={styles.flipBack}
              type="button"
              aria-label={`Show portrait for ${member.name}`}
              tabIndex={flipped ? 0 : -1}
              onClick={showFront}
            >
              <ArrowDownLeft size={15} aria-hidden="true" /> Show portrait
            </button>
          </div>
        </div>
      </div>
    </li>
  );
}

export function MembersHoneycomb({
  members,
  compact = false,
}: {
  members: readonly PublicMember[];
  compact?: boolean;
}) {
  const rows = honeycombRows(members);
  if (!rows.length) {
    return (
      <div className={styles.emptyState} role="status">
        <Aperture aria-hidden="true" />
        <p>No public member portraits have been approved yet.</p>
        <span>Our collective will take shape here as members choose to be featured.</span>
      </div>
    );
  }

  return (
    <ul
      className={`${styles.honeycomb} ${compact ? styles.compact : ""}`}
      aria-label="TPC members and committee"
      data-testid="member-grid"
    >
      {rows.map((row, index) => (
        <li
          className={styles.row}
          data-stagger={members.length === 3 ? 0 : index % 2}
          key={`row-${index}`}
        >
          <ul className={styles.rowTiles}>
            {row.map((member) => (
              <MemberTile key={member.id} member={member} compact={compact} />
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
