"use client";

import { useEffect, useRef, type ReactNode } from "react";

/**
 * The row of date chips. On a phone it scrolls sideways, so the selected date (deep links, "Later
 * dates") could start off-screen: centre it in the row. Only the row scrolls, never the page.
 */
export function DateStrip({ children, selected }: { children: ReactNode; selected: string }) {
  const list = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const row = list.current;
    const chip = row?.querySelector<HTMLElement>('[aria-current="date"]');
    if (!row || !chip || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = chip.offsetLeft - row.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
  }, [selected]);

  return (
    <ul
      ref={list}
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-2 sm:flex-wrap sm:overflow-visible"
    >
      {children}
    </ul>
  );
}
