"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  X,
} from "lucide-react";
import type { EntryType, StatusColor, StatusColumn, TrackerEntry } from "@/lib/types";
import {
  countdownBadgeClass,
  getCountdown,
  PRIORITY_STYLES,
  STATUS_COLORS,
} from "@/lib/ui-utils";

interface KanbanBoardProps {
  boardType: EntryType;
  entries: TrackerEntry[];
  statuses: StatusColumn[];
  onStatusChange: (entryId: string, newStatus: string) => void;
  onEditEntry: (entry: TrackerEntry) => void;
  onCreateStatus: (
    type: EntryType,
    name: string,
    color: StatusColor
  ) => Promise<{ ok: boolean; error?: string }>;
  onAddNew?: () => void;
}

interface MoveMenuState {
  entryId: string;
  currentStatus: string;
  top: number;
  left: number;
}

const COLOR_OPTIONS: StatusColor[] = [
  "slate",
  "blue",
  "indigo",
  "violet",
  "cyan",
  "amber",
  "emerald",
  "rose",
];

export function KanbanBoard({
  boardType,
  entries,
  statuses,
  onStatusChange,
  onEditEntry,
  onCreateStatus,
  onAddNew,
}: KanbanBoardProps) {
  const router = useRouter();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [moveMenu, setMoveMenu] = useState<MoveMenuState | null>(null);

  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColColor, setNewColColor] = useState<StatusColor>(
    boardType === "hackathon" ? "violet" : "emerald"
  );
  const [savingCol, setSavingCol] = useState(false);
  const [colError, setColError] = useState("");

  const menuRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const columns = useMemo(
    () =>
      statuses
        .filter((s) => s.type === boardType)
        .sort((a, b) => a.position - b.position),
    [statuses, boardType]
  );

  const boardEntries = useMemo(
    () => entries.filter((e) => e.type === boardType),
    [entries, boardType]
  );

  const entriesByStatus = useMemo(() => {
    const map = new Map<string, TrackerEntry[]>();
    for (const col of columns) {
      map.set(col.name, []);
    }
    for (const entry of boardEntries) {
      const list = map.get(entry.status);
      if (list) {
        list.push(entry);
      } else {
        map.set(entry.status, [entry]);
      }
    }
    return map;
  }, [columns, boardEntries]);

  const draggingEntry = useMemo(
    () => (draggingId ? boardEntries.find((e) => e.id === draggingId) ?? null : null),
    [draggingId, boardEntries]
  );

  useEffect(() => {
    if (!moveMenu) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoveMenu(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoveMenu(null);
    };
    const handleClose = () => setMoveMenu(null);

    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleClose);
    window.addEventListener("scroll", handleClose, true);

    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleClose);
      window.removeEventListener("scroll", handleClose, true);
    };
  }, [moveMenu]);

  const isSectionExpanded = (col: StatusColumn, count: number): boolean => {
    const override = expandedOverrides[col.id];
    if (override !== undefined) return override;
    // Auto-collapse empty and terminal sections (e.g. Archived / Rejected)
    return count > 0 && !col.is_terminal;
  };

  const toggleSection = (col: StatusColumn, count: number) => {
    const currentlyExpanded = isSectionExpanded(col, count);
    setExpandedOverrides((prev) => ({ ...prev, [col.id]: !currentlyExpanded }));
  };

  const jumpToSection = (col: StatusColumn) => {
    setExpandedOverrides((prev) => ({ ...prev, [col.id]: true }));
    requestAnimationFrame(() => {
      sectionRefs.current[col.id]?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });
  };

  const openMoveMenu = (e: React.MouseEvent<HTMLButtonElement>, entry: TrackerEntry) => {
    e.stopPropagation();
    if (moveMenu?.entryId === entry.id) {
      setMoveMenu(null);
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 192;
    const estimatedHeight = Math.min(columns.length * 32 + 36, 290);
    const spaceBelow = window.innerHeight - rect.bottom;
    const top =
      spaceBelow >= estimatedHeight + 12
        ? rect.bottom + 6
        : Math.max(12, rect.top - estimatedHeight - 6);
    const left = Math.max(
      12,
      Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12)
    );

    setMoveMenu({
      entryId: entry.id,
      currentStatus: entry.status,
      top,
      left,
    });
  };

  const handleDrop = (col: StatusColumn) => {
    setDragOverCol(null);
    if (!draggingId) return;
    const item = boardEntries.find((e) => e.id === draggingId);
    setDraggingId(null);
    if (item && item.status !== col.name) {
      onStatusChange(item.id, col.name);
      if (!col.is_terminal) {
        setExpandedOverrides((prev) => ({ ...prev, [col.id]: true }));
      }
    }
  };

  const handleAddColumn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newColName.trim()) return;
    setSavingCol(true);
    setColError("");
    try {
      const res = await onCreateStatus(boardType, newColName.trim(), newColColor);
      if (!res.ok) {
        setColError(res.error || "Could not add status");
        return;
      }
      setNewColName("");
      setAddingCol(false);
    } finally {
      setSavingCol(false);
    }
  };

  return (
    <div className="h-full flex flex-col min-h-0 gap-3">
      {/* Pinned Top Stage Summary & Quick-Jump Bar */}
      <div className="shrink-0 bg-white dark:bg-[#121216] rounded-xl border border-slate-200/85 dark:border-zinc-800/90 px-3 py-2 shadow-2xs">
        <div className="flex flex-wrap items-center gap-1.5">
          {columns.map((col) => {
            const style = STATUS_COLORS[col.color] ?? STATUS_COLORS.slate;
            const count = entriesByStatus.get(col.name)?.length ?? 0;
            const isOver = dragOverCol === col.name;
            const expanded = isSectionExpanded(col, count);

            return (
              <button
                key={col.id}
                type="button"
                onClick={() => jumpToSection(col)}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverCol !== col.name) setDragOverCol(col.name);
                }}
                onDragLeave={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                    if (dragOverCol === col.name) setDragOverCol(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  handleDrop(col);
                }}
                title={
                  draggingEntry
                    ? `Drop here to move to ${col.name}`
                    : `Jump to ${col.name} (${count})`
                }
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition cursor-pointer ${
                  isOver
                    ? "border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-200 ring-2 ring-indigo-500/30"
                    : expanded && count > 0
                    ? "bg-slate-50 dark:bg-zinc-900 border-slate-200/90 dark:border-zinc-700/80 text-slate-800 dark:text-zinc-100 hover:border-slate-300 dark:hover:border-zinc-600"
                    : "bg-transparent border-transparent hover:bg-slate-100/80 dark:hover:bg-zinc-800/70 text-slate-500 dark:text-zinc-400"
                }`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                <span>{col.name}</span>
                <span
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold tabular-nums leading-none ${
                    count > 0
                      ? "bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border border-slate-200/80 dark:border-zinc-700"
                      : "text-slate-400 dark:text-zinc-600"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}

          <div className="ml-auto flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setAddingCol((prev) => !prev);
                setColError("");
              }}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold border transition cursor-pointer ${
                addingCol
                  ? "bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 border-slate-900 dark:border-zinc-100"
                  : "border-dashed border-slate-300 dark:border-zinc-700 text-slate-600 dark:text-zinc-300 hover:border-indigo-400 dark:hover:border-indigo-500/60 hover:text-indigo-600 dark:hover:text-indigo-400"
              }`}
            >
              {addingCol ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              Add Status
            </button>
          </div>
        </div>

        {/* Inline Compact Add-Status Form */}
        {addingCol && (
          <form
            onSubmit={handleAddColumn}
            className="mt-2.5 pt-2.5 border-t border-slate-100 dark:border-zinc-800/90 flex flex-wrap items-center gap-2.5"
          >
            <input
              type="text"
              autoFocus
              value={newColName}
              onChange={(e) => setNewColName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Escape") {
                  setAddingCol(false);
                  setColError("");
                }
              }}
              placeholder={`New ${boardType === "hackathon" ? "hackathon" : "job"} status name...`}
              className="w-56 rounded-lg border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />

            <div className="flex items-center gap-1.5">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColColor(c)}
                  className={`w-4.5 h-4.5 rounded-full ${STATUS_COLORS[c].dot} cursor-pointer transition ${
                    newColColor === c
                      ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-zinc-100 dark:ring-offset-zinc-900 scale-110"
                      : "opacity-60 hover:opacity-100"
                  }`}
                  title={c}
                />
              ))}
            </div>

            <div className="flex items-center gap-1.5 ml-auto">
              {colError && (
                <span className="text-[11px] text-rose-600 dark:text-rose-400 mr-1">
                  {colError}
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  setAddingCol(false);
                  setColError("");
                }}
                className="px-2.5 py-1 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCol || !newColName.trim()}
                className="px-3 py-1 rounded-lg bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                Save Status
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Vertically Scrolling Grouped Status Grid */}
      <div className="flex-1 min-h-0 overflow-y-auto pr-0.5 space-y-2.5 pb-4">
        {boardEntries.length === 0 && (
          <div className="bg-white dark:bg-[#121216] rounded-xl border border-slate-200/80 dark:border-zinc-800/80 px-6 py-8 text-center">
            <p className="text-sm font-semibold text-slate-700 dark:text-zinc-200">
              No {boardType === "hackathon" ? "hackathons" : "jobs"} match your current filters.
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
              Paste a link in the top bar to auto-extract details, or add one manually.
            </p>
            {onAddNew && (
              <button
                type="button"
                onClick={onAddNew}
                className="mt-3.5 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add {boardType === "hackathon" ? "Hackathon" : "Job"}
              </button>
            )}
          </div>
        )}

        {columns.map((col) => {
          const style = STATUS_COLORS[col.color] ?? STATUS_COLORS.slate;
          const colEntries = entriesByStatus.get(col.name) ?? [];
          const expanded = isSectionExpanded(col, colEntries.length);
          const isOver = dragOverCol === col.name;
          const isMovingHere =
            isOver && draggingEntry !== null && draggingEntry.status !== col.name;

          return (
            <section
              key={col.id}
              ref={(el) => {
                sectionRefs.current[col.id] = el;
              }}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragOverCol !== col.name) setDragOverCol(col.name);
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  if (dragOverCol === col.name) setDragOverCol(null);
                }
              }}
              onDrop={(e) => {
                e.preventDefault();
                handleDrop(col);
              }}
              className={`rounded-xl border overflow-hidden transition-[border-color,box-shadow,background-color] ${
                isOver
                  ? "border-indigo-400 dark:border-indigo-500 ring-2 ring-indigo-500/30 bg-indigo-50/45 dark:bg-indigo-950/20"
                  : expanded
                  ? "border-slate-200/85 dark:border-zinc-800/90 bg-slate-100/60 dark:bg-[#111115]"
                  : "border-slate-200/75 dark:border-zinc-800/75 bg-white/80 dark:bg-[#121216]/80 hover:border-slate-300 dark:hover:border-zinc-700"
              }`}
            >
              {/* Crisp Status Section Header (Always Clickable & Drop-Ready) */}
              <div className="relative">
                <div className={`h-[2px] w-full ${style.bar} ${expanded ? "opacity-100" : "opacity-65"}`} />
                <button
                  type="button"
                  onClick={() => toggleSection(col, colEntries.length)}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-2 text-left cursor-pointer group/hdr"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {expanded ? (
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400 group-hover/hdr:text-slate-700 dark:text-zinc-500 dark:group-hover/hdr:text-zinc-200 shrink-0 transition" />
                    ) : (
                      <ChevronRight className="w-3.5 h-3.5 text-slate-400 group-hover/hdr:text-slate-700 dark:text-zinc-500 dark:group-hover/hdr:text-zinc-200 shrink-0 transition" />
                    )}
                    <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
                    <h2 className="text-[13px] font-semibold tracking-tight text-slate-800 dark:text-zinc-100 truncate">
                      {col.name}
                    </h2>
                    <span className="px-1.5 py-0.5 min-w-[22px] text-center rounded-md text-[11px] font-semibold bg-white dark:bg-zinc-800/90 text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700/70 tabular-nums leading-none">
                      {colEntries.length}
                    </span>
                    {col.is_terminal && !expanded && colEntries.length > 0 && (
                      <span className="hidden sm:inline text-[11px] text-slate-400 dark:text-zinc-500">
                        Click to expand
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isMovingHere ? (
                      <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-indigo-100 dark:bg-indigo-500/25 text-indigo-700 dark:text-indigo-200">
                        Drop to move to {col.name}
                      </span>
                    ) : !expanded && colEntries.length === 0 ? (
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                        Empty · Drop card here
                      </span>
                    ) : null}
                  </div>
                </button>
              </div>

              {/* Responsive Card Grid (1 → 2 → 3 → 4 cols) */}
              {expanded && (
                <div className="px-3 pb-3 pt-1 border-t border-slate-200/60 dark:border-zinc-800/70">
                  {colEntries.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-2.5 pt-2">
                      {colEntries.map((entry) => {
                        const countdown = getCountdown(entry.deadline);
                        const priorityStyle = PRIORITY_STYLES[entry.priority];
                        const isDragging = draggingId === entry.id;
                        const isMenuOpen = moveMenu?.entryId === entry.id;
                        const locationOrMode = entry.location || entry.mode;

                        return (
                          <article
                            key={entry.id}
                            draggable
                            onDragStart={(e) => {
                              e.dataTransfer.effectAllowed = "move";
                              e.dataTransfer.setData("text/plain", entry.id);
                              setDraggingId(entry.id);
                              setMoveMenu(null);
                            }}
                            onDragEnd={() => {
                              setDraggingId(null);
                              setDragOverCol(null);
                            }}
                            onClick={() => router.push(`/entries/${entry.id}`)}
                            className={`relative flex flex-col justify-between bg-white dark:bg-[#18181f] rounded-xl border border-slate-200/85 dark:border-zinc-800/90 pl-3.5 pr-3 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-md hover:border-slate-300 dark:hover:border-zinc-700 hover:bg-slate-50/25 dark:hover:bg-[#1d1d26] transition cursor-pointer group ${
                              isDragging ? "opacity-35 scale-[0.98] ring-1 ring-indigo-500/40" : ""
                            }`}
                          >
                            {/* Subtle Left Priority Strip */}
                            {entry.priority !== "low" && (
                              <span
                                aria-hidden="true"
                                title={`${priorityStyle.label} priority`}
                                className={`absolute left-0 top-2.5 bottom-2.5 w-[3px] rounded-r-full ${
                                  entry.priority === "high"
                                    ? "bg-rose-500"
                                    : "bg-amber-400/85 dark:bg-amber-400/75"
                                }`}
                              />
                            )}

                            {/* Top Block: Title, Hover Actions, Org + Platform/Location */}
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition leading-snug line-clamp-2 min-w-0">
                                  {entry.title}
                                </h3>

                                {/* Subtle Hover / Focus Action Bar */}
                                <div
                                  className={`flex items-center gap-0.5 shrink-0 -mr-1 -mt-0.5 transition-opacity ${
                                    isMenuOpen
                                      ? "opacity-100"
                                      : "opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                                  }`}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    title="Move to status"
                                    aria-label={`Move ${entry.title} status`}
                                    onClick={(e) => openMoveMenu(e, entry)}
                                    className={`p-1 rounded-md transition cursor-pointer ${
                                      isMenuOpen
                                        ? "bg-indigo-50 text-indigo-600 dark:bg-indigo-500/20 dark:text-indigo-300"
                                        : "text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:text-zinc-500 dark:hover:text-zinc-100 dark:hover:bg-zinc-800"
                                    }`}
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5" />
                                  </button>

                                  <button
                                    type="button"
                                    title="Edit entry"
                                    aria-label={`Edit ${entry.title}`}
                                    onClick={() => onEditEntry(entry)}
                                    className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 dark:text-zinc-500 dark:hover:text-zinc-100 dark:hover:bg-zinc-800 transition cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>

                                  {entry.url && (
                                    <a
                                      href={entry.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Open link"
                                      className="p-1 rounded-md text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:text-zinc-500 dark:hover:text-indigo-400 dark:hover:bg-indigo-500/15 transition"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                  )}
                                </div>
                              </div>

                              {/* Subtitle: Organization · Platform · Location/Mode */}
                              {(entry.organization || entry.platform || locationOrMode) && (
                                <div className="mt-1 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[11.5px] leading-snug text-slate-500 dark:text-zinc-400">
                                  {entry.organization && (
                                    <span className="font-medium text-slate-700 dark:text-zinc-300 truncate max-w-[160px]">
                                      {entry.organization}
                                    </span>
                                  )}
                                  {entry.organization && (entry.platform || locationOrMode) && (
                                    <span className="text-slate-300 dark:text-zinc-600">·</span>
                                  )}
                                  {entry.platform && (
                                    <span className="truncate max-w-[100px] text-slate-500 dark:text-zinc-400">
                                      {entry.platform}
                                    </span>
                                  )}
                                  {entry.platform && locationOrMode && (
                                    <span className="text-slate-300 dark:text-zinc-600">·</span>
                                  )}
                                  {locationOrMode && (
                                    <span className="inline-flex items-center gap-0.5 truncate max-w-[120px] text-slate-400 dark:text-zinc-500">
                                      <MapPin className="w-3 h-3 shrink-0" />
                                      <span className="truncate">{locationOrMode}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Bottom Block: Deadline + Date, Comp/Prize, Priority & Tags */}
                            <div className="mt-2.5 pt-2 border-t border-slate-100 dark:border-zinc-800/80 space-y-1.5">
                              {/* Primary Key Info Row */}
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                                  {entry.deadline ? (
                                    <span
                                      title={`${countdown.label} (${countdown.formattedDate})`}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold border leading-tight ${countdownBadgeClass(
                                        countdown.urgency
                                      )}`}
                                    >
                                      <Clock className="w-3 h-3 shrink-0" />
                                      <span>{countdown.shortLabel}</span>
                                      {countdown.formattedDate && (
                                        <span className="opacity-75 font-medium">
                                          · {countdown.formattedDate}
                                        </span>
                                      )}
                                    </span>
                                  ) : (
                                    <span className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                                      No deadline
                                    </span>
                                  )}

                                  {entry.compensation && (
                                    <span
                                      title={entry.compensation}
                                      className="inline-flex items-center px-2 py-0.5 rounded-md text-[10.5px] font-semibold bg-emerald-50/85 dark:bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border border-emerald-200/75 dark:border-emerald-500/25 max-w-[140px] truncate leading-tight"
                                    >
                                      {entry.compensation}
                                    </span>
                                  )}
                                </div>

                                <span
                                  className="inline-flex items-center gap-1 text-[10.5px] font-medium text-slate-500 dark:text-zinc-400 shrink-0"
                                  title={`${priorityStyle.label} priority`}
                                >
                                  <span
                                    className={`w-1.5 h-1.5 rounded-full ${priorityStyle.dot}`}
                                  />
                                  {priorityStyle.label}
                                </span>
                              </div>

                              {/* Tags or Role/Theme Row */}
                              {entry.tags.length > 0 ? (
                                <div className="flex items-center flex-wrap gap-1">
                                  {entry.tags.slice(0, 3).map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-1.5 py-0.5 rounded-md text-[10px] font-medium bg-slate-100 dark:bg-zinc-800/90 text-slate-600 dark:text-zinc-400 max-w-[100px] truncate leading-none"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                  {entry.tags.length > 3 && (
                                    <span className="text-[10px] font-medium text-slate-400 dark:text-zinc-500 leading-none">
                                      +{entry.tags.length - 3}
                                    </span>
                                  )}
                                </div>
                              ) : entry.role_or_theme ? (
                                <div className="text-[11px] text-slate-400 dark:text-zinc-500 truncate">
                                  {entry.role_or_theme}
                                </div>
                              ) : null}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className={`mt-2 rounded-lg border border-dashed py-4 text-center text-xs transition ${
                        isMovingHere
                          ? "border-indigo-400 bg-indigo-50/70 dark:border-indigo-500/70 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-200 font-medium"
                          : "border-slate-200 dark:border-zinc-800 text-slate-400 dark:text-zinc-500"
                      }`}
                    >
                      {isMovingHere
                        ? `Drop to move to ${col.name}`
                        : `No items in ${col.name} — drag a card here`}
                    </div>
                  )}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Floating Quick-Move Status Popover */}
      {moveMenu && (
        <div
          ref={menuRef}
          style={{ top: moveMenu.top, left: moveMenu.left }}
          className="fixed z-50 w-[192px] rounded-xl bg-white dark:bg-[#19191f] border border-slate-200 dark:border-zinc-700/90 shadow-lg py-1.5 px-1"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
            Move to status
          </div>
          {columns.map((c) => {
            const cStyle = STATUS_COLORS[c.color] ?? STATUS_COLORS.slate;
            const isCurrent = moveMenu.currentStatus === c.name;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  if (!isCurrent) {
                    onStatusChange(moveMenu.entryId, c.name);
                  }
                  setMoveMenu(null);
                }}
                className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                  isCurrent
                    ? "bg-slate-100 dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 font-semibold"
                    : "text-slate-700 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800/70"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 rounded-full shrink-0 ${cStyle.dot}`} />
                  <span className="truncate">{c.name}</span>
                </span>
                {isCurrent && (
                  <Check className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
