"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getCountdown, getWaitingInfo } from "@/lib/ui-utils";
import { SURFACE_TONES, useTheme } from "./ThemeProvider";
import { useTracker } from "./TrackerProvider";

interface CommandItem {
  id: string;
  group: "Actions" | "Navigate" | "Surface & Theme" | "Entries";
  label: string;
  subtitle?: string;
  shortcut?: string[];
  badge?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  onFocusUrlBar: () => void;
  onInspectEntry?: (entryId: string) => void;
}

export function CommandPalette({
  open,
  onClose,
  onFocusUrlBar,
  onInspectEntry,
}: CommandPaletteProps) {
  if (!open) return null;
  return (
    <CommandPaletteInner
      onClose={onClose}
      onFocusUrlBar={onFocusUrlBar}
      onInspectEntry={onInspectEntry}
    />
  );
}

function CommandPaletteInner({
  onClose,
  onFocusUrlBar,
  onInspectEntry,
}: Omit<CommandPaletteProps, "open">) {
  const router = useRouter();
  const { entries, openManualModal } = useTracker();
  const { setTheme, surfaceTone, setSurfaceTone } = useTheme();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    requestAnimationFrame(() => inputRef.current?.focus());
  }, []);

  const items = useMemo<CommandItem[]>(() => {
    const actions: CommandItem[] = [
      {
        id: "act-add-job",
        group: "Actions",
        label: "Add Job Application",
        subtitle: "Open manual entry form for Jobs",
        shortcut: ["C", "J"],
        run: () => {
          onClose();
          openManualModal("job", false);
        },
      },
      {
        id: "act-add-hack",
        group: "Actions",
        label: "Add Hackathon",
        subtitle: "Open manual entry form for Hackathons",
        shortcut: ["C", "H"],
        run: () => {
          onClose();
          openManualModal("hackathon", false);
        },
      },
      {
        id: "act-paste-text",
        group: "Actions",
        label: "Extract from Pasted Text",
        subtitle: "Parse unstructured job or hackathon description",
        shortcut: ["C", "P"],
        run: () => {
          onClose();
          openManualModal("job", true);
        },
      },
      {
        id: "act-focus-url",
        group: "Actions",
        label: "Focus URL Extractor",
        subtitle: "Paste a link from Devpost, Greenhouse, Lever, Ashby, Unstop",
        shortcut: ["/"],
        run: () => {
          onClose();
          requestAnimationFrame(() => onFocusUrlBar());
        },
      },
    ];

    const nav: CommandItem[] = [
      {
        id: "nav-overview",
        group: "Navigate",
        label: "Overview",
        shortcut: ["G", "O"],
        run: () => {
          onClose();
          router.push("/");
        },
      },
      {
        id: "nav-hackathons",
        group: "Navigate",
        label: "Hackathons",
        shortcut: ["G", "H"],
        run: () => {
          onClose();
          router.push("/hackathons");
        },
      },
      {
        id: "nav-jobs",
        group: "Navigate",
        label: "Jobs",
        shortcut: ["G", "J"],
        run: () => {
          onClose();
          router.push("/jobs");
        },
      },
      {
        id: "nav-deadlines",
        group: "Navigate",
        label: "Deadlines",
        shortcut: ["G", "D"],
        run: () => {
          onClose();
          router.push("/deadlines");
        },
      },
      {
        id: "nav-settings",
        group: "Navigate",
        label: "Settings",
        shortcut: ["G", "S"],
        run: () => {
          onClose();
          router.push("/settings");
        },
      },
    ];

    const themes: CommandItem[] = [
      {
        id: "theme-dark",
        group: "Surface & Theme",
        label: "Switch to Dark Mode",
        run: () => {
          setTheme("dark");
          onClose();
        },
      },
      {
        id: "theme-light",
        group: "Surface & Theme",
        label: "Switch to Light Mode",
        run: () => {
          setTheme("light");
          onClose();
        },
      },
      {
        id: "theme-system",
        group: "Surface & Theme",
        label: "Use System Theme",
        run: () => {
          setTheme("system");
          onClose();
        },
      },
      ...SURFACE_TONES.map((tone) => ({
        id: `tone-${tone.id}`,
        group: "Surface & Theme" as const,
        label: `Surface: ${tone.label}`,
        subtitle: tone.description,
        badge: surfaceTone === tone.id ? "Active" : undefined,
        run: () => {
          setSurfaceTone(tone.id);
          onClose();
        },
      })),
    ];

    const entryItems: CommandItem[] = entries.map((entry) => {
      const cd = getCountdown(entry.deadline);
      const waiting = getWaitingInfo(entry.applied_at, entry.created_at);
      const timeMeta =
        entry.type === "job"
          ? entry.deadline
            ? ` · OA ${cd.shortLabel}`
            : ` · ${waiting.shortLabel}`
          : entry.deadline
          ? ` · ${cd.shortLabel}`
          : "";
      return {
        id: `entry-${entry.id}`,
        group: "Entries",
        label: entry.title,
        subtitle: `${entry.organization || entry.platform || "Entry"} · ${entry.status}${timeMeta}`,
        badge: entry.is_archived
          ? "Archived"
          : entry.type === "hackathon"
          ? "Hackathon"
          : "Job",
        run: () => {
          onClose();
          if (onInspectEntry) {
            onInspectEntry(entry.id);
          } else {
            router.push(`/entries/${entry.id}`);
          }
        },
      };
    });

    return [...actions, ...nav, ...entryItems, ...themes];
  }, [entries, surfaceTone, onClose, openManualModal, onFocusUrlBar, onInspectEntry, router, setTheme, setSurfaceTone]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      const nonEntries = items.filter((i) => i.group !== "Entries");
      const topEntries = items.filter((i) => i.group === "Entries").slice(0, 5);
      return [...nonEntries.slice(0, 9), ...topEntries, ...nonEntries.slice(9)];
    }
    return items.filter(
      (i) =>
        i.label.toLowerCase().includes(q) ||
        (i.subtitle && i.subtitle.toLowerCase().includes(q)) ||
        i.group.toLowerCase().includes(q)
    );
  }, [items, query]);

  const clampedIndex = Math.min(activeIndex, Math.max(filtered.length - 1, 0));

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === "Enter" && filtered[clampedIndex]) {
        e.preventDefault();
        filtered[clampedIndex].run();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [filtered, clampedIndex, onClose]);

  const groups: CommandItem["group"][] = ["Actions", "Navigate", "Entries", "Surface & Theme"];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[13vh] px-4 bg-black/50 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl border border-[var(--ln2)] bg-[var(--sf1)] shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-5 py-4 border-b border-[var(--ln2)]">
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Search entries or type a command..."
            className="flex-1 bg-transparent text-[15px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none"
          />
          <kbd className="kbd-cap">ESC</kbd>
        </div>

        <div className="max-h-[55vh] overflow-y-auto p-2 space-y-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--muted)]">
              No matching commands or entries for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            groups.map((group) => {
              const groupItems = filtered.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;
              return (
                <div key={group}>
                  <div className="px-2.5 py-1 text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                    {group}
                  </div>
                  <div className="space-y-0.5">
                    {groupItems.map((item) => {
                      const flatIdx = filtered.indexOf(item);
                      const isActive = flatIdx === clampedIndex;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onMouseEnter={() => setActiveIndex(flatIdx)}
                          onClick={item.run}
                          className={`w-full flex items-center justify-between gap-3 px-3 py-2 text-left transition cursor-pointer ${
                            isActive
                              ? "bg-[var(--sf2)] text-[var(--tx)] border-l-2 border-l-[var(--accent)]"
                              : "text-[var(--tx)]/80 hover:bg-[var(--sf2)]/60 border-l-2 border-l-transparent"
                          }`}
                        >
                          <span className="min-w-0">
                            <span className="block text-[13px] font-medium truncate">
                              {item.label}
                            </span>
                            {item.subtitle && (
                              <span className="block text-[11px] text-[var(--tx2)] truncate">
                                {item.subtitle}
                              </span>
                            )}
                          </span>
                          <span className="flex items-center gap-1.5 shrink-0">
                            {item.badge && (
                              <span className="px-2 py-0.5 border border-[var(--ln2)] bg-[var(--bg)] text-[10px] font-mono uppercase text-[var(--tx2)]">
                                {item.badge}
                              </span>
                            )}
                            {item.shortcut?.map((key) => (
                              <kbd key={key} className="kbd-cap">
                                {key}
                              </kbd>
                            ))}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="px-4 py-2 border-t border-[var(--hairline)] bg-[var(--surface-subtle)] flex items-center justify-between text-[11px] text-[var(--muted)]">
          <span>Use arrow keys to navigate, Enter to run</span>
          <span className="font-mono text-[10px] uppercase">
            {SURFACE_TONES.find((t) => t.id === surfaceTone)?.label}
          </span>
        </div>
      </div>
    </div>
  );
}
