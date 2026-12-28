"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowUpDown,
  Columns3,
  Loader2,
  Plus,
  Search,
  Table as TableIcon,
} from "lucide-react";
import type { EntryType, Priority } from "@/lib/types";
import { EntriesTable } from "./EntriesTable";
import { KanbanBoard } from "./KanbanBoard";
import { ObsidianSelect } from "./ObsidianSelect";
import { useTracker } from "./TrackerProvider";

type ViewMode = "kanban" | "table";
type SortOption = "deadline" | "updated" | "priority" | "title";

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
    loading,
    updateEntryStatus,
    createStatus,
    openManualModal,
    openEditModal,
  } = useTracker();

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
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [priorityFilter, setPriorityFilter] = useState("all");
  const [sortBy, setSortBy] = useState<SortOption>("deadline");

  const handleSetViewMode = (mode: ViewMode) => {
    try {
      localStorage.setItem(storageKey, mode);
    } catch {
      // ignore
    }
    for (const l of viewModeListeners) l();
  };

  const typeStatuses = useMemo(
    () => statuses.filter((s) => s.type === type).sort((a, b) => a.position - b.position),
    [statuses, type]
  );

  const typeEntries = useMemo(
    () => entries.filter((e) => e.type === type),
    [entries, type]
  );

  const activeCount = useMemo(() => {
    const terminal = new Set(typeStatuses.filter((s) => s.is_terminal).map((s) => s.name));
    return typeEntries.filter((e) => !terminal.has(e.status)).length;
  }, [typeEntries, typeStatuses]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return typeEntries
      .filter((e) => {
        if (viewMode === "table" && statusFilter !== "all" && e.status !== statusFilter) {
          return false;
        }
        if (priorityFilter !== "all" && e.priority !== priorityFilter) return false;
        if (q) {
          const hay =
            `${e.title} ${e.organization} ${e.platform} ${e.location} ${e.tags.join(" ")} ${e.notes}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === "deadline") {
          if (!a.deadline && !b.deadline) return b.updated_at.localeCompare(a.updated_at);
          if (!a.deadline) return 1;
          if (!b.deadline) return -1;
          return a.deadline.localeCompare(b.deadline);
        }
        if (sortBy === "priority") {
          return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        }
        if (sortBy === "title") {
          return a.title.localeCompare(b.title);
        }
        return b.updated_at.localeCompare(a.updated_at);
      });
  }, [typeEntries, viewMode, statusFilter, priorityFilter, searchQuery, sortBy]);

  const isHackathon = type === "hackathon";

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Compact Page Toolbar */}
      <div className="shrink-0 px-6 sm:px-10 py-5 border-b border-[var(--ln2)] bg-[var(--sf1)] flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-baseline gap-4">
          <h1 className="ob-display text-[32px] sm:text-[42px] text-[var(--tx)] leading-none">
            {isHackathon ? "Hackathons" : "Jobs"}
          </h1>
          <span className="ob-mono text-[var(--accent-text)] tabular-nums">
            {activeCount} Active / {typeEntries.length} Total
          </span>
        </div>

        {/* Filter & View Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-48 sm:w-56">
            <Search className="w-3.5 h-3.5 text-[var(--tx3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isHackathon ? "Search hackathons..." : "Search jobs, stack..."}
              className="w-full h-9 border border-[var(--ln2)] bg-[var(--bg)] pl-9 pr-3 text-[13px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>

          {viewMode === "table" && (
            <ObsidianSelect
              ariaLabel="Filter by status"
              value={statusFilter}
              onChange={setStatusFilter}
              options={[
                { value: "all", label: "All Statuses" },
                ...typeStatuses.map((s) => ({ value: s.name, label: s.name })),
              ]}
            />
          )}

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
            options={[
              { value: "deadline", label: "Soonest Deadline" },
              { value: "updated", label: "Recently Updated" },
              { value: "priority", label: "Highest Priority" },
              { value: "title", label: "Title A–Z" },
            ]}
          />

          {/* View Mode Toggle */}
          <div className="h-9 inline-flex p-0.5 bg-[var(--bg)] border border-[var(--ln2)]">
            <button
              type="button"
              onClick={() => handleSetViewMode("table")}
              className={`inline-flex items-center gap-1.5 px-3 text-[12.5px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                viewMode === "table"
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "text-[var(--tx2)] hover:text-[var(--tx)]"
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode("kanban")}
              className={`inline-flex items-center gap-1.5 px-3 text-[12.5px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-[var(--accent)] text-[var(--on-accent)]"
                  : "text-[var(--tx2)] hover:text-[var(--tx)]"
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kanban
            </button>
          </div>

          <button
            type="button"
            onClick={() => openManualModal(type, false)}
            className="ob-btn !min-h-9 !h-9 !px-4 !text-[12.5px]"
          >
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </div>
      </div>

      {/* Viewport-Fit Content Body */}
      <div
        className={`flex-1 min-h-0 overflow-hidden flex flex-col ${
          viewMode === "kanban" ? "p-3 sm:p-4" : "p-4 sm:p-5"
        }`}
      >
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
            <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-medium">Loading {type}s...</span>
          </div>
        ) : viewMode === "kanban" ? (
          <KanbanBoard
            boardType={type}
            entries={filteredEntries}
            statuses={statuses}
            onStatusChange={updateEntryStatus}
            onEditEntry={openEditModal}
            onCreateStatus={createStatus}
            onAddNew={() => openManualModal(type, false)}
          />
        ) : (
          <EntriesTable
            entries={filteredEntries}
            statuses={statuses}
            typeContext={type}
            onStatusChange={updateEntryStatus}
            onAddNew={() => openManualModal(type, false)}
          />
        )}
      </div>
    </div>
  );
}
