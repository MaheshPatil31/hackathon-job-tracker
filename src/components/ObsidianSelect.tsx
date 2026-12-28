"use client";

import React, { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface SelectOption {
  value: string;
  label: string;
}

interface ObsidianSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  ariaLabel: string;
  prefixIcon?: React.ReactNode;
  className?: string;
  buttonClassName?: string;
  align?: "left" | "right";
  compact?: boolean;
}

export function ObsidianSelect({
  value,
  onChange,
  options,
  ariaLabel,
  prefixIcon,
  className = "",
  buttonClassName = "",
  align = "left",
  compact = false,
}: ObsidianSelectProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  const selected = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={`relative inline-block ${className}`}>
      <button
        type="button"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={
          buttonClassName ||
          `w-full inline-flex items-center justify-between gap-2 border transition cursor-pointer whitespace-nowrap focus:outline-none ${
            compact ? "h-7 px-2.5 text-xs font-semibold rounded-full" : "h-9 px-3 text-[13px] font-medium"
          } ${
            open
              ? "border-[var(--accent)] bg-[var(--sf1)] text-[var(--tx)]"
              : "border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--tx)]"
          }`
        }
      >
        <span className="inline-flex items-center gap-1.5 min-w-0">
          {prefixIcon && <span className="shrink-0 text-[var(--tx3)]">{prefixIcon}</span>}
          <span className="truncate">{selected?.label ?? value}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 shrink-0 opacity-75 transition-transform duration-150 ${
            open ? "rotate-180 text-[var(--accent-text)]" : ""
          }`}
        />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label={ariaLabel}
          onClick={(e) => e.stopPropagation()}
          className={`absolute z-50 mt-1.5 min-w-full w-max max-h-64 overflow-y-auto bg-[var(--sf1)] border border-[var(--ln2)] shadow-2xl py-1 ${
            align === "right" ? "right-0" : "left-0"
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <li key={opt.value} role="option" aria-selected={active}>
                <button
                  type="button"
                  onClick={() => {
                    onChange(opt.value);
                    setOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-4 px-3 py-2 text-left text-[13px] whitespace-nowrap transition cursor-pointer ${
                    active
                      ? "bg-[var(--accent)] text-[var(--on-accent)] font-bold"
                      : "text-[var(--tx)] hover:bg-[var(--sf2)] font-medium"
                  }`}
                >
                  <span>{opt.label}</span>
                  {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
