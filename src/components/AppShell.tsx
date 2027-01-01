"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ExtractedPayload } from "@/lib/types";
import { getCountdown, isEntryArchived } from "@/lib/ui-utils";
import { CommandPalette } from "./CommandPalette";
import { EmailUpdateModal } from "./EmailUpdateModal";
import { EntryDetailDrawer } from "./EntryDetailDrawer";
import { EntryPreviewModal } from "./EntryPreviewModal";
import { useTracker } from "./TrackerProvider";

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const {
    entries,
    statuses,
    previewOpen,
    previewData,
    editingEntry,
    openExtractPreview,
    openManualModal,
    openInspectDrawer,
    closeModal,
    upsertEntry,
  } = useTracker();

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [urlBarOpen, setUrlBarOpen] = useState(false);
  const [pasteUrl, setPasteUrl] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");
  const urlInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (
        e.key === "/" &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !(
          e.target instanceof HTMLInputElement ||
          e.target instanceof HTMLTextAreaElement ||
          e.target instanceof HTMLSelectElement
        )
      ) {
        e.preventDefault();
        setUrlBarOpen(true);
        requestAnimationFrame(() => {
          urlInputRef.current?.focus();
          urlInputRef.current?.select();
        });
      } else if (e.key === "Escape" && urlBarOpen) {
        setUrlBarOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [urlBarOpen]);

  const counts = useMemo(() => {
    const hackathons = entries.filter(
      (e) => e.type === "hackathon" && !isEntryArchived(e, statuses)
    ).length;
    const jobs = entries.filter(
      (e) => e.type === "job" && !isEntryArchived(e, statuses)
    ).length;
    const dueSoon = entries.filter((e) => {
      if (!e.deadline || isEntryArchived(e, statuses)) return false;
      const cd = getCountdown(e.deadline);
      return cd.daysDiff !== null && cd.daysDiff <= 7;
    }).length;
    return { hackathons, jobs, dueSoon };
  }, [entries, statuses]);

  const defaultAddType = pathname.startsWith("/hackathons") ? "hackathon" : "job";

  const handleExtractUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteUrl.trim()) return;
    setExtractError("");
    setExtracting(true);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: pasteUrl.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not extract details from that link.");
      }
      openExtractPreview(json.extracted as ExtractedPayload);
      setPasteUrl("");
      setUrlBarOpen(false);
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  };

  const navItems = [
    { href: "/", label: "Overview", active: pathname === "/", count: null as number | null },
    {
      href: "/hackathons",
      label: "Hackathons",
      active: pathname.startsWith("/hackathons"),
      count: counts.hackathons,
    },
    {
      href: "/jobs",
      label: "Jobs",
      active: pathname.startsWith("/jobs"),
      count: counts.jobs,
    },
    {
      href: "/deadlines",
      label: "Deadlines",
      active: pathname.startsWith("/deadlines"),
      count: counts.dueSoon > 0 ? counts.dueSoon : null,
      urgent: counts.dueSoon > 0,
    },
    {
      href: "/settings",
      label: "Settings",
      active: pathname.startsWith("/settings"),
      count: null as number | null,
    },
  ];

  return (
    <div className="h-screen w-full overflow-hidden flex flex-col bg-[var(--bg)] text-[var(--tx)] relative">
      {/* Obsidian Floating Frosted Pill Navigation Capsule */}
      <div className="fixed top-3 left-0 right-0 z-50 flex justify-center px-3 pointer-events-none">
        <header className="ob-cap pointer-events-auto flex items-center gap-1 lg:gap-2 pl-4 lg:pl-5 pr-1.5 py-1.5 w-auto max-w-[calc(100vw-24px)] overflow-hidden">
          <Link
            href="/"
            className="flex items-center gap-2 pr-2.5 lg:pr-4 shrink-0 border-r border-[var(--ln)]"
          >
            <span className="ob-display text-[17px] lg:text-[21px] tracking-[0.02em] text-[var(--tx)]">
              TrackForge
            </span>
            <span className="ob-rec shrink-0" />
          </Link>

          <nav className="hidden md:flex items-center gap-0.5 px-0.5 min-w-0">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 lg:px-3.5 py-2 rounded-full text-[11.5px] lg:text-[12.5px] font-bold uppercase tracking-[0.04em] transition whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 ${
                  item.active
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--tx2)] hover:text-[var(--tx)] hover:bg-[var(--sf2)]"
                }`}
              >
                <span>{item.label}</span>
                {item.count !== null && (
                  <span
                    className={`font-mono text-[10.5px] tabular-nums ${
                      item.active
                        ? "opacity-75"
                        : item.urgent
                        ? "text-[var(--accent-text)]"
                        : "text-[var(--tx3)]"
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-1 lg:gap-1.5 pl-0.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setUrlBarOpen((prev) => !prev);
                requestAnimationFrame(() => urlInputRef.current?.focus());
              }}
              className="hidden sm:inline-flex px-2.5 lg:px-3 py-2 rounded-full text-[11px] lg:text-[11.5px] font-mono uppercase tracking-[0.05em] text-[var(--tx2)] hover:text-[var(--tx)] hover:bg-[var(--sf2)] transition cursor-pointer shrink-0"
            >
              Extract
            </button>
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="hidden xl:inline-flex px-3 py-2 rounded-full text-[11.5px] font-mono uppercase tracking-[0.06em] text-[var(--tx2)] hover:text-[var(--tx)] hover:bg-[var(--sf2)] transition cursor-pointer shrink-0"
            >
              Ctrl K
            </button>
            <button
              type="button"
              onClick={() => openManualModal(defaultAddType, false)}
              className="px-3 lg:px-4 py-2 rounded-full bg-[var(--tx)] text-[var(--bg)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)] text-[11.5px] lg:text-[12px] font-extrabold uppercase tracking-[0.04em] transition cursor-pointer whitespace-nowrap shrink-0"
            >
              New Entry
            </button>
          </div>
        </header>
      </div>

      {/* Mobile Compact Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[var(--sf1)]/95 backdrop-blur-md border-t border-[var(--ln)] flex items-center justify-around py-2 px-1">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`px-2.5 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wide ${
              item.active ? "bg-[var(--accent)] text-[var(--on-accent)]" : "text-[var(--tx2)]"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {/* Slide-Down Quick URL Extractor Overlay (triggered via "Extract" or "/") */}
      {urlBarOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center pt-24 px-4 bg-black/70 backdrop-blur-sm"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setUrlBarOpen(false);
          }}
        >
          <div className="w-full max-w-2xl bg-[var(--sf1)] border border-[var(--ln2)] p-5 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <span className="ob-mono text-[var(--accent-text)]">Auto-Extract Link</span>
              <button
                type="button"
                onClick={() => setUrlBarOpen(false)}
                className="ob-mono text-[var(--tx2)] hover:text-[var(--tx)] cursor-pointer"
              >
                ESC
              </button>
            </div>
            <form onSubmit={handleExtractUrl} className="flex flex-col sm:flex-row gap-3">
              <input
                ref={urlInputRef}
                type="text"
                value={pasteUrl}
                onChange={(e) => {
                  setPasteUrl(e.target.value);
                  if (extractError) setExtractError("");
                }}
                placeholder="Paste a Devpost, Devfolio, Unstop, Greenhouse, Lever, or Ashby URL..."
                className="flex-1 h-12 bg-[var(--bg)] border border-[var(--ln2)] px-4 text-[15px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
              />
              <button
                type="submit"
                disabled={extracting || !pasteUrl.trim()}
                className="ob-btn shrink-0"
              >
                {extracting ? "Extracting..." : "Extract"}
              </button>
            </form>
            {extractError && (
              <p className="mt-3 text-sm text-rose-400">{extractError}</p>
            )}
            <div className="mt-3 flex items-center justify-between text-[13px] text-[var(--tx2)]">
              <span>Supports JSON-LD, OpenGraph, and major boards</span>
              <button
                type="button"
                onClick={() => {
                  setUrlBarOpen(false);
                  openManualModal(defaultAddType, true);
                }}
                className="underline hover:text-[var(--accent-text)] cursor-pointer"
              >
                Paste text instead
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Full-Bleed Main Content (consistent top clearance on every route) */}
      <main className="flex-1 min-h-0 flex flex-col overflow-hidden pt-18 pb-14 md:pb-0">
        {children}
      </main>

      <EntryPreviewModal
        open={previewOpen}
        initialData={previewData}
        editingEntry={editingEntry}
        existingEntries={entries}
        statuses={statuses}
        onClose={closeModal}
        onSaved={upsertEntry}
      />

      <EmailUpdateModal />

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        onFocusUrlBar={() => {
          setUrlBarOpen(true);
          requestAnimationFrame(() => {
            urlInputRef.current?.focus();
            urlInputRef.current?.select();
          });
        }}
        onInspectEntry={openInspectDrawer}
      />

      <EntryDetailDrawer />
    </div>
  );
}
