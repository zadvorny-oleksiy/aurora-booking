"use client";

import { useState, type ReactNode } from "react";

type Tip = { value: string; label: string; x: number; y: number };

/**
 * One hover/focus tooltip for every chart inside it. A mark opts in with `data-tip-value` and
 * `data-tip-label`; the same text is in its aria-label and in each chart's table view, so the
 * tooltip only enhances — nothing is reachable by hover alone. Text is rendered by React (escaped).
 */
export function ChartTooltips({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);

  function show(target: EventTarget | null, x?: number, y?: number) {
    const mark = target instanceof Element ? target.closest<HTMLElement>("[data-tip-value]") : null;
    if (!mark) return setTip(null);
    const rect = mark.getBoundingClientRect();
    setTip({
      value: mark.dataset.tipValue ?? "",
      label: mark.dataset.tipLabel ?? "",
      x: x ?? rect.left + rect.width / 2,
      y: y ?? rect.top,
    });
  }

  return (
    <div
      className="min-w-0"
      onPointerMove={(e) => show(e.target, e.clientX, e.clientY)}
      onPointerLeave={() => setTip(null)}
      onFocus={(e) => show(e.target)}
      onBlur={() => setTip(null)}
    >
      {children}
      {tip && (
        <div
          role="presentation"
          className="pointer-events-none fixed z-50 grid -translate-x-1/2 -translate-y-[calc(100%+10px)] gap-0.5 rounded-md border bg-popover px-2.5 py-1.5 text-popover-foreground shadow-md"
          style={{ left: tip.x, top: tip.y }}
        >
          <span className="text-sm font-semibold">{tip.value}</span>
          <span className="text-xs text-muted-foreground">{tip.label}</span>
        </div>
      )}
    </div>
  );
}
