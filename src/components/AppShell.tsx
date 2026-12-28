"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  Briefcase,
  CalendarClock,
  ClipboardPaste,
  LayoutDashboard,
  Link as LinkIcon,
  Loader2,
  Menu,
  Monitor,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Sparkles,
  Sun,
  Trophy,
  X,
  Zap,
} from "lucide-react";
import type { ExtractedPayload } from "@/lib/types";
import { getCountdown } from "@/lib/ui-utils";
import { EntryPreviewModal } from "./EntryPreviewModal";
import { type ThemePreference, useTheme } from "./ThemeProvider";
import { useTracker } from "./TrackerProvider";

const SIDEBAR_STORAGE_KEY = "trackforge-sidebar-collapsed";
const sidebarListeners = new Set<() => void>();

function subscribeSidebar(cb: () => void) {
  sidebarListeners.add(cb);
  return () => {
    sidebarListeners.delete(cb);
  };
}

function getSidebarSnapshot(): boolean {
  try {
    return localStorage.getItem(SIDEBAR_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerSidebarSnapshot(): boolean {
  return false;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, setTheme, cycleTheme } = useTheme();
  const {
    entries,
    statuses,
    aiSettings,
    previewOpen,
    previewData,
    editingEntry,
    openExtractPreview,
    openManualModal,
    closeModal,
    upsertEntry,
  } = useTracker();

  const collapsed = useSyncExternalStore(
    subscribeSidebar,
    getSidebarSnapshot,
    getServerSidebarSnapshot
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pasteUrl, setPasteUrl] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  // Keyboard shortcut: Ctrl+K / Cmd+K focuses the quick-paste URL bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleCollapsed = () => {
    const next = !getSidebarSnapshot();
    try {
      localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? "1" : "0");
    } catch {
      // ignore
    }
    for (const l of sidebarListeners) l();
  };

  const counts = useMemo(() => {
    const terminalSet = new Set(
      statuses.filter((s) => s.is_terminal).map((s) => `${s.type}:${s.name}`)
    );
    const hackathons = entries.filter((e) => e.type === "hackathon").length;
    const jobs = entries.filter((e) => e.type === "job").length;
    const dueSoon = entries.filter((e) => {
      if (!e.deadline || terminalSet.has(`${e.type}:${e.status}`)) return false;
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
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  };

  const navItems = [
    {
      href: "/",
      label: "Overview",
      icon: LayoutDashboard,
      active: pathname === "/",
      accent: "indigo",
      badge: null as number | null,
    },
    {
      href: "/hackathons",
      label: "Hackathons",
      icon: Trophy,
      active: pathname.startsWith("/hackathons"),
      accent: "violet",
      badge: counts.hackathons,
    },
    {
      href: "/jobs",
      label: "Jobs",
      icon: Briefcase,
      active: pathname.startsWith("/jobs"),
      accent: "emerald",
      badge: counts.jobs,
    },
    {
      href: "/deadlines",
      label: "Deadlines",
      icon: CalendarClock,
      active: pathname.startsWith("/deadlines"),
      accent: "amber",
      badge: counts.dueSoon > 0 ? counts.dueSoon : null,
      urgentBadge: counts.dueSoon > 0,
    },
  ];

  const renderNavLink = (item: (typeof navItems)[number], isCompact: boolean) => {
    const Icon = item.icon;
    const activeClasses =
      item.accent === "violet"
        ? "bg-violet-50 text-violet-800 dark:bg-violet-500/15 dark:text-violet-300"
        : item.accent === "emerald"
        ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300"
        : item.accent === "amber"
        ? "bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300"
        : "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950";

    const idleClasses =
      "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800/70";

    return (
      <Link
        key={item.href}
        href={item.href}
        onClick={() => setMobileMenuOpen(false)}
        title={isCompact ? item.label : undefined}
        className={`group flex items-center ${
          isCompact ? "justify-center px-2" : "justify-between px-2.5"
        } py-2 rounded-xl text-[13px] font-medium transition-colors ${
          item.active ? activeClasses : idleClasses
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          <Icon className="w-4 h-4 shrink-0" />
          {!isCompact && <span className="truncate">{item.label}</span>}
        </span>
        {!isCompact && item.badge !== null && (
          <span
            className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold tabular-nums ${
              item.urgentBadge
                ? "bg-amber-500/20 text-amber-800 dark:bg-amber-500/25 dark:text-amber-300"
                : item.active
                ? "bg-black/10 dark:bg-white/15"
                : "bg-slate-100 text-slate-500 dark:bg-zinc-800 dark:text-zinc-400"
            }`}
          >
            {item.badge}
          </span>
        )}
      </Link>
    );
  };

  const sidebarContent = (isCompact: boolean) => (
    <div className="flex flex-col h-full">
      {/* Brand Header */}
      <div
        className={`h-14 shrink-0 flex items-center border-b border-slate-200/80 dark:border-zinc-800/80 ${
          isCompact ? "justify-center px-2" : "justify-between px-3.5"
        }`}
      >
        <Link
          href="/"
          className="flex items-center gap-2.5 min-w-0"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div className="w-8 h-8 rounded-xl bg-slate-900 dark:bg-indigo-500 text-white flex items-center justify-center shadow-xs shrink-0">
            <Zap className="w-4 h-4 text-amber-300 dark:text-white" />
          </div>
          {!isCompact && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-100 truncate">
                TrackForge
              </div>
              <div className="text-[10px] font-medium text-slate-400 dark:text-zinc-500 leading-none mt-0.5">
                Local SQLite
              </div>
            </div>
          )}
        </Link>

        {!isCompact && (
          <button
            type="button"
            onClick={toggleCollapsed}
            title="Collapse sidebar"
            className="hidden md:inline-flex p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
          >
            <PanelLeftClose className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Primary Nav */}
      <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
        {!isCompact && (
          <div className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            Workspace
          </div>
        )}
        {navItems.map((item) => renderNavLink(item, isCompact))}

        <div className="my-3 border-t border-slate-200/70 dark:border-zinc-800/70" />

        <Link
          href="/settings"
          onClick={() => setMobileMenuOpen(false)}
          title={isCompact ? "Settings" : undefined}
          className={`flex items-center ${
            isCompact ? "justify-center px-2" : "justify-between px-2.5"
          } py-2 rounded-xl text-[13px] font-medium transition-colors ${
            pathname.startsWith("/settings")
              ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
              : "text-slate-600 hover:text-slate-900 hover:bg-slate-100/80 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800/70"
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Settings className="w-4 h-4 shrink-0" />
            {!isCompact && <span>Settings</span>}
          </span>
          {!isCompact && (
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                aiSettings.provider !== "none" ? "bg-indigo-500" : "bg-slate-300 dark:bg-zinc-600"
              }`}
              title={
                aiSettings.provider === "none"
                  ? "Scraper Only"
                  : `Hybrid · ${aiSettings.provider}`
              }
            />
          )}
        </Link>
      </nav>

      {/* Sidebar Footer: Theme & Expand */}
      <div className="shrink-0 p-2.5 border-t border-slate-200/80 dark:border-zinc-800/80 space-y-2">
        {isCompact ? (
          <div className="flex flex-col items-center gap-1.5">
            <button
              type="button"
              onClick={cycleTheme}
              title={`Theme: ${theme} (click to switch)`}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              {theme === "dark" ? (
                <Moon className="w-4 h-4" />
              ) : theme === "light" ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Monitor className="w-4 h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleCollapsed}
              title="Expand sidebar"
              className="hidden md:inline-flex p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <>
            <Link
              href="/settings"
              className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-100/80 dark:bg-zinc-800/60 text-[11px] font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition"
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <Sparkles
                  className={`w-3.5 h-3.5 shrink-0 ${
                    aiSettings.provider !== "none"
                      ? "text-indigo-600 dark:text-indigo-400"
                      : "text-slate-400 dark:text-zinc-500"
                  }`}
                />
                <span className="truncate">
                  {aiSettings.provider === "none"
                    ? "Scraper Only"
                    : `Hybrid · ${aiSettings.provider === "gemini" ? "Gemini" : "OpenAI"}`}
                </span>
              </span>
              <span className="text-[10px] text-slate-400 dark:text-zinc-500">Config</span>
            </Link>

            <div className="grid grid-cols-3 p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/70 dark:border-zinc-800">
              {(
                [
                  { id: "light", label: "Light", icon: Sun },
                  { id: "dark", label: "Dark", icon: Moon },
                  { id: "system", label: "Auto", icon: Monitor },
                ] as Array<{ id: ThemePreference; label: string; icon: typeof Sun }>
              ).map((opt) => {
                const Icon = opt.icon;
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setTheme(opt.id)}
                    className={`flex items-center justify-center gap-1 py-1 rounded-lg text-[11px] font-medium transition cursor-pointer ${
                      active
                        ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-2xs"
                        : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );

  return (
    <div className="h-screen w-full overflow-hidden flex bg-[#f8f9fb] dark:bg-[#09090b] text-slate-900 dark:text-zinc-100">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex flex-col shrink-0 bg-white dark:bg-[#111114] border-r border-slate-200/80 dark:border-zinc-800/80 transition-[width] duration-200 ${
          collapsed ? "w-[64px]" : "w-[228px]"
        }`}
      >
        {sidebarContent(collapsed)}
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 md:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/45 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-[248px] bg-white dark:bg-[#111114] border-r border-slate-200 dark:border-zinc-800 h-full shadow-2xl">
            {sidebarContent(false)}
          </aside>
        </div>
      )}

      {/* Main Shell Area */}
      <div className="flex-1 min-w-0 flex flex-col h-full overflow-hidden">
        {/* Compact Top Command / Quick-Paste Bar */}
        <header className="h-14 shrink-0 bg-white/90 dark:bg-[#111114]/90 backdrop-blur-md border-b border-slate-200/80 dark:border-zinc-800/80 px-3 sm:px-5 flex items-center gap-2.5 z-20">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="md:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:text-zinc-400 dark:hover:bg-zinc-800 cursor-pointer"
          >
            <Menu className="w-4 h-4" />
          </button>

          <form onSubmit={handleExtractUrl} className="flex-1 flex items-center gap-2 min-w-0 max-w-3xl">
            <div className="relative flex-1 min-w-0">
              <LinkIcon className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                value={pasteUrl}
                onChange={(e) => {
                  setPasteUrl(e.target.value);
                  if (extractError) setExtractError("");
                }}
                placeholder="Paste a hackathon or job URL to auto-extract... (Ctrl+K)"
                className="w-full h-9 rounded-xl bg-slate-100/80 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800 pl-8.5 pr-3 text-xs sm:text-[13px] text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:bg-white dark:focus:bg-zinc-950 focus:border-indigo-500 dark:focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 transition"
              />
            </div>

            <button
              type="submit"
              disabled={extracting || !pasteUrl.trim()}
              className="h-9 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shrink-0 shadow-2xs"
            >
              {extracting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span className="hidden sm:inline">Extracting</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Extract</span>
                </>
              )}
            </button>
          </form>

          <div className="flex items-center gap-1.5 shrink-0 ml-auto">
            <button
              type="button"
              onClick={() => openManualModal(defaultAddType, true)}
              title="Paste page text to extract details"
              className="h-9 px-2.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-600 dark:text-zinc-300 text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Paste Text</span>
            </button>

            <button
              type="button"
              onClick={() => openManualModal(defaultAddType, false)}
              className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-zinc-100 hover:bg-slate-800 dark:hover:bg-white text-white dark:text-zinc-950 text-xs font-semibold inline-flex items-center gap-1.5 transition cursor-pointer shadow-2xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Entry</span>
            </button>
          </div>
        </header>

        {/* Floating extraction error banner (compact, dismissible) */}
        {extractError && (
          <div className="shrink-0 bg-rose-50 dark:bg-rose-950/50 border-b border-rose-200 dark:border-rose-500/30 px-4 py-2 flex items-center justify-between gap-3 text-xs text-rose-800 dark:text-rose-200">
            <div className="flex items-center gap-2 min-w-0">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{extractError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setExtractError("");
                  openManualModal(defaultAddType, true);
                }}
                className="font-semibold underline cursor-pointer"
              >
                Paste text instead
              </button>
              <button
                type="button"
                onClick={() => setExtractError("")}
                className="p-0.5 rounded hover:bg-rose-200/50 dark:hover:bg-rose-500/20 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Active Page Canvas */}
        <main className="flex-1 min-h-0 flex flex-col overflow-hidden">{children}</main>
      </div>

      {/* Global Quick-Extract / New Entry Modal */}
      <EntryPreviewModal
        open={previewOpen}
        initialData={previewData}
        editingEntry={editingEntry}
        statuses={statuses}
        onClose={closeModal}
        onSaved={upsertEntry}
      />
    </div>
  );
}
