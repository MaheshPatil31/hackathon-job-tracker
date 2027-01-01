"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowRightLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Trophy,
  X,
} from "lucide-react";
import type { EntryType, StatusColor, StatusColumn, TrackerEntry } from "@/lib/types";
import {
  countdownBadgeClass,
  getCountdown,
  getWaitingInfo,
  PRIORITY_STYLES,
  STATUS_COLORS,
} from "@/lib/ui-utils";

interface KanbanBoardProps {
  boardType: EntryType;
  entries: TrackerEntry[];
  statuses: StatusColumn[];
  isArchiveView?: boolean;
  onStatusChange: (entryId: string, newStatus: string) => void;
  onToggleArchive?: (entryId: string, archived: boolean) => void;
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
  isArchiveView = false,
  onStatusChange,
  onToggleArchive,
  onEditEntry,
  onCreateStatus,
  onAddNew,
}: KanbanBoardProps) {
  const router = useRouter();
  const isJob = boardType === "job";
  const isHackathon = boardType === "hackathon";

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverCol, setDragOverCol] = useState<string | null>(null);
  const [expandedOverrides, setExpandedOverrides] = useState<Record<string, boolean>>({});
  const [moveMenu, setMoveMenu] = useState<MoveMenuState | null>(null);

  const [addingCol, setAddingCol] = useState(false);
  const [newColName, setNewColName] = useState("");
  const [newColColor, setNewColColor] = useState<StatusColor>(
    isHackathon ? "violet" : "emerald"
  );
  const [savingCol, setSavingCol] = useState(false);
  const [colError, setColError] = useState("");

  const menuRef = useRef<HTMLDivElement>(null);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const allTypeColumns = useMemo(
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

  // In Active view show active + positive terminal stages; in Archived view show any status with archived items + auto_archive stages
  const visibleColumns = useMemo(() => {
    if (!isArchiveView) {
      return allTypeColumns.filter((c) => !c.auto_archive);
    }
    const usedNames = new Set(boardEntries.map((e) => e.status));
    const list: StatusColumn[] = allTypeColumns.filter(
      (c) => c.auto_archive || usedNames.has(c.name)
    );
    const known = new Set(list.map((c) => c.name));
    for (const name of usedNames) {
      if (!known.has(name)) {
        list.push({
          id: `legacy-${name}`,
          type: boardType,
          name,
          color: "slate",
          position: 999,
          is_terminal: true,
          auto_archive: true,
        });
      }
    }
    return list;
  }, [allTypeColumns, boardEntries, isArchiveView, boardType]);

  const entriesByStatus = useMemo(() => {
    const map = new Map<string, TrackerEntry[]>();
    for (const col of visibleColumns) {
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
  }, [visibleColumns, boardEntries]);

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
    return count > 0;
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
    const menuWidth = 216;
    const estimatedHeight = Math.min(allTypeColumns.length * 34 + 44, 340);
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
      setExpandedOverrides((prev) => ({ ...prev, [col.id]: true }));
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
        setColError(res.error || "Could not add stage");
        return;
      }
      setNewColName("");
      setAddingCol(false);
    } finally {
      setSavingCol(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Stage Quick-Jump Bar */}
      <div className="border border-[var(--ln2)] bg-[var(--sf1)] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2">
          {visibleColumns.map((col) => {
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
                className={`inline-flex items-center gap-2 px-3 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.04em] border transition cursor-pointer whitespace-nowrap ${
                  isOver
                    ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                    : expanded && count > 0
                    ? "bg-[var(--bg)] border-[var(--ln2)] text-[var(--tx)] hover:border-[var(--accent)]"
                    : "bg-transparent border-[var(--ln)] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--ln2)]"
                }`}
              >
                <span
                  className={`w-2 h-2 rounded-full shrink-0 ${
                    isOver ? "bg-[var(--on-accent)]" : style.dot
                  }`}
                />
                <span>{col.name}</span>
                <span className="font-mono text-[10.5px] tabular-nums opacity-75">
                  {count}
                </span>
              </button>
            );
          })}

          {!isArchiveView && (
            <div className="ml-auto flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setAddingCol((prev) => !prev);
                  setColError("");
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.04em] border transition cursor-pointer ${
                  addingCol
                    ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                    : "border-dashed border-[var(--ln2)] text-[var(--tx2)] hover:border-[var(--accent)] hover:text-[var(--accent-text)]"
                }`}
              >
                {addingCol ? (
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                Add Stage
              </button>
            </div>
          )}
        </div>

        {/* Inline Add-Stage Form */}
        {addingCol && !isArchiveView && (
          <form
            onSubmit={handleAddColumn}
            className="mt-3 pt-3 border-t border-[var(--ln)] flex flex-wrap items-center gap-3"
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
              placeholder={`New ${isHackathon ? "hackathon" : "job"} stage name...`}
              className="w-64 h-9 border border-[var(--ln2)] bg-[var(--bg)] px-3 text-[13px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
            />

            <div className="flex items-center gap-1.5">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setNewColColor(c)}
                  className={`w-5 h-5 rounded-full ${STATUS_COLORS[c].dot} cursor-pointer transition ${
                    newColColor === c
                      ? "ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--sf1)] scale-110"
                      : "opacity-55 hover:opacity-100"
                  }`}
                  title={c}
                />
              ))}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {colError && <span className="text-[12px] text-rose-400">{colError}</span>}
              <button
                type="button"
                onClick={() => {
                  setAddingCol(false);
                  setColError("");
                }}
                className="px-3 py-1.5 ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCol || !newColName.trim()}
                className="ob-btn !min-h-8 !h-8 !px-4 !text-[11.5px]"
              >
                Save Stage
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Empty State */}
      {boardEntries.length === 0 && (
        <div className="border border-[var(--ln2)] bg-[var(--sf1)] px-6 py-12 text-center">
          <p className="ob-condensed text-[26px] text-[var(--tx)] leading-none">
            {isArchiveView
              ? `No archived ${isHackathon ? "hackathons" : "jobs"}.`
              : `No ${isHackathon ? "hackathons" : "jobs"} match your current filters.`}
          </p>
          <p className="text-[14px] text-[var(--tx2)] mt-2">
            {isArchiveView
              ? "Archived and rejected entries will appear here."
              : "Use Extract in the top bar or add an entry manually."}
          </p>
          {onAddNew && !isArchiveView && (
            <button type="button" onClick={onAddNew} className="mt-5 ob-btn">
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              Add {isHackathon ? "Hackathon" : "Job"}
            </button>
          )}
        </div>
      )}

      {/* Grouped Obsidian Status Sections */}
      <div className="space-y-4">
        {visibleColumns.map((col) => {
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
              className={`border overflow-hidden transition-[border-color,background-color] ${
                isOver
                  ? "border-[var(--accent)] bg-[var(--accent)]/8"
                  : "border-[var(--ln2)] bg-[var(--sf1)]"
              }`}
            >
              {/* Section Header */}
              <div className="relative">
                <div className={`h-[2px] w-full ${style.bar} ${expanded ? "opacity-100" : "opacity-60"}`} />
                <button
                  type="button"
                  onClick={() => toggleSection(col, colEntries.length)}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left cursor-pointer hover:bg-[var(--sf2)]/50 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {expanded ? (
                      <ChevronDown className="w-4 h-4 text-[var(--tx2)] shrink-0" aria-hidden="true" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-[var(--tx2)] shrink-0" aria-hidden="true" />
                    )}
                    <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} />
                    <h2 className="ob-condensed text-[20px] leading-none text-[var(--tx)] truncate">
                      {col.name}
                    </h2>
                    <span className="px-2 py-0.5 border border-[var(--ln2)] bg-[var(--bg)] font-mono text-[11px] font-semibold text-[var(--tx2)] tabular-nums leading-none">
                      {colEntries.length}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isMovingHere ? (
                      <span className="px-2.5 py-0.5 bg-[var(--accent)] text-[var(--on-accent)] ob-mono text-[10.5px]">
                        Drop to move to {col.name}
                      </span>
                    ) : !expanded && colEntries.length === 0 ? (
                      <span className="ob-mono text-[10.5px] text-[var(--tx3)]">
                        Empty · Drop card here
                      </span>
                    ) : null}
                  </div>
                </button>
              </div>

              {/* Card Grid */}
              {expanded && (
                <div className="p-4 border-t border-[var(--ln)] bg-[var(--bg)]/40">
                  {colEntries.length > 0 ? (
                    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                      {colEntries.map((entry) => {
                        const countdown = getCountdown(entry.deadline);
                        const waiting = getWaitingInfo(entry.applied_at, entry.created_at);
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
                            className={`relative flex flex-col justify-between bg-[var(--sf1)] border border-[var(--ln2)] pl-4 pr-3.5 py-3.5 hover:border-[var(--accent)] transition cursor-pointer group ${
                              isDragging ? "opacity-35 ring-1 ring-[var(--accent)]" : ""
                            }`}
                          >
                            {/* Left Priority Bar */}
                            {entry.priority !== "low" && (
                              <span
                                aria-hidden="true"
                                title={`${priorityStyle.label} priority`}
                                className={`absolute left-0 top-0 bottom-0 w-[3px] ${
                                  entry.priority === "high" ? "bg-rose-500" : "bg-amber-400"
                                }`}
                              />
                            )}

                            {/* Top Block */}
                            <div>
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="text-[15px] font-bold text-[var(--tx)] group-hover:text-[var(--accent-text)] transition leading-snug line-clamp-2 min-w-0">
                                  {entry.title}
                                </h3>

                                {/* Card Actions */}
                                <div
                                  className={`flex items-center gap-1 shrink-0 transition-opacity ${
                                    isMenuOpen
                                      ? "opacity-100"
                                      : "opacity-80 sm:opacity-0 group-hover:opacity-100 focus-within:opacity-100"
                                  }`}
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  <button
                                    type="button"
                                    title="Move stage"
                                    aria-label={`Move ${entry.title} stage`}
                                    onClick={(e) => openMoveMenu(e, entry)}
                                    className={`w-7 h-7 inline-flex items-center justify-center border transition cursor-pointer ${
                                      isMenuOpen
                                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                                        : "border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                                    }`}
                                  >
                                    <ArrowRightLeft className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>

                                  {onToggleArchive && (
                                    <button
                                      type="button"
                                      title={entry.is_archived ? "Restore" : "Archive"}
                                      aria-label={
                                        entry.is_archived
                                          ? `Restore ${entry.title}`
                                          : `Archive ${entry.title}`
                                      }
                                      onClick={() => onToggleArchive(entry.id, !entry.is_archived)}
                                      className="w-7 h-7 inline-flex items-center justify-center border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] transition cursor-pointer"
                                    >
                                      {entry.is_archived ? (
                                        <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                                      ) : (
                                        <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                                      )}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    title="Edit entry"
                                    aria-label={`Edit ${entry.title}`}
                                    onClick={() => onEditEntry(entry)}
                                    className="w-7 h-7 inline-flex items-center justify-center border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--tx)] transition cursor-pointer"
                                  >
                                    <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>

                                  {entry.url && (
                                    <a
                                      href={entry.url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      title="Open link"
                                      className="w-7 h-7 inline-flex items-center justify-center border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] transition"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                    </a>
                                  )}
                                </div>
                              </div>

                              {/* Subtitle */}
                              {(entry.organization || entry.platform || locationOrMode) && (
                                <div className="mt-1.5 flex items-center flex-wrap gap-x-1.5 gap-y-0.5 text-[12px] text-[var(--tx2)]">
                                  {entry.organization && (
                                    <span className="font-medium truncate max-w-[160px]">
                                      {entry.organization}
                                    </span>
                                  )}
                                  {entry.organization && (entry.platform || locationOrMode) && (
                                    <span className="text-[var(--tx3)]">/</span>
                                  )}
                                  {entry.platform && (
                                    <span className="truncate max-w-[100px] text-[var(--tx3)]">
                                      {entry.platform}
                                    </span>
                                  )}
                                  {entry.platform && locationOrMode && (
                                    <span className="text-[var(--tx3)]">/</span>
                                  )}
                                  {locationOrMode && (
                                    <span className="inline-flex items-center gap-0.5 truncate max-w-[120px] text-[var(--tx3)]">
                                      <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span className="truncate">{locationOrMode}</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {/* Bottom Block */}
                            <div className="mt-3.5 pt-2.5 border-t border-[var(--ln)] space-y-2">
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <div className="flex items-center flex-wrap gap-1.5 min-w-0">
                                  {isJob ? (
                                    <>
                                      <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--ln2)] bg-[var(--bg)] font-mono text-[10.5px] text-[var(--tx2)] tabular-nums">
                                        <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                        {waiting.shortLabel}
                                      </span>
                                      {entry.deadline && (
                                        <span
                                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-mono font-semibold border ${countdownBadgeClass(
                                            countdown.urgency
                                          )}`}
                                        >
                                          OA/Int: {countdown.shortLabel}
                                        </span>
                                      )}
                                    </>
                                  ) : entry.deadline ? (
                                    <span
                                      title={`${countdown.label} (${countdown.formattedDate})`}
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 text-[10.5px] font-mono font-semibold border ${countdownBadgeClass(
                                        countdown.urgency
                                      )}`}
                                    >
                                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      <span>{countdown.shortLabel}</span>
                                      {countdown.formattedDate && (
                                        <span className="opacity-75">· {countdown.formattedDate}</span>
                                      )}
                                    </span>
                                  ) : entry.event_start ? (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--ln2)] bg-[var(--bg)] font-mono text-[10.5px] text-[var(--tx2)]">
                                      Event {entry.event_start}
                                    </span>
                                  ) : null}

                                  {entry.compensation && (
                                    <span
                                      title={entry.compensation}
                                      className="inline-flex items-center px-2 py-0.5 border border-[var(--ln2)] bg-[var(--sf2)] font-mono text-[10.5px] text-[var(--tx)] max-w-[140px] truncate tabular-nums"
                                    >
                                      {entry.compensation}
                                    </span>
                                  )}

                                  {isHackathon && entry.outcome && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-mono text-[10.5px] uppercase">
                                      <Trophy className="w-3 h-3 shrink-0" aria-hidden="true" />
                                      {entry.outcome}
                                    </span>
                                  )}

                                  {isHackathon && entry.pitch_url && (
                                    <a
                                      href={entry.pitch_url}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      onClick={(e) => e.stopPropagation()}
                                      className="inline-flex items-center gap-1 px-2 py-0.5 border border-[var(--ln2)] bg-[var(--bg)] font-mono text-[10.5px] text-[var(--accent-text)] hover:border-[var(--accent)]"
                                    >
                                      <FileText className="w-3 h-3" aria-hidden="true" />
                                      Pitch
                                    </a>
                                  )}
                                </div>

                                <span
                                  className="inline-flex items-center gap-1.5 font-mono text-[10.5px] uppercase text-[var(--tx2)] shrink-0"
                                  title={`${priorityStyle.label} priority`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${priorityStyle.dot}`} />
                                  {priorityStyle.label}
                                </span>
                              </div>

                              {entry.tags.length > 0 && (
                                <div className="flex items-center flex-wrap gap-1">
                                  {entry.tags.slice(0, 3).map((tag) => (
                                    <span
                                      key={tag}
                                      className="px-1.5 py-0.5 border border-[var(--ln)] bg-[var(--bg)] font-mono text-[10px] text-[var(--tx2)] max-w-[110px] truncate"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                  {entry.tags.length > 3 && (
                                    <span className="font-mono text-[10px] text-[var(--tx3)]">
                                      +{entry.tags.length - 3}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  ) : (
                    <div
                      className={`border border-dashed py-5 text-center ob-mono text-[11px] transition ${
                        isMovingHere
                          ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent-text)]"
                          : "border-[var(--ln2)] text-[var(--tx3)]"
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

      {/* Floating Quick-Move Stage Popover (includes both Active & Auto-Archive stages) */}
      {moveMenu && (
        <div
          ref={menuRef}
          style={{ top: moveMenu.top, left: moveMenu.left }}
          className="fixed z-50 w-[216px] bg-[var(--sf1)] border border-[var(--ln2)] shadow-2xl py-1.5"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-3 py-1.5 ob-mono text-[10px] text-[var(--tx3)] border-b border-[var(--ln)]">
            Move to stage
          </div>
          {allTypeColumns.map((c) => {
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
                className={`w-full flex items-center justify-between gap-2 px-3 py-2 text-[12.5px] transition cursor-pointer ${
                  isCurrent
                    ? "bg-[var(--accent)] text-[var(--on-accent)] font-bold"
                    : "text-[var(--tx)] hover:bg-[var(--sf2)] font-medium"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      isCurrent ? "bg-[var(--on-accent)]" : cStyle.dot
                    }`}
                  />
                  <span className="truncate">{c.name}</span>
                </span>
                <span className="flex items-center gap-1 shrink-0">
                  {c.auto_archive && !isCurrent && (
                    <span className="font-mono text-[9.5px] uppercase text-[var(--tx3)]">
                      Archive
                    </span>
                  )}
                  {isCurrent && <Check className="w-3.5 h-3.5 shrink-0" />}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
