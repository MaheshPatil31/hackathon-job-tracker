"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ListChecks,
  Loader2,
  Trophy,
} from "lucide-react";
import type { TrackerEntry } from "@/lib/types";
import {
  countdownBadgeClass,
  getCountdown,
  STATUS_COLORS,
} from "@/lib/ui-utils";
import { useTracker } from "./TrackerProvider";

type TypeFilter = "all" | "hackathon" | "job";
type ScheduleView = "agenda" | "calendar";

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function DeadlinesPage() {
  const { entries, statuses, loading } = useTracker();
  const [view, setView] = useState<ScheduleView>("agenda");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [showTerminal, setShowTerminal] = useState(false);

  const now = new Date();
  const [calYear, setCalYear] = useState(now.getFullYear());
  const [calMonth, setCalMonth] = useState(now.getMonth());
  const [selectedDay, setSelectedDay] = useState<string>(toDateKey(now));

  const terminalSet = useMemo(
    () => new Set(statuses.filter((s) => s.is_terminal).map((s) => `${s.type}:${s.name}`)),
    [statuses]
  );

  const filteredWithDeadlines = useMemo(() => {
    return entries
      .filter((e) => {
        if (!e.deadline) return false;
        if (typeFilter !== "all" && e.type !== typeFilter) return false;
        if (!showTerminal && terminalSet.has(`${e.type}:${e.status}`)) return false;
        return true;
      })
      .map((entry) => ({ entry, countdown: getCountdown(entry.deadline) }))
      .sort((a, b) => (a.countdown.daysDiff ?? 9999) - (b.countdown.daysDiff ?? 9999));
  }, [entries, typeFilter, showTerminal, terminalSet]);

  const noDeadlineCount = useMemo(() => {
    return entries.filter((e) => {
      if (e.deadline) return false;
      if (typeFilter !== "all" && e.type !== typeFilter) return false;
      if (!showTerminal && terminalSet.has(`${e.type}:${e.status}`)) return false;
      return true;
    }).length;
  }, [entries, typeFilter, showTerminal, terminalSet]);

  const buckets = useMemo(() => {
    const overdue: typeof filteredWithDeadlines = [];
    const thisWeek: typeof filteredWithDeadlines = [];
    const upcoming: typeof filteredWithDeadlines = [];
    const later: typeof filteredWithDeadlines = [];

    for (const item of filteredWithDeadlines) {
      const diff = item.countdown.daysDiff;
      if (diff === null) {
        later.push(item);
      } else if (diff < 0) {
        overdue.push(item);
      } else if (diff <= 7) {
        thisWeek.push(item);
      } else if (diff <= 30) {
        upcoming.push(item);
      } else {
        later.push(item);
      }
    }

    return [
      {
        id: "overdue",
        title: "Overdue",
        subtitle: "Past due date",
        accent: "text-rose-600 dark:text-rose-400",
        dot: "bg-rose-500",
        items: overdue,
      },
      {
        id: "week",
        title: "Due This Week",
        subtitle: "Next 7 days",
        accent: "text-amber-600 dark:text-amber-400",
        dot: "bg-amber-500",
        items: thisWeek,
      },
      {
        id: "upcoming",
        title: "Upcoming",
        subtitle: "8–30 days out",
        accent: "text-sky-600 dark:text-sky-400",
        dot: "bg-sky-500",
        items: upcoming,
      },
      {
        id: "later",
        title: "Later",
        subtitle: "More than 30 days out",
        accent: "text-slate-600 dark:text-zinc-400",
        dot: "bg-slate-400 dark:bg-zinc-500",
        items: later,
      },
    ];
  }, [filteredWithDeadlines]);

  // Calendar grid generation
  const entriesByDate = useMemo(() => {
    const map = new Map<string, TrackerEntry[]>();
    for (const { entry } of filteredWithDeadlines) {
      if (!entry.deadline) continue;
      const key = entry.deadline.slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(entry);
      map.set(key, list);
    }
    return map;
  }, [filteredWithDeadlines]);

  const calendarDays = useMemo(() => {
    const firstOfMonth = new Date(calYear, calMonth, 1);
    const startWeekday = firstOfMonth.getDay(); // 0=Sun
    const gridStart = new Date(calYear, calMonth, 1 - startWeekday);
    const cells: Array<{ date: Date; key: string; inMonth: boolean }> = [];
    for (let i = 0; i < 42; i++) {
      const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i);
      cells.push({
        date: d,
        key: toDateKey(d),
        inMonth: d.getMonth() === calMonth,
      });
    }
    return cells;
  }, [calYear, calMonth]);

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
  });

  const todayKey = toDateKey(now);
  const selectedEntries = entriesByDate.get(selectedDay) ?? [];

  const prevMonth = () => {
    if (calMonth === 0) {
      setCalYear((y) => y - 1);
      setCalMonth(11);
    } else {
      setCalMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (calMonth === 11) {
      setCalYear((y) => y + 1);
      setCalMonth(0);
    } else {
      setCalMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    const t = new Date();
    setCalYear(t.getFullYear());
    setCalMonth(t.getMonth());
    setSelectedDay(toDateKey(t));
  };

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
        <span className="text-xs font-medium">Loading deadlines...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Sticky Page Header */}
      <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-[#111114]/60 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-100">
            Deadlines &amp; Schedule
          </h1>
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            {filteredWithDeadlines.length} scheduled deadline
            {filteredWithDeadlines.length === 1 ? "" : "s"}
            {noDeadlineCount > 0 ? ` · ${noDeadlineCount} active without a date` : ""}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Type Filter */}
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
            {(
              [
                { id: "all", label: "All" },
                { id: "hackathon", label: "Hackathons" },
                { id: "job", label: "Jobs" },
              ] as Array<{ id: TypeFilter; label: string }>
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setTypeFilter(tab.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  typeFilter === tab.id
                    ? "bg-white dark:bg-zinc-800 text-slate-900 dark:text-zinc-100 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs text-slate-600 dark:text-zinc-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={showTerminal}
              onChange={(e) => setShowTerminal(e.target.checked)}
              className="rounded accent-indigo-600"
            />
            Include closed
          </label>

          {/* Agenda / Calendar Switcher */}
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setView("agenda")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                view === "agenda"
                  ? "bg-white dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <ListChecks className="w-3.5 h-3.5" />
              Agenda
            </button>
            <button
              type="button"
              onClick={() => setView("calendar")}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                view === "calendar"
                  ? "bg-white dark:bg-zinc-800 text-indigo-700 dark:text-indigo-300 shadow-2xs"
                  : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <CalendarIcon className="w-3.5 h-3.5" />
              Calendar
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-7xl mx-auto">
          {view === "agenda" ? (
            filteredWithDeadlines.length === 0 ? (
              <div className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-12 text-center">
                <Clock className="w-7 h-7 text-slate-300 dark:text-zinc-600 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700 dark:text-zinc-200">
                  No deadlines scheduled
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                  Add a submission deadline, OA due date, or interview date to any entry to track it here.
                </p>
              </div>
            ) : (
              <div className="space-y-5">
                {buckets
                  .filter((b) => b.items.length > 0)
                  .map((bucket) => (
                    <section
                      key={bucket.id}
                      className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 overflow-hidden shadow-2xs"
                    >
                      <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-800/80 flex items-center justify-between bg-slate-50/70 dark:bg-zinc-900/50">
                        <div className="flex items-center gap-2">
                          <span className={`w-2 h-2 rounded-full ${bucket.dot}`} />
                          <h2 className={`text-xs font-bold uppercase tracking-wider ${bucket.accent}`}>
                            {bucket.title}
                          </h2>
                          <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                            · {bucket.subtitle}
                          </span>
                        </div>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-white dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700 tabular-nums">
                          {bucket.items.length}
                        </span>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
                        {bucket.items.map(({ entry, countdown }) => {
                          const statusCol = statuses.find(
                            (s) => s.type === entry.type && s.name === entry.status
                          );
                          const statusStyle = STATUS_COLORS[statusCol?.color ?? "slate"];

                          return (
                            <div
                              key={entry.id}
                              className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-zinc-900/60 transition"
                            >
                              <Link
                                href={`/entries/${entry.id}`}
                                className="flex items-center gap-3 min-w-0 flex-1 group"
                              >
                                <div
                                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                    entry.type === "hackathon"
                                      ? "bg-violet-50 text-violet-600 dark:bg-violet-500/15 dark:text-violet-400"
                                      : "bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-400"
                                  }`}
                                >
                                  {entry.type === "hackathon" ? (
                                    <Trophy className="w-4 h-4" />
                                  ) : (
                                    <Briefcase className="w-4 h-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate transition">
                                    {entry.title}
                                  </div>
                                  <div className="text-xs text-slate-500 dark:text-zinc-400 truncate">
                                    {entry.organization || "—"}
                                    {entry.platform ? ` · ${entry.platform}` : ""}
                                    {entry.compensation ? ` · ${entry.compensation}` : ""}
                                  </div>
                                </div>
                              </Link>

                              <div className="flex items-center gap-2.5 shrink-0">
                                <span
                                  className={`hidden sm:inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyle.badge}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                                  {entry.status}
                                </span>

                                <div className="text-right">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${countdownBadgeClass(
                                      countdown.urgency
                                    )}`}
                                  >
                                    {countdown.urgency === "overdue" && (
                                      <AlertTriangle className="w-3 h-3" />
                                    )}
                                    {countdown.label}
                                  </span>
                                  <div className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
                                    {countdown.formattedDate}
                                  </div>
                                </div>

                                {entry.url && (
                                  <a
                                    href={entry.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    title="Open original link"
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 dark:text-zinc-500 dark:hover:text-indigo-400 dark:hover:bg-indigo-500/10 transition"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
              </div>
            )
          ) : (
            /* Month Calendar View */
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
              <div className="xl:col-span-9 bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 shadow-2xs overflow-hidden">
                {/* Calendar Controls */}
                <div className="px-4 py-3 border-b border-slate-100 dark:border-zinc-800/80 flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    {monthLabel}
                  </h2>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={prevMonth}
                      aria-label="Previous month"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={goToday}
                      className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-zinc-800 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      onClick={nextMonth}
                      aria-label="Next month"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-800 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 border-b border-slate-100 dark:border-zinc-800/80 bg-slate-50/70 dark:bg-zinc-900/50">
                  {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                    <div
                      key={d}
                      className="py-2 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400"
                    >
                      {d}
                    </div>
                  ))}
                </div>

                {/* Calendar Cells */}
                <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-zinc-800/70">
                  {calendarDays.map((cell) => {
                    const dayItems = entriesByDate.get(cell.key) ?? [];
                    const isToday = cell.key === todayKey;
                    const isSelected = cell.key === selectedDay;

                    return (
                      <div
                        key={cell.key}
                        onClick={() => setSelectedDay(cell.key)}
                        className={`min-h-[86px] p-1.5 cursor-pointer transition ${
                          !cell.inMonth
                            ? "bg-slate-50/50 dark:bg-zinc-950/50 text-slate-400 dark:text-zinc-600"
                            : "bg-white dark:bg-[#121216]"
                        } ${
                          isSelected
                            ? "ring-2 ring-inset ring-indigo-500/70 bg-indigo-50/25 dark:bg-indigo-500/10"
                            : "hover:bg-slate-50 dark:hover:bg-zinc-900/60"
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span
                            className={`inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-semibold tabular-nums ${
                              isToday
                                ? "bg-indigo-600 text-white"
                                : cell.inMonth
                                ? "text-slate-700 dark:text-zinc-200"
                                : "text-slate-400 dark:text-zinc-600"
                            }`}
                          >
                            {cell.date.getDate()}
                          </span>
                          {dayItems.length > 0 && (
                            <span className="text-[10px] font-semibold text-slate-400 dark:text-zinc-500 tabular-nums">
                              {dayItems.length}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1">
                          {dayItems.slice(0, 2).map((entry) => (
                            <Link
                              key={entry.id}
                              href={`/entries/${entry.id}`}
                              onClick={(e) => e.stopPropagation()}
                              className={`block px-1.5 py-0.5 rounded-md text-[10px] font-semibold truncate border transition ${
                                entry.type === "hackathon"
                                  ? "bg-violet-50 text-violet-800 border-violet-200/80 hover:bg-violet-100 dark:bg-violet-500/20 dark:text-violet-200 dark:border-violet-500/30"
                                  : "bg-emerald-50 text-emerald-800 border-emerald-200/80 hover:bg-emerald-100 dark:bg-emerald-500/20 dark:text-emerald-200 dark:border-emerald-500/30"
                              }`}
                            >
                              {entry.title}
                            </Link>
                          ))}
                          {dayItems.length > 2 && (
                            <div className="text-[10px] font-medium text-slate-400 dark:text-zinc-500 px-1">
                              +{dayItems.length - 2} more
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Selected Day Panel */}
              <div className="xl:col-span-3 bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-4 shadow-2xs space-y-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
                    Selected Date
                  </div>
                  <div className="text-sm font-bold text-slate-900 dark:text-zinc-100 mt-0.5">
                    {new Date(`${selectedDay}T12:00:00`).toLocaleDateString("en-US", {
                      weekday: "short",
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </div>
                </div>

                {selectedEntries.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-zinc-400 py-4 text-center rounded-xl bg-slate-50/70 dark:bg-zinc-900/50 border border-dashed border-slate-200 dark:border-zinc-800">
                    No deadlines on this day.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedEntries.map((entry) => (
                      <Link
                        key={entry.id}
                        href={`/entries/${entry.id}`}
                        className="block p-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 transition"
                      >
                        <div className="flex items-center gap-1.5">
                          {entry.type === "hackathon" ? (
                            <Trophy className="w-3.5 h-3.5 text-violet-500 shrink-0" />
                          ) : (
                            <Briefcase className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                          )}
                          <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 truncate">
                            {entry.title}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 truncate">
                          {entry.organization || entry.platform || "—"} · {entry.status}
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
