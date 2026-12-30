"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import type { TrackerEntry } from "@/lib/types";
import { countdownBadgeClass, getCountdown, STATUS_COLORS } from "@/lib/ui-utils";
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
  const { entries, statuses, loading, openManualModal, openInspectDrawer } = useTracker();
  const [view, setView] = useState<ScheduleView>("agenda");
  const [typeFilter, setTypeFilter] = useState<TypeFilter>("all");
  const [showTerminal, setShowTerminal] = useState(false);

  const [today] = useState(() => new Date());
  const [calYear, setCalYear] = useState(today.getFullYear());
  const [calMonth, setCalMonth] = useState(today.getMonth());
  const [selectedDay, setSelectedDay] = useState<string>(toDateKey(today));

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
        accent: "text-rose-400",
        items: overdue,
      },
      {
        id: "week",
        title: "Due This Week",
        subtitle: "Next 7 days",
        accent: "text-[var(--accent-text)]",
        items: thisWeek,
      },
      {
        id: "upcoming",
        title: "Next 30 Days",
        subtitle: "8–30 days out",
        accent: "text-[var(--tx)]",
        items: upcoming,
      },
      {
        id: "later",
        title: "Later",
        subtitle: "30+ days out",
        accent: "text-[var(--tx2)]",
        items: later,
      },
    ];
  }, [filteredWithDeadlines]);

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
    const startWeekday = firstOfMonth.getDay();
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

  const todayKey = toDateKey(today);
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
      <div className="flex-1 flex items-center justify-center bg-[var(--bg)]">
        <span className="ob-mono text-[var(--accent-text)]">Loading Deadlines...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg)]">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10 py-10 sm:py-12 space-y-10">
        {/* Razor-Beam Obsidian Header */}
        <div className="ob-sh pb-8 border-b border-[var(--ln2)] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div>
            <div className="ob-mono text-[var(--accent-text)] mb-3">
              {filteredWithDeadlines.length} Scheduled
              {noDeadlineCount > 0 ? `  /  ${noDeadlineCount} Without Date` : ""}
            </div>
            <h1 className="ob-display text-[clamp(48px,7vw,92px)] text-[var(--tx)] leading-[0.88]">
              Deadlines{" "}
              <span className="ob-display-wide text-[0.75em] text-[var(--tx2)]">
                &amp; Schedule
              </span>
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Type Filter */}
            <div className="inline-flex border border-[var(--ln2)] bg-[var(--sf1)] p-0.5">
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
                  className={`px-3.5 py-2 text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                    typeFilter === tab.id
                      ? "bg-[var(--accent)] text-[var(--on-accent)]"
                      : "text-[var(--tx2)] hover:text-[var(--tx)]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowTerminal((v) => !v)}
              className={`px-3.5 py-2.5 border text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                showTerminal
                  ? "border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--accent-text)]"
                  : "border-[var(--ln2)] bg-[var(--sf1)] text-[var(--tx2)] hover:text-[var(--tx)]"
              }`}
            >
              {showTerminal ? "Showing Closed" : "Include Closed"}
            </button>

            {/* Agenda / Calendar Switcher */}
            <div className="inline-flex border border-[var(--ln2)] bg-[var(--sf1)] p-0.5">
              <button
                type="button"
                onClick={() => setView("agenda")}
                className={`px-3.5 py-2 text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                  view === "agenda"
                    ? "bg-[var(--tx)] text-[var(--bg)]"
                    : "text-[var(--tx2)] hover:text-[var(--tx)]"
                }`}
              >
                Agenda
              </button>
              <button
                type="button"
                onClick={() => setView("calendar")}
                className={`px-3.5 py-2 text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                  view === "calendar"
                    ? "bg-[var(--tx)] text-[var(--bg)]"
                    : "text-[var(--tx2)] hover:text-[var(--tx)]"
                }`}
              >
                Calendar
              </button>
            </div>
          </div>
        </div>

        {/* 4-Column Chamfered Urgency Slabs */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {buckets.map((bucket) => (
            <div
              key={bucket.id}
              className="ob-slab p-5 sm:p-6 flex flex-col justify-between min-h-[126px]"
            >
              <span className={`ob-mono text-[11.5px] ${bucket.accent}`}>
                {bucket.title}
              </span>
              <div className="ob-kpi-num text-[var(--tx)] mt-2">
                {bucket.items.length}
              </div>
              <span className="text-[13px] text-[var(--tx2)] mt-1">
                {bucket.subtitle}
              </span>
            </div>
          ))}
        </div>

        {/* Main View */}
        {view === "agenda" ? (
          filteredWithDeadlines.length === 0 ? (
            <div className="border border-[var(--ln2)] bg-[var(--sf1)] p-10 sm:p-14 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-2 max-w-xl">
                <p className="ob-condensed text-[30px] sm:text-[36px] leading-none text-[var(--tx)]">
                  No deadlines scheduled.
                </p>
                <p className="text-[15.5px] text-[var(--tx2)]">
                  Add a submission deadline, OA due date, or interview date to any job or hackathon entry to track countdowns here.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => openManualModal("job", false)}
                  className="ob-btn"
                >
                  Add Job
                </button>
                <button
                  type="button"
                  onClick={() => openManualModal("hackathon", false)}
                  className="ob-btn ob-btn-ghost"
                >
                  Add Hackathon
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-8">
              {buckets
                .filter((b) => b.items.length > 0)
                .map((bucket) => (
                  <section
                    key={bucket.id}
                    className="border border-[var(--ln2)] bg-[var(--sf1)] overflow-hidden"
                  >
                    <div className="px-6 py-4 border-b border-[var(--ln2)] bg-[var(--sf2)]/60 flex items-center justify-between gap-4">
                      <div className="flex items-baseline gap-3">
                        <h2 className={`ob-condensed text-[22px] leading-none ${bucket.accent}`}>
                          {bucket.title}
                        </h2>
                        <span className="ob-mono text-[11px] text-[var(--tx2)]">
                          {bucket.subtitle}
                        </span>
                      </div>
                      <span className="font-mono text-[13px] font-bold tabular-nums text-[var(--tx)]">
                        {bucket.items.length}
                      </span>
                    </div>

                    <div className="divide-y divide-[var(--ln)]">
                      {bucket.items.map(({ entry, countdown }) => {
                        const statusCol = statuses.find(
                          (s) => s.type === entry.type && s.name === entry.status
                        );
                        const statusStyle = STATUS_COLORS[statusCol?.color ?? "slate"];

                        return (
                          <div
                            key={entry.id}
                            className="ob-row px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                          >
                            <button
                              type="button"
                              onClick={() => openInspectDrawer(entry.id)}
                              className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 min-w-0 flex-1 text-left cursor-pointer"
                            >
                              <span
                                className={`w-28 shrink-0 ob-mono text-[12px] tabular-nums ${
                                  countdown.urgency === "overdue"
                                    ? "text-rose-400"
                                    : countdown.urgency === "urgent"
                                    ? "text-[var(--accent-text)]"
                                    : "text-[var(--tx2)]"
                                }`}
                              >
                                {countdown.shortLabel}
                              </span>

                              <div className="min-w-0 flex-1">
                                <div className="ob-row-title ob-condensed text-[22px] leading-tight text-[var(--tx)] truncate">
                                  {entry.title}
                                </div>
                                <div className="text-[14px] text-[var(--tx2)] truncate mt-0.5">
                                  {entry.organization || "—"}
                                  {entry.platform ? ` / ${entry.platform}` : ""}
                                  {entry.compensation ? ` / ${entry.compensation}` : ""}
                                </div>
                              </div>
                            </button>

                            <div className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-start gap-3 sm:w-auto sm:grid-cols-[8.5rem_10rem_7.5rem] lg:shrink-0">
                              <span
                                title={entry.status}
                                className={`hidden sm:inline-flex h-9 min-w-0 items-center justify-center overflow-hidden text-ellipsis whitespace-nowrap border px-2.5 text-[11.5px] font-bold uppercase tracking-[0.04em] ${statusStyle.badge}`}
                              >
                                {entry.status}
                              </span>

                              <div className="flex min-w-0 flex-col items-center gap-1">
                                <span
                                  className={`inline-flex h-9 w-full items-center justify-center whitespace-nowrap border px-2 text-[11.5px] font-bold ${countdownBadgeClass(
                                    countdown.urgency
                                  )}`}
                                >
                                  {countdown.label}
                                </span>
                                <div className="ob-mono text-[10.5px] text-[var(--tx3)] text-center">
                                  {countdown.formattedDate}
                                </div>
                              </div>

                              {entry.url && (
                                <a
                                  href={entry.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Open link for ${entry.title} in a new tab`}
                                  className="inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap border border-[var(--ln2)] bg-[var(--sf2)] px-2 ob-mono text-[11px] text-[var(--tx)] transition hover:border-[var(--accent)] hover:text-[var(--accent-text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] sm:px-3"
                                >
                                  Open link
                                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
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
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            <div className="xl:col-span-9 border border-[var(--ln2)] bg-[var(--sf1)] overflow-hidden">
              <div className="px-6 py-4 border-b border-[var(--ln2)] flex items-center justify-between gap-4">
                <h2 className="ob-condensed text-[28px] leading-none text-[var(--tx)]">
                  {monthLabel}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={prevMonth}
                    className="px-3.5 py-1.5 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[var(--tx)] hover:border-[var(--accent)] cursor-pointer transition"
                  >
                    Prev
                  </button>
                  <button
                    type="button"
                    onClick={goToday}
                    className="px-3.5 py-1.5 bg-[var(--accent)] text-[var(--on-accent)] ob-mono cursor-pointer transition"
                  >
                    Today
                  </button>
                  <button
                    type="button"
                    onClick={nextMonth}
                    className="px-3.5 py-1.5 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[var(--tx)] hover:border-[var(--accent)] cursor-pointer transition"
                  >
                    Next
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 border-b border-[var(--ln2)] bg-[var(--sf2)]/60">
                {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                  <div
                    key={d}
                    className="py-2.5 text-center ob-mono text-[11px] text-[var(--tx2)]"
                  >
                    {d}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 divide-x divide-y divide-[var(--ln)]">
                {calendarDays.map((cell) => {
                  const dayItems = entriesByDate.get(cell.key) ?? [];
                  const isToday = cell.key === todayKey;
                  const isSelected = cell.key === selectedDay;

                  return (
                    <div
                      key={cell.key}
                      onClick={() => setSelectedDay(cell.key)}
                      className={`min-h-[96px] p-2 cursor-pointer transition ${
                        !cell.inMonth ? "bg-[var(--bg)]/60 opacity-45" : "bg-[var(--sf1)]"
                      } ${
                        isSelected
                          ? "ring-2 ring-inset ring-[var(--accent)] bg-[var(--accent)]/8"
                          : "hover:bg-[var(--sf2)]/50"
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1.5">
                        <span
                          className={`inline-flex items-center justify-center w-7 h-7 font-mono text-[12px] font-bold tabular-nums ${
                            isToday
                              ? "bg-[var(--accent)] text-[var(--on-accent)]"
                              : "text-[var(--tx)]"
                          }`}
                        >
                          {cell.date.getDate()}
                        </span>
                        {dayItems.length > 0 && (
                          <span className="font-mono text-[11px] font-bold text-[var(--accent-text)] tabular-nums">
                            {dayItems.length}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1">
                        {dayItems.slice(0, 2).map((entry) => (
                          <button
                            key={entry.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openInspectDrawer(entry.id);
                            }}
                            className="block w-full text-left px-1.5 py-0.5 text-[11px] font-semibold truncate border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx)] hover:border-[var(--accent)] cursor-pointer transition"
                          >
                            {entry.title}
                          </button>
                        ))}
                        {dayItems.length > 2 && (
                          <div className="ob-mono text-[10px] text-[var(--tx2)] px-1">
                            +{dayItems.length - 2} more
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Selected Day Inspector */}
            <div className="xl:col-span-3 border border-[var(--ln2)] bg-[var(--sf1)] p-6 space-y-4">
              <div className="border-b border-[var(--ln)] pb-3">
                <div className="ob-mono text-[11px] text-[var(--accent-text)]">
                  Selected Date
                </div>
                <div className="ob-condensed text-[22px] text-[var(--tx)] mt-1 leading-tight">
                  {new Date(`${selectedDay}T12:00:00`).toLocaleDateString("en-US", {
                    weekday: "short",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                </div>
              </div>

              {selectedEntries.length === 0 ? (
                <p className="text-[14px] text-[var(--tx2)] py-6 text-center border border-dashed border-[var(--ln2)] bg-[var(--bg)]/50">
                  No deadlines on this day.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {selectedEntries.map((entry) => (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => openInspectDrawer(entry.id)}
                      className="block w-full text-left p-3.5 border border-[var(--ln2)] bg-[var(--bg)] hover:border-[var(--accent)] transition cursor-pointer"
                    >
                      <div className="text-[14px] font-bold text-[var(--tx)] truncate">
                        {entry.title}
                      </div>
                      <div className="text-[12.5px] text-[var(--tx2)] mt-1 truncate">
                        {entry.organization || entry.platform || "—"} · {entry.status}
                      </div>
                    </button>
                  ))}
                  <Link
                    href="/hackathons"
                    className="block pt-2 ob-mono text-[11px] text-[var(--accent-text)] hover:underline"
                  >
                    Open Hackathons
                  </Link>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
