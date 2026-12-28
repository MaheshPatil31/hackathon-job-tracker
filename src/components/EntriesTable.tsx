"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { Briefcase, ExternalLink, MapPin, Plus, Trophy } from "lucide-react";
import type { EntryType, StatusColumn, TrackerEntry } from "@/lib/types";
import {
  countdownBadgeClass,
  getCountdown,
  PRIORITY_STYLES,
  STATUS_COLORS,
} from "@/lib/ui-utils";

interface EntriesTableProps {
  entries: TrackerEntry[];
  statuses: StatusColumn[];
  typeContext?: EntryType;
  onStatusChange: (entryId: string, newStatus: string) => void;
  onAddNew?: () => void;
}

export function EntriesTable({
  entries,
  statuses,
  typeContext,
  onStatusChange,
  onAddNew,
}: EntriesTableProps) {
  const router = useRouter();

  if (entries.length === 0) {
    return (
      <div className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-12 text-center">
        <p className="text-sm font-semibold text-slate-700 dark:text-zinc-200">
          No {typeContext === "hackathon" ? "hackathons" : typeContext === "job" ? "jobs" : "entries"} match your filters.
        </p>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
          Paste a link in the top bar to auto-extract details, or add one manually.
        </p>
        {onAddNew && (
          <button
            type="button"
            onClick={onAddNew}
            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Add {typeContext === "hackathon" ? "Hackathon" : typeContext === "job" ? "Job" : "Entry"}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 shadow-2xs overflow-hidden flex flex-col max-h-full">
      <div className="overflow-auto flex-1">
        <table className="w-full text-left border-collapse">
          <thead className="sticky top-0 z-10">
            <tr className="border-b border-slate-200/80 dark:border-zinc-800 bg-slate-50/95 dark:bg-zinc-900/95 backdrop-blur-xs text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
              <th className="py-3 pl-5 pr-3">
                {typeContext === "hackathon"
                  ? "Hackathon"
                  : typeContext === "job"
                  ? "Role & Company"
                  : "Opportunity"}
              </th>
              <th className="py-3 px-3">Platform</th>
              <th className="py-3 px-3">Status</th>
              <th className="py-3 px-3">Deadline</th>
              <th className="py-3 px-3">
                {typeContext === "hackathon"
                  ? "Prize Pool"
                  : typeContext === "job"
                  ? "Salary / Comp"
                  : "Prize / Comp"}
              </th>
              <th className="py-3 px-3">Priority</th>
              <th className="py-3 pl-3 pr-5 text-right">Link</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-zinc-800/80 text-sm">
            {entries.map((entry) => {
              const countdown = getCountdown(entry.deadline);
              const typeStatuses = statuses.filter((s) => s.type === entry.type);
              const statusCol = typeStatuses.find((s) => s.name === entry.status);
              const statusStyle = STATUS_COLORS[statusCol?.color ?? "slate"];
              const priorityStyle = PRIORITY_STYLES[entry.priority];

              return (
                <tr
                  key={entry.id}
                  onClick={() => router.push(`/entries/${entry.id}`)}
                  className="hover:bg-slate-50/90 dark:hover:bg-zinc-900/70 transition cursor-pointer group"
                >
                  <td className="py-3 pl-5 pr-3 max-w-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {!typeContext && (
                        <span
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            entry.type === "hackathon"
                              ? "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400"
                              : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                          }`}
                        >
                          {entry.type === "hackathon" ? (
                            <Trophy className="w-3.5 h-3.5" />
                          ) : (
                            <Briefcase className="w-3.5 h-3.5" />
                          )}
                        </span>
                      )}
                      <div className="min-w-0">
                        <div className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition truncate">
                          {entry.title}
                        </div>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
                          <span className="truncate font-medium text-slate-600 dark:text-zinc-300">
                            {entry.organization || "—"}
                          </span>
                          {(entry.location || entry.mode) && (
                            <span className="inline-flex items-center gap-0.5 truncate text-slate-400 dark:text-zinc-500">
                              <MapPin className="w-3 h-3 shrink-0" />
                              {entry.location || entry.mode}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    <span className="text-xs font-medium text-slate-600 dark:text-zinc-300">
                      {entry.platform || <span className="text-slate-400 dark:text-zinc-600">—</span>}
                    </span>
                  </td>

                  <td
                    className="py-3 px-3 whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      aria-label={`Change status for ${entry.title}`}
                      value={entry.status}
                      onChange={(e) => onStatusChange(entry.id, e.target.value)}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold border cursor-pointer focus:outline-none focus:ring-2 focus:ring-indigo-500/30 ${statusStyle.badge}`}
                    >
                      {typeStatuses.map((s) => (
                        <option
                          key={s.id}
                          value={s.name}
                          className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100"
                        >
                          {s.name}
                        </option>
                      ))}
                      {!typeStatuses.some((s) => s.name === entry.status) && (
                        <option
                          value={entry.status}
                          className="bg-white dark:bg-zinc-900 text-slate-900 dark:text-zinc-100"
                        >
                          {entry.status}
                        </option>
                      )}
                    </select>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    {entry.deadline ? (
                      <div className="flex flex-col items-start gap-0.5">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${countdownBadgeClass(
                            countdown.urgency
                          )}`}
                        >
                          {countdown.label}
                        </span>
                        <span className="text-[10px] text-slate-400 dark:text-zinc-500 pl-1">
                          {countdown.formattedDate}
                        </span>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 dark:text-zinc-600">—</span>
                    )}
                  </td>

                  <td className="py-3 px-3 max-w-[160px]">
                    <span className="text-xs font-medium text-slate-700 dark:text-zinc-300 truncate block">
                      {entry.compensation || (
                        <span className="text-slate-400 dark:text-zinc-600 font-normal">—</span>
                      )}
                    </span>
                  </td>

                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${priorityStyle.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${priorityStyle.dot}`} />
                      {priorityStyle.label}
                    </span>
                  </td>

                  <td
                    className="py-3 pl-3 pr-5 text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    {entry.url ? (
                      <a
                        href={entry.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="Open original link"
                        className="inline-flex items-center justify-center p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:text-zinc-500 dark:hover:text-indigo-400 dark:hover:bg-indigo-500/10 transition"
                      >
                        <ExternalLink className="w-4 h-4" />
                      </a>
                    ) : (
                      <span className="text-xs text-slate-300 dark:text-zinc-700">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
