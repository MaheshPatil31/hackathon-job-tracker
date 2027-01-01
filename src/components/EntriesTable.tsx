"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  BellRing,
  ExternalLink,
  FileText,
  Ghost,
  MapPin,
  Trophy,
} from "lucide-react";
import type { EntryType, StatusColumn, TrackerEntry } from "@/lib/types";
import {
  countdownBadgeClass,
  getCountdown,
  getStaleInfo,
  getWaitingInfo,
  PRIORITY_STYLES,
  STATUS_COLORS,
} from "@/lib/ui-utils";
import { ObsidianSelect } from "./ObsidianSelect";

interface EntriesTableProps {
  entries: TrackerEntry[];
  statuses: StatusColumn[];
  typeContext?: EntryType;
  isArchiveView?: boolean;
  staleJobDays?: number;
  staleHackathonDays?: number;
  onStatusChange: (entryId: string, newStatus: string) => void;
  onToggleArchive?: (entryId: string, archived: boolean) => void;
  onBulkUpdate?: (entryIds: string[], patch: Record<string, unknown>) => Promise<void>;
  onAddNew?: () => void;
}

export function EntriesTable({
  entries,
  statuses,
  typeContext,
  isArchiveView = false,
  staleJobDays = 14,
  staleHackathonDays = 10,
  onStatusChange,
  onToggleArchive,
  onBulkUpdate,
  onAddNew,
}: EntriesTableProps) {
  const router = useRouter();
  const isJob = typeContext === "job";
  const isHackathon = typeContext === "hackathon";
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);

  const visibleIdSet = useMemo(() => new Set(entries.map((e) => e.id)), [entries]);
  const activeSelected = useMemo(
    () => selectedIds.filter((id) => visibleIdSet.has(id)),
    [selectedIds, visibleIdSet]
  );
  const allSelected = entries.length > 0 && activeSelected.length === entries.length;

  const typeStatuses = useMemo(
    () =>
      typeContext
        ? statuses.filter((s) => s.type === typeContext).sort((a, b) => a.position - b.position)
        : [],
    [statuses, typeContext]
  );

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(entries.map((e) => e.id));
    }
  };

  const runBulk = async (patch: Record<string, unknown>) => {
    if (!onBulkUpdate || activeSelected.length === 0) return;
    setBulkBusy(true);
    try {
      await onBulkUpdate(activeSelected, patch);
      setSelectedIds([]);
    } finally {
      setBulkBusy(false);
    }
  };

  if (entries.length === 0) {
    return (
      <div className="border border-[var(--ln2)] bg-[var(--sf1)] p-12 sm:p-16 text-center">
        <p className="ob-condensed text-[28px] text-[var(--tx)] leading-none">
          {isArchiveView
            ? `No archived ${isHackathon ? "hackathons" : isJob ? "jobs" : "entries"}.`
            : `No ${isHackathon ? "hackathons" : isJob ? "jobs" : "entries"} match your filters.`}
        </p>
        <p className="text-[14.5px] text-[var(--tx2)] mt-2.5 max-w-md mx-auto">
          {isArchiveView
            ? "Completed or rejected items you archive will be safely stored here."
            : "Use Extract in the top navigation bar to parse a link, or add an entry manually."}
        </p>
        {onAddNew && !isArchiveView && (
          <button type="button" onClick={onAddNew} className="mt-6 ob-btn">
            Add {isHackathon ? "Hackathon" : isJob ? "Job" : "Entry"}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Multi-Select Bulk Action Bar */}
      {onBulkUpdate && activeSelected.length > 0 && (
        <div className="border border-[var(--accent)] bg-[var(--sf1)] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 bg-[var(--accent)] text-[var(--on-accent)] font-mono text-[11px] font-bold tabular-nums">
              {activeSelected.length} SELECTED
            </span>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {typeStatuses.length > 0 && (
              <ObsidianSelect
                ariaLabel="Bulk move selected entries to stage"
                value=""
                onChange={(val) => {
                  if (val) runBulk({ status: val });
                }}
                options={[
                  { value: "", label: "Move to Stage..." },
                  ...typeStatuses.map((s) => ({
                    value: s.name,
                    label: s.auto_archive ? `${s.name} (Archive)` : s.name,
                  })),
                ]}
              />
            )}

            {isJob && !isArchiveView && typeStatuses.some((s) => s.name === "Ghosted") && (
              <button
                type="button"
                disabled={bulkBusy}
                onClick={() => runBulk({ status: "Ghosted" })}
                className="inline-flex items-center gap-1.5 h-9 px-3 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[11px] text-[var(--tx2)] hover:border-rose-500/60 hover:text-rose-400 transition cursor-pointer disabled:opacity-50"
              >
                <Ghost className="w-3.5 h-3.5" aria-hidden="true" />
                Mark Ghosted
              </button>
            )}

            <button
              type="button"
              disabled={bulkBusy}
              onClick={() => runBulk({ is_archived: !isArchiveView })}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[var(--accent)] text-[var(--on-accent)] ob-mono text-[11px] font-bold hover:opacity-90 transition cursor-pointer disabled:opacity-50"
            >
              {isArchiveView ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                  Restore Selected
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  Archive Selected
                </>
              )}
            </button>
          </div>
        </div>
      )}

      <div className="border border-[var(--ln2)] bg-[var(--sf1)] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[var(--ln2)] bg-[var(--sf2)] ob-mono text-[11px] text-[var(--tx2)]">
                {onBulkUpdate && (
                  <th className="py-3.5 pl-4 pr-1 w-9">
                    <input
                      type="checkbox"
                      aria-label="Select all visible rows"
                      checked={allSelected}
                      onChange={toggleSelectAll}
                      className="w-4 h-4 accent-[var(--accent)] cursor-pointer align-middle"
                    />
                  </th>
                )}
                <th className={`py-3.5 ${onBulkUpdate ? "pl-2" : "pl-5"} pr-3`}>
                  {isHackathon
                    ? "Hackathon"
                    : isJob
                    ? "Role & Company"
                    : "Opportunity"}
                </th>
                <th className="py-3.5 px-3">Stage</th>
                <th className="py-3.5 px-3">
                  {isJob ? "Applied / Waiting" : "Deadline / Event"}
                </th>
                <th className="py-3.5 px-3">
                  {isHackathon
                    ? "Prize Pool"
                    : isJob
                    ? "Compensation"
                    : "Prize / Comp"}
                </th>
                <th className="py-3.5 px-3">Priority</th>
                <th className="py-3.5 pl-3 pr-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ln)] text-[13.5px]">
              {entries.map((entry) => {
                const countdown = getCountdown(entry.deadline);
                const waiting = getWaitingInfo(entry.applied_at, entry.created_at);
                const stale = getStaleInfo(entry, staleJobDays, staleHackathonDays);
                const rowStatuses = statuses
                  .filter((s) => s.type === entry.type)
                  .sort((a, b) => a.position - b.position);
                const statusCol = rowStatuses.find((s) => s.name === entry.status);
                const statusStyle = STATUS_COLORS[statusCol?.color ?? "slate"];
                const priorityStyle = PRIORITY_STYLES[entry.priority];
                const isSelected = activeSelected.includes(entry.id);

                return (
                  <tr
                    key={entry.id}
                    onClick={() => router.push(`/entries/${entry.id}`)}
                    className={`ob-row cursor-pointer group ${
                      isSelected ? "bg-[var(--accent)]/8" : ""
                    }`}
                  >
                    {onBulkUpdate && (
                      <td
                        className="py-4 pl-4 pr-1 w-9"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <input
                          type="checkbox"
                          aria-label={`Select ${entry.title}`}
                          checked={isSelected}
                          onChange={() => toggleSelect(entry.id)}
                          className="w-4 h-4 accent-[var(--accent)] cursor-pointer align-middle"
                        />
                      </td>
                    )}

                    {/* Title & Subtitle */}
                    <td className={`py-4 ${onBulkUpdate ? "pl-2" : "pl-5"} pr-3 max-w-[340px]`}>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="ob-row-title font-semibold text-[14.5px] text-[var(--tx)] truncate">
                          {entry.title}
                        </span>
                        {entry.outcome && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-mono text-[10px] uppercase tracking-wider shrink-0">
                            <Trophy className="w-2.5 h-2.5" aria-hidden="true" />
                            {entry.outcome}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 mt-1 text-[12.5px] text-[var(--tx2)]">
                        <span className="truncate font-medium">
                          {entry.organization || "—"}
                        </span>
                        {entry.platform && (
                          <>
                            <span className="text-[var(--tx3)]">/</span>
                            <span className="truncate text-[var(--tx3)]">
                              {entry.platform}
                            </span>
                          </>
                        )}
                        {(entry.location || entry.mode) && (
                          <>
                            <span className="text-[var(--tx3)]">/</span>
                            <span className="inline-flex items-center gap-1 truncate text-[var(--tx3)]">
                              <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {entry.location || entry.mode}
                            </span>
                          </>
                        )}
                        {isHackathon && entry.team_members && (
                          <>
                            <span className="text-[var(--tx3)]">/</span>
                            <span className="truncate text-[var(--tx3)]">
                              Team: {entry.team_members}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Inline Stage Selector */}
                  <td
                    className="py-4 px-3 whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <ObsidianSelect
                      ariaLabel={`Change stage for ${entry.title}`}
                      value={entry.status}
                      onChange={(newStatus) => onStatusChange(entry.id, newStatus)}
                      compact
                      buttonClassName={`inline-flex items-center justify-between gap-2 h-8 px-2.5 text-[11.5px] font-bold uppercase tracking-[0.04em] border cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent)] ${statusStyle.badge}`}
                      options={[
                        ...rowStatuses.map((s) => ({
                          value: s.name,
                          label: s.auto_archive ? `${s.name} (Archive)` : s.name,
                        })),
                        ...(!rowStatuses.some((s) => s.name === entry.status)
                          ? [{ value: entry.status, label: entry.status }]
                          : []),
                      ]}
                    />
                  </td>

                  {/* Domain-specific 3rd Column */}
                  <td className="py-4 px-3 whitespace-nowrap">
                    {isJob ? (
                      <div className="flex flex-col items-start gap-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[12px] font-medium text-[var(--tx)] tabular-nums">
                            {waiting.shortLabel}
                          </span>
                          {stale.isStale && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300 font-mono text-[10px] uppercase">
                              <BellRing className="w-2.5 h-2.5" aria-hidden="true" />
                              Follow-up
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          {waiting.formattedApplied && (
                            <span className="font-mono text-[10.5px] text-[var(--tx3)]">
                              Applied {waiting.formattedApplied}
                            </span>
                          )}
                          {entry.deadline && (
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-semibold border ${countdownBadgeClass(
                                countdown.urgency
                              )}`}
                            >
                              OA/Int: {countdown.shortLabel}
                            </span>
                          )}
                        </div>
                      </div>
                    ) : entry.deadline ? (
                      <div className="flex flex-col items-start gap-1">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-mono font-semibold border ${countdownBadgeClass(
                              countdown.urgency
                            )}`}
                          >
                            {countdown.label}
                          </span>
                          {stale.isStale && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 border border-amber-500/40 bg-amber-500/12 text-amber-700 dark:text-amber-300 font-mono text-[10px] uppercase">
                              Follow-up
                            </span>
                          )}
                        </div>
                        <span className="font-mono text-[10.5px] text-[var(--tx3)]">
                          {countdown.formattedDate}
                          {entry.event_start ? ` · Event ${entry.event_start.slice(5)}` : ""}
                        </span>
                      </div>
                    ) : entry.event_start ? (
                      <div className="flex flex-col items-start gap-0.5">
                        <span className="font-mono text-[12px] text-[var(--tx)] tabular-nums">
                          {entry.event_start}
                        </span>
                        <span className="font-mono text-[10.5px] text-[var(--tx3)]">
                          Event date
                        </span>
                      </div>
                    ) : (
                      <span className="font-mono text-[11.5px] text-[var(--tx3)]">—</span>
                    )}
                  </td>

                  {/* Prize / Compensation */}
                  <td className="py-4 px-3 max-w-[160px]">
                    <span className="font-mono text-[12.5px] font-medium text-[var(--tx)] tabular-nums truncate block">
                      {entry.compensation || (
                        <span className="text-[var(--tx3)] font-normal">—</span>
                      )}
                    </span>
                  </td>

                  {/* Priority */}
                  <td className="py-4 px-3 whitespace-nowrap">
                    <span className="inline-flex items-center gap-2 font-mono text-[11.5px] uppercase tracking-[0.04em] text-[var(--tx2)]">
                      <span className={`w-2 h-2 rounded-full ${priorityStyle.dot}`} />
                      {priorityStyle.label}
                    </span>
                  </td>

                  {/* Actions: Pitch link (hackathons), Archive/Restore, Source link */}
                  <td
                    className="py-4 pl-3 pr-5 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-1.5">
                      {isHackathon && entry.pitch_url && (
                        <a
                          href={entry.pitch_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open pitch deck"
                          aria-label={`Open pitch deck for ${entry.title}`}
                          className="inline-flex items-center justify-center w-8 h-8 border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] transition"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}

                      {onToggleArchive && (
                        <button
                          type="button"
                          onClick={() => onToggleArchive(entry.id, !entry.is_archived)}
                          title={entry.is_archived ? "Restore to active" : "Archive entry"}
                          aria-label={
                            entry.is_archived
                              ? `Restore ${entry.title} to active`
                              : `Archive ${entry.title}`
                          }
                          className="inline-flex items-center justify-center gap-1 h-8 px-2.5 border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] font-mono text-[10.5px] uppercase tracking-[0.04em] transition cursor-pointer"
                        >
                          {entry.is_archived ? (
                            <>
                              <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                              <span className="hidden sm:inline">Restore</span>
                            </>
                          ) : (
                            <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      )}

                      {entry.url && (
                        <a
                          href={entry.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          title="Open source link"
                          aria-label={`Open link for ${entry.title}`}
                          className="inline-flex items-center justify-center w-8 h-8 border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] transition"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
