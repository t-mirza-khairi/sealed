"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import {
  TASKBAR_HEIGHT,
  buildCurvedTaskbarPath,
  computeTabCenterX,
} from "./mobileTaskbarPath";

export type MobileTaskbarItem = {
  key: string;
  href: string;
  label: string;
  srStatus?: string;
  icon: LucideIcon;
  active: boolean;
  badgeText?: string;
  badgeTone?: "default" | "pending";
  statusTone?: "done" | "pending";
};

type MobileBottomTaskbarProps = {
  ariaLabel: string;
  items: MobileTaskbarItem[];
};

function TaskbarIconDecoration({ item }: { item: MobileTaskbarItem }) {
  if (item.badgeText !== undefined) {
    const toneClass =
      item.badgeTone === "pending"
        ? "bg-[#fef3c7] text-[#92400e] ring-2 ring-[#0e6359]"
        : "bg-[#4ad0be] text-[#0e6359] ring-2 ring-[#0e6359]";
    return (
      <span
        aria-hidden
        className={`absolute -top-1.5 -right-3 h-[18px] min-w-[18px] rounded-full px-1 text-center text-[10px] font-bold leading-[18px] tabular-nums ${toneClass}`}
      >
        {item.badgeText}
      </span>
    );
  }
  if (item.statusTone === "done") {
    return (
      <span
        aria-hidden
        className="absolute -top-0.5 -right-1.5 size-2 rounded-full bg-[#4ad0be] ring-2 ring-[#0e6359]"
      />
    );
  }
  if (item.statusTone === "pending") {
    return (
      <span
        aria-hidden
        className="absolute -top-0.5 -right-1.5 size-2 rounded-full bg-[#d97706] ring-2 ring-[#0e6359]"
      />
    );
  }
  return null;
}

export function MobileBottomTaskbar({ ariaLabel, items }: MobileBottomTaskbarProps) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [barWidth, setBarWidth] = useState(375);

  useEffect(() => {
    const el = rowRef.current;
    if (!el) return;
    const update = () => {
      const next = el.scrollWidth > el.clientWidth ? el.scrollWidth : el.clientWidth;
      if (next > 0) setBarWidth(next);
    };
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [items.length]);

  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.active),
  );
  const centerX = computeTabCenterX(barWidth, items.length, activeIndex);
  const pathD = buildCurvedTaskbarPath(barWidth, centerX, TASKBAR_HEIGHT);
  const scrollable = items.length > 5;
  const compactFive = items.length === 5;

  const content = (
    <div ref={rowRef} className={`relative w-full pt-6 ${scrollable ? "min-w-max" : ""}`}>
      <svg
        viewBox={`0 0 ${Math.max(1, Math.round(barWidth))} ${TASKBAR_HEIGHT}`}
        preserveAspectRatio="none"
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-6 h-[68px] w-full [filter:drop-shadow(0_-4px_12px_rgba(14,99,89,0.16))]"
      >
        <path d={pathD} fill="#0e6359" />
      </svg>

      <div className="pointer-events-auto relative flex h-[68px] items-end">
        {items.map((item) => {
          const Icon = item.icon;
          const labelClass = compactFive
            ? "text-[10.5px] tracking-[-0.01em]"
            : "text-[11px]";
          return (
            <Link
              key={item.key}
              href={item.href}
              aria-current={item.active ? "page" : undefined}
              className={`relative flex h-[68px] flex-col items-center justify-end pb-2.5 transition-colors motion-reduce:transition-none focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#4ad0be] ${
                scrollable
                  ? "min-w-[74px] shrink-0 flex-1 px-1"
                  : compactFive
                  ? "min-w-0 flex-1 px-0.5"
                  : "min-w-0 flex-1 px-1.5"
              }`}
            >
              {item.active ? (
                <span className="absolute -top-[24px] left-1/2 flex size-[50px] -translate-x-1/2 items-center justify-center rounded-full bg-white text-[#0e6359] shadow-[0_6px_18px_-4px_rgba(14,99,89,0.34),0_2px_6px_rgba(29,29,31,0.12)]">
                  <Icon size={22} aria-hidden />
                  <TaskbarIconDecoration item={item} />
                </span>
              ) : (
                <span className="relative mb-1.5 inline-flex items-center justify-center text-[#c7ebe6]">
                  <Icon size={21} aria-hidden />
                  <TaskbarIconDecoration item={item} />
                </span>
              )}
              <span
                className={`max-w-full truncate leading-none ${labelClass} ${
                  item.active ? "font-semibold text-white" : "font-medium text-[#c7ebe6]"
                }`}
              >
                {item.label}
              </span>
              {item.srStatus && <span className="sr-only"> ({item.srStatus})</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );

  return (
    <nav
      aria-label={ariaLabel}
      className="pointer-events-none fixed inset-x-0 bottom-0 z-40 lg:hidden print:hidden"
    >
      {scrollable ? (
        <div className="pointer-events-auto overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {content}
        </div>
      ) : (
        content
      )}
      <div aria-hidden className="h-[env(safe-area-inset-bottom)] bg-[#0e6359]" />
    </nav>
  );
}
