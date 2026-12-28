"use client";

import React, { useMemo, useState, useSyncExternalStore } from "react";
import {
  ArrowUpDown,
  Briefcase,
  Columns3,
  Loader2,
  Plus,
  Search,
  Table as TableIcon,
  Trophy,
} from "lucide-react";
import type { EntryType, Priority } from "@/lib/types";
import { EntriesTable } from "./EntriesTable";
import { KanbanBoard } from "./KanbanBoard";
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
      <div className="shrink-0 px-4 sm:px-6 py-3.5 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-[#111114]/60 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              isHackathon
                ? "bg-violet-100 text-violet-700 dark:bg-violet-500/15 dark:text-violet-400"
                : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-400"
            }`}
          >
            {isHackathon ? <Trophy className="w-4 h-4" /> : <Briefcase className="w-4 h-4" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-100">
                {isHackathon ? "Hackathons" : "Jobs"}
              </h1>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 tabular-nums">
                {activeCount} active / {typeEntries.length}
              </span>
            </div>
          </div>
        </div>

        {/* Filter & View Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-44 sm:w-52">
            <Search className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={isHackathon ? "Search hackathons..." : "Search jobs, stack..."}
              className="w-full h-8 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-8 pr-3 text-xs text-slate-800 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
            />
          </div>

          {viewMode === "table" && (
            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-8 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              <option value="all">All Statuses</option>
              {typeStatuses.map((s) => (
                <option key={s.id} value={s.name}>
                  {s.name}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Filter by priority"
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            className="h-8 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
          >
            <option value="all">All Priorities</option>
            <option value="high">High Priority</option>
            <option value="medium">Medium Priority</option>
            <option value="low">Low Priority</option>
          </select>

          <div className="h-8 inline-flex items-center gap-1 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 px-2.5 text-xs text-slate-700 dark:text-zinc-200">
            <ArrowUpDown className="w-3 h-3 text-slate-400 dark:text-zinc-500" />
            <select
              aria-label="Sort entries"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="bg-transparent font-medium focus:outline-none cursor-pointer"
            >
              <option value="deadline" className="bg-white dark:bg-zinc-900">
                Soonest Deadline
              </option>
              <option value="updated" className="bg-white dark:bg-zinc-900">
                Recently Updated
              </option>
              <option value="priority" className="bg-white dark:bg-zinc-900">
                Highest Priority
              </option>
              <option value="title" className="bg-white dark:bg-zinc-900">
                Title A–Z
              </option>
            </select>
          </div>

          {/* View Mode Toggle */}
          <div className="h-8 inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => handleSetViewMode("table")}
              className={`inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === "table"
                  ? "bg-white dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <TableIcon className="w-3.5 h-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => handleSetViewMode("kanban")}
              className={`inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                viewMode === "kanban"
                  ? "bg-white dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <Columns3 className="w-3.5 h-3.5" />
              Kanban
            </button>
          </div>

          <button
            type="button"
            onClick={() => openManualModal(type, false)}
            className={`h-8 px-3 rounded-xl text-xs font-semibold text-white inline-flex items-center gap-1 transition cursor-pointer shadow-2xs ${
              isHackathon
                ? "bg-violet-600 hover:bg-violet-500"
                : "bg-emerald-600 hover:bg-emerald-500"
            }`}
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
