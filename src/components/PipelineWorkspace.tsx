"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  Archive,
  ArrowUpDown,
  BellRing,
  Columns3,
  Loader2,
  Plus,
  Search,
  Table as TableIcon,
} from "lucide-react";
import type { EntryType, Priority } from "@/lib/types";
import { getCountdown, getStaleInfo, isEntryArchived, STATUS_COLORS } from "@/lib/ui-utils";
import { EntriesTable } from "./EntriesTable";
import { KanbanBoard } from "./KanbanBoard";
import { ObsidianSelect } from "./ObsidianSelect";
import { useTracker } from "./TrackerProvider";

type ViewMode = "kanban" | "table";
type ScopeMode = "active" | "archived";
type SortOption = "stage" | "deadline" | "updated" | "applied" | "waiting" | "priority" | "title";

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };
const viewModeListeners = new Set<() => void>();

function subscribeViewMode(cb: () => void) {
  viewModeListeners.add(cb);
  return () => {
    viewModeListeners.delete(cb);
  };
}

export function PipelineWorkspace({ type }: { type: EntryType }) {
  const {
    entries,
    statuses,
    reminderSettings,
    loading,
    updateEntryStatus,
    toggleArchiveEntry,
    bulkUpdateEntries,
    createStatus,
    openManualModal,
    openEditModal,
  } = useTracker();

  const isHackathon = type === "hackathon";
  const storageKey = `trackforge-view-v2-${type}`;
  const viewMode = useSyncExternalStore<ViewMode>(
    subscribeViewMode,
    () => {
      try {
        const saved = localStorage.getItem(storageKey);
        if (saved === "table" || saved === "kanban") return saved;
      } catch {
        // ignore
      }
      return "table";
    },
    () => "table"
  );

  const [scope, setScope] = useState<ScopeMode>("active");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [dueSoonOnly, setDueSoonOnly] = useState(false);
  const [staleOnly, setStaleOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>(isHackathon ? "deadline" : "stage");

  const handleSetViewMode = (mode: ViewMode) => {
    try {
      localStorage.setItem(storageKey, mode);
    } catch {
      // ignore
    }
    for (const l of viewModeListeners) l();
  };

  const handleScopeSwitch = (nextScope: ScopeMode) => {
    setScope(nextScope);
    setStatusFilter("all");
    setDueSoonOnly(false);
    setStaleOnly(false);
  };

  const typeStatuses = useMemo(
    () => statuses.filter((s) => s.type === type).sort((a, b) => a.position - b.position),
    [statuses, type]
  );

  const activeStatuses = useMemo(
    () => typeStatuses.filter((s) => !s.auto_archive),
    [typeStatuses]
  );

  const stagePositionMap = useMemo(() => {
    const map = new Map<string, number>();
    typeStatuses.forEach((s, idx) => map.set(s.name, idx));
    return map;
  }, [typeStatuses]);

  const typeEntries = useMemo(
    () => entries.filter((e) => e.type === type),
    [entries, type]
  );

  const { activeEntries, archivedEntries } = useMemo(() => {
    const active: typeof typeEntries = [];
    const archived: typeof typeEntries = [];
    for (const entry of typeEntries) {
      if (isEntryArchived(entry, typeStatuses)) {
        archived.push(entry);
      } else {
        active.push(entry);
      }
    }
    return { activeEntries: active, archivedEntries: archived };
  }, [typeEntries, typeStatuses]);

  // Domain-specific KPI counts
  const metrics = useMemo(() => {
    if (isHackathon) {
      const inFunnel = activeEntries.filter((e) =>
        ["Interested", "Applied", "Pitch Submitted"].includes(e.status)
      ).length;
      const dueSoon = activeEntries.filter((e) => {
        if (!e.deadline) return false;
        const cd = getCountdown(e.deadline);
        return cd.daysDiff !== null && cd.daysDiff <= 7;
      }).length;
      const selectedOrLive = activeEntries.filter((e) =>
        ["Selected", "In Hackathon"].includes(e.status)
      ).length;
      const wins = activeEntries.filter((e) => e.status === "Won").length;
      return { inFunnel, dueSoon, selectedOrLive, wins };
    }

    const appliedWaiting = activeEntries.filter((e) => e.status === "Applied").length;
    const saved = activeEntries.filter((e) => e.status === "Saved").length;
    const oa = activeEntries.filter((e) => e.status === "Assessment / OA").length;
    const interview = activeEntries.filter((e) => e.status === "Interview").length;
    const offer = activeEntries.filter((e) => e.status === "Offer Letter").length;
    return { appliedWaiting, saved, oa, interview, offer };
  }, [activeEntries, isHackathon]);

  const staleCount = useMemo(
    () =>
      activeEntries.filter(
        (e) =>
          getStaleInfo(
            e,
            reminderSettings.staleJobDays,
            reminderSettings.staleHackathonDays
          ).isStale
      ).length,
    [activeEntries, reminderSettings.staleJobDays, reminderSettings.staleHackathonDays]
  );

  const scopeEntries = scope === "active" ? activeEntries : archivedEntries;

  // Stage filter chips with live counts
  const stageChips = useMemo(() => {
    if (scope === "active") {
      return activeStatuses.map((s) => ({
        name: s.name,
        color: s.color,
        count: activeEntries.filter((e) => e.status === s.name).length,
      }));
    }
    // For archived view, include all statuses that have archived items (plus default closed stages)
    const countMap = new Map<string, number>();
    for (const e of archivedEntries) {
      countMap.set(e.status, (countMap.get(e.status) ?? 0) + 1);
    }
    const ordered: Array<{ name: string; color: (typeof typeStatuses)[number]["color"]; count: number }> = [];
    for (const s of typeStatuses) {
      const c = countMap.get(s.name) ?? 0;
      if (c > 0 || s.auto_archive) {
        ordered.push({ name: s.name, color: s.color, count: c });
        countMap.delete(s.name);
      }
    }
    for (const [legacyName, count] of countMap.entries()) {
      ordered.push({ name: legacyName, color: "slate", count });
    }
    return ordered;
  }, [scope, activeStatuses, activeEntries, archivedEntries, typeStatuses]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopeEntries
      .filter((e) => {
        if (statusFilter === "__selected_live__") {
          if (!["Selected", "In Hackathon"].includes(e.status)) return false;
        } else if (statusFilter !== "all" && e.status !== statusFilter) {
          return false;
        }
        if (dueSoonOnly) {
          if (!e.deadline) return false;
          const cd = getCountdown(e.deadline);
          if (cd.daysDiff === null || cd.daysDiff > 7) return false;
        }
        if (staleOnly) {
          if (
            !getStaleInfo(
              e,
              reminderSettings.staleJobDays,
              reminderSettings.staleHackathonDays
            ).isStale
          ) {
            return false;
          }
        }
        if (priorityFilter !== "all" && e.priority !== priorityFilter) return false;
        if (q) {
          const hay =
            `${e.title} ${e.organization} ${e.platform} ${e.location} ${e.team_members} ${e.outcome} ${e.tags.join(" ")} ${e.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "stage") {
          const rankA = stagePositionMap.get(a.status) ?? -1;
          const rankB = stagePositionMap.get(b.status) ?? -1;
          // Furthest progressed stage first
          if (rankB !== rankA) return rankB - rankA;
          return b.updated_at.localeCompare(a.updated_at);
        }
        if (sortBy === "deadline") {
          if (!a.deadline && !b.deadline) return b.updated_at.localeCompare(a.updated_at);
          if (!a.deadline) return 1;
          if (!b.deadline) return -1;
          return a.deadline.localeCompare(b.deadline);
        }
        if (sortBy === "applied") {
          const aDate = a.applied_at || a.created_at.slice(0, 10);
          const bDate = b.applied_at || b.created_at.slice(0, 10);
          return bDate.localeCompare(aDate);
        }
        if (sortBy === "waiting") {
          const aDate = a.applied_at || a.created_at.slice(0, 10);
          const bDate = b.applied_at || b.created_at.slice(0, 10);
          return aDate.localeCompare(bDate);
        }
        if (sortBy === "priority") {
          const diff = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
          if (diff !== 0) return diff;
          return b.updated_at.localeCompare(a.updated_at);
        }
        if (sortBy === "title") {
          return a.title.localeCompare(b.title);
        }
        return b.updated_at.localeCompare(a.updated_at);
      });
  }, [
    scopeEntries,
    statusFilter,
    dueSoonOnly,
    staleOnly,
    priorityFilter,
    searchQuery,
    sortBy,
    stagePositionMap,
    reminderSettings.staleJobDays,
    reminderSettings.staleHackathonDays,
  ]);

  const toggleStatusFilter = (target: string) => {
    setDueSoonOnly(false);
    setStaleOnly(false);
    setStatusFilter((prev) => (prev === target ? "all" : target));
  };

  const sortOptions = isHackathon
    ? [
        { value: "deadline", label: "Soonest Deadline" },
        { value: "stage", label: "Stage Progress" },
        { value: "updated", label: "Recently Updated" },
        { value: "priority", label: "Highest Priority" },
        { value: "title", label: "Title A–Z" },
      ]
    : [
        { value: "stage", label: "Stage Progress" },
        { value: "updated", label: "Recently Updated" },
        { value: "applied", label: "Newest Applied" },
        { value: "waiting", label: "Longest Waiting" },
        { value: "priority", label: "Highest Priority" },
        { value: "title", label: "Title A–Z" },
      ];

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg)]">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10 py-8 sm:py-10 space-y-8">
        {/* Unified Obsidian Razor-Beam Header */}
        <div className="ob-sh pb-7 border-b border-[var(--ln2)] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="ob-mono text-[var(--accent-text)] mb-2.5 tabular-nums">
              {activeEntries.length} Active
              {archivedEntries.length > 0 ? `  /  ${archivedEntries.length} Archived` : ""}
            </div>
            <h1 className="ob-display text-[clamp(44px,6.2vw,84px)] text-[var(--tx)] leading-[0.88]">
              {isHackathon ? "Hackathons" : "Jobs"}{" "}
              <span className="ob-display-wide text-[0.75em] text-[var(--tx2)]">
                {scope === "archived" ? "Archive" : "Pipeline"}
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Active / Archived Segmented Control */}
            <div className="inline-flex border border-[var(--ln2)] bg-[var(--sf1)] p-0.5">
              <button
                type="button"
                onClick={() => handleScopeSwitch("active")}
                className={`px-3.5 py-2 text-[12px] font-bold uppercase tracking-[0.05em] transition cursor-pointer inline-flex items-center gap-2 ${
                  scope === "active"
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--tx2)] hover:text-[var(--tx)]"
                }`}
              >
                <span>Active</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {activeEntries.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => handleScopeSwitch("archived")}
                className={`px-3.5 py-2 text-[12px] font-bold uppercase tracking-[0.05em] transition cursor-pointer inline-flex items-center gap-2 ${
                  scope === "archived"
                    ? "bg-[var(--accent)] text-[var(--on-accent)]"
                    : "text-[var(--tx2)] hover:text-[var(--tx)]"
                }`}
              >
                <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Archived</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {archivedEntries.length}
                </span>
              </button>
            </div>

            {/* Table / Kanban Toggle */}
            <div className="inline-flex border border-[var(--ln2)] bg-[var(--sf1)] p-0.5">
              <button
                type="button"
                onClick={() => handleSetViewMode("table")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                  viewMode === "table"
                    ? "bg-[var(--tx)] text-[var(--bg)]"
                    : "text-[var(--tx2)] hover:text-[var(--tx)]"
                }`}
              >
                <TableIcon className="w-3.5 h-3.5" aria-hidden="true" />
                Table
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode("kanban")}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                  viewMode === "kanban"
                    ? "bg-[var(--tx)] text-[var(--bg)]"
                    : "text-[var(--tx2)] hover:text-[var(--tx)]"
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" aria-hidden="true" />
                Kanban
              </button>
            </div>

            <button
              type="button"
              onClick={() => openManualModal(type, false)}
              className="ob-btn !min-h-10 !h-10 !px-4 !text-[12.5px]"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add {isHackathon ? "Hackathon" : "Job"}
            </button>
          </div>
        </div>

        {/* Domain-Specific 4-Column Chamfered KPI Slabs (Active Mode) */}
        {scope === "active" ? (
          isHackathon ? (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setDueSoonOnly(false);
                }}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  statusFilter === "all" && !dueSoonOnly ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-[var(--tx2)]">Active Funnel</span>
                <div className="ob-kpi-num text-[var(--tx)] mt-2">{metrics.inFunnel}</div>
                <span className="text-[13px] text-[var(--tx2)] mt-1">
                  Interested, applied &amp; pitch sent
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setDueSoonOnly((v) => !v);
                }}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  dueSoonOnly ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-[var(--accent-text)]">Due in 7 Days</span>
                <div
                  className={`ob-kpi-num mt-2 ${
                    (metrics.dueSoon ?? 0) > 0 ? "text-[var(--accent-text)]" : "text-[var(--tx)]"
                  }`}
                >
                  {metrics.dueSoon}
                </div>
                <span className="text-[13px] text-[var(--tx2)] mt-1">
                  {dueSoonOnly ? "Filtered to due soon" : "Click to filter urgent"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter("__selected_live__")}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  statusFilter === "__selected_live__" ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-cyan-700 dark:text-cyan-400">Selected / Live</span>
                <div className="ob-kpi-num text-[var(--tx)] mt-2">{metrics.selectedOrLive}</div>
                <span className="text-[13px] text-[var(--tx2)] mt-1">
                  Shortlisted &amp; in hackathon
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter("Won")}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  statusFilter === "Won" ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-emerald-700 dark:text-emerald-400">Wins</span>
                <div className="ob-kpi-num text-[var(--tx)] mt-2">{metrics.wins}</div>
                <span className="text-[13px] text-[var(--tx2)] mt-1">
                  Finalist &amp; winning builds
                </span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <button
                type="button"
                onClick={() => toggleStatusFilter("Applied")}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  statusFilter === "Applied" ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-blue-700 dark:text-blue-400">Applied / Waiting</span>
                <div className="ob-kpi-num text-[var(--tx)] mt-2">{metrics.appliedWaiting}</div>
                <span className="text-[13px] text-[var(--tx2)] mt-1 tabular-nums">
                  {metrics.saved ? `${metrics.saved} saved to apply` : "Awaiting recruiter reply"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter("Assessment / OA")}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  statusFilter === "Assessment / OA" ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-cyan-700 dark:text-cyan-400">Assessment / OA</span>
                <div className="ob-kpi-num text-[var(--tx)] mt-2">{metrics.oa}</div>
                <span className="text-[13px] text-[var(--tx2)] mt-1">
                  Online tests &amp; take-homes
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter("Interview")}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  statusFilter === "Interview" ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-amber-700 dark:text-amber-400">Interview</span>
                <div className="ob-kpi-num text-[var(--tx)] mt-2">{metrics.interview}</div>
                <span className="text-[13px] text-[var(--tx2)] mt-1">
                  Active interview loops
                </span>
              </button>

              <button
                type="button"
                onClick={() => toggleStatusFilter("Offer Letter")}
                className={`ob-slab p-5 sm:p-6 text-left flex flex-col justify-between min-h-[128px] cursor-pointer ${
                  statusFilter === "Offer Letter" ? "ring-1 ring-[var(--accent)]" : ""
                }`}
              >
                <span className="ob-mono text-[11px] text-emerald-700 dark:text-emerald-400">Offer Letter</span>
                <div className="ob-kpi-num text-[var(--accent-text)] mt-2">{metrics.offer}</div>
                <span className="text-[13px] text-[var(--tx2)] mt-1">
                  Offers received
                </span>
              </button>
            </div>
          )
        ) : (
          <div className="border border-[var(--ln2)] bg-[var(--sf1)] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="ob-mono text-[11px] text-[var(--accent-text)]">
                Archive Vault · Never Deleted
              </div>
              <p className="text-[14px] text-[var(--tx2)]">
                {isHackathon
                  ? "Completed, not-selected, lost, and manually archived hackathons live here out of your active pipeline."
                  : "Rejected and manually archived job applications are preserved here out of your active pipeline."}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleScopeSwitch("active")}
              className="ob-btn ob-btn-ghost !min-h-9 !h-9 !px-4 !text-[12px] shrink-0"
            >
              Back to Active
            </button>
          </div>
        )}

        {/* Stage Filter Chips (Table Mode) + Search / Priority / Sort Controls */}
        <div className="space-y-4">
          {viewMode === "table" && (
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by stage">
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setDueSoonOnly(false);
                  setStaleOnly(false);
                }}
                aria-pressed={statusFilter === "all" && !dueSoonOnly && !staleOnly}
                className={`inline-flex items-center gap-2 px-3.5 py-2 border text-[12px] font-bold uppercase tracking-[0.04em] whitespace-nowrap transition cursor-pointer ${
                  statusFilter === "all" && !dueSoonOnly && !staleOnly
                    ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                    : "bg-[var(--sf1)] text-[var(--tx2)] border-[var(--ln2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                }`}
              >
                <span>{scope === "active" ? "All Active" : "All Archived"}</span>
                <span className="font-mono text-[11px] tabular-nums opacity-80">
                  {scopeEntries.length}
                </span>
              </button>

              {scope === "active" && staleCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setStatusFilter("all");
                    setDueSoonOnly(false);
                    setStaleOnly((v) => !v);
                  }}
                  aria-pressed={staleOnly}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 border text-[12px] font-bold uppercase tracking-[0.04em] whitespace-nowrap transition cursor-pointer ${
                    staleOnly
                      ? "bg-amber-500 text-black border-amber-500"
                      : "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/40 hover:border-amber-500"
                  }`}
                >
                  <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Follow-Up Due</span>
                  <span className="font-mono text-[11px] tabular-nums">{staleCount}</span>
                </button>
              )}

              {stageChips.map((chip) => {
                const active = statusFilter === chip.name && !dueSoonOnly;
                const style = STATUS_COLORS[chip.color] ?? STATUS_COLORS.slate;
                return (
                  <button
                    key={chip.name}
                    type="button"
                    onClick={() => toggleStatusFilter(chip.name)}
                    aria-pressed={active}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 border text-[12px] font-bold uppercase tracking-[0.04em] whitespace-nowrap transition cursor-pointer ${
                      active
                        ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                        : "bg-[var(--sf1)] text-[var(--tx2)] border-[var(--ln2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                    }`}
                  >
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        active ? "bg-[var(--on-accent)]" : style.dot
                      }`}
                    />
                    <span>{chip.name}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-80">
                      {chip.count}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Search, Priority & Sort Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search
                className="w-4 h-4 text-[var(--tx3)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={
                  isHackathon
                    ? "Search hackathons, organizers, team, outcome..."
                    : "Search roles, companies, stack, notes..."
                }
                className="w-full h-10 border border-[var(--ln2)] bg-[var(--sf1)] pl-10 pr-3.5 text-[13.5px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <ObsidianSelect
                ariaLabel="Filter by priority"
                value={priorityFilter}
                onChange={setPriorityFilter}
                options={[
                  { value: "all", label: "All Priorities" },
                  { value: "high", label: "High Priority" },
                  { value: "medium", label: "Medium Priority" },
                  { value: "low", label: "Low Priority" },
                ]}
              />

              <ObsidianSelect
                ariaLabel="Sort entries"
                value={sortBy}
                onChange={(v) => setSortBy(v as SortOption)}
                prefixIcon={<ArrowUpDown className="w-3.5 h-3.5" />}
                options={sortOptions}
              />

              {(searchQuery || statusFilter !== "all" || priorityFilter !== "all" || dueSoonOnly || staleOnly) && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setStatusFilter("all");
                    setPriorityFilter("all");
                    setDueSoonOnly(false);
                    setStaleOnly(false);
                  }}
                  className="h-9 px-3 border border-[var(--ln2)] bg-[var(--sf1)] ob-mono text-[11px] text-[var(--accent-text)] hover:border-[var(--accent)] transition cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Main Content Area (Table or Kanban) */}
        <div className="pb-6">
          {loading ? (
            <div className="border border-[var(--ln2)] bg-[var(--sf1)] py-20 flex flex-col items-center justify-center gap-3">
              <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-text)]" />
              <span className="ob-mono text-[var(--tx2)]">Loading {type}s...</span>
            </div>
          ) : viewMode === "kanban" ? (
            <KanbanBoard
              boardType={type}
              entries={filteredEntries}
              statuses={statuses}
              isArchiveView={scope === "archived"}
              onStatusChange={updateEntryStatus}
              onToggleArchive={toggleArchiveEntry}
              onEditEntry={openEditModal}
              onCreateStatus={createStatus}
              onAddNew={() => openManualModal(type, false)}
            />
          ) : (
            <EntriesTable
              entries={filteredEntries}
              statuses={statuses}
              typeContext={type}
              isArchiveView={scope === "archived"}
              staleJobDays={reminderSettings.staleJobDays}
              staleHackathonDays={reminderSettings.staleHackathonDays}
              onStatusChange={updateEntryStatus}
              onToggleArchive={toggleArchiveEntry}
              onBulkUpdate={bulkUpdateEntries}
              onAddNew={scope === "active" ? () => openManualModal(type, false) : undefined}
            />
          )}
        </div>
      </div>
    </div>
  );
}
