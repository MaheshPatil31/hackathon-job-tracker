"use client";

import React, { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Briefcase,
  CalendarClock,
  Clock,
  ExternalLink,
  Layers,
  Loader2,
  Plus,
  Trophy,
} from "lucide-react";
import {
  countdownBadgeClass,
  getCountdown,
  PRIORITY_STYLES,
  STATUS_COLORS,
} from "@/lib/ui-utils";
import { useTracker } from "./TrackerProvider";

export function OverviewPage() {
  const { entries, statuses, loading, openManualModal } = useTracker();

  const stats = useMemo(() => {
    const terminalSet = new Set(
      statuses.filter((s) => s.is_terminal).map((s) => `${s.type}:${s.name}`)
    );
    const hackathons = entries.filter((e) => e.type === "hackathon");
    const jobs = entries.filter((e) => e.type === "job");
    const active = entries.filter((e) => !terminalSet.has(`${e.type}:${e.status}`));
    const activeHackathons = hackathons.filter(
      (e) => !terminalSet.has(`hackathon:${e.status}`)
    );
    const activeJobs = jobs.filter((e) => !terminalSet.has(`job:${e.status}`));

    const upcoming = entries
      .filter((e) => e.deadline && !terminalSet.has(`${e.type}:${e.status}`))
      .map((e) => ({ entry: e, countdown: getCountdown(e.deadline) }))
      .filter((x) => x.countdown.daysDiff !== null && x.countdown.daysDiff >= -7)
      .sort((a, b) => (a.countdown.daysDiff ?? 999) - (b.countdown.daysDiff ?? 999));

    const dueSoonCount = upcoming.filter(
      (x) => x.countdown.daysDiff !== null && x.countdown.daysDiff <= 7
    ).length;

    const recent = [...entries]
      .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
      .slice(0, 6);

    const jobStages = statuses
      .filter((s) => s.type === "job")
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        ...s,
        count: jobs.filter((e) => e.status === s.name).length,
      }));

    const hackathonStages = statuses
      .filter((s) => s.type === "hackathon")
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        ...s,
        count: hackathons.filter((e) => e.status === s.name).length,
      }));

    return {
      total: entries.length,
      activeCount: active.length,
      hackathonCount: hackathons.length,
      activeHackathonCount: activeHackathons.length,
      jobCount: jobs.length,
      activeJobCount: activeJobs.length,
      dueSoonCount,
      upcoming: upcoming.slice(0, 6),
      recent,
      jobStages,
      hackathonStages,
    };
  }, [entries, statuses]);

  if (loading) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
        <span className="text-xs font-medium">Loading your workspace...</span>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
        {/* Compact Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-100">
              Overview
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Your active hackathons, job applications, and upcoming deadlines at a glance.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/hackathons"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 hover:border-violet-300 dark:hover:border-violet-500/40 transition"
            >
              <Trophy className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
              Hackathons
            </Link>
            <Link
              href="/jobs"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 text-slate-700 dark:text-zinc-200 hover:border-emerald-300 dark:hover:border-emerald-500/40 transition"
            >
              <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Jobs
            </Link>
          </div>
        </div>

        {/* KPI Row */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Active Pipeline
              </span>
              <Layers className="w-4 h-4 text-slate-400 dark:text-zinc-500" />
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mt-1.5 tabular-nums">
              {stats.activeCount}
            </div>
            <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
              {stats.total} total tracked
            </div>
          </div>

          <Link
            href="/deadlines"
            className="group bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 hover:border-amber-300 dark:hover:border-amber-500/40 p-4 shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                Due Within 7 Days
              </span>
              <CalendarClock
                className={`w-4 h-4 ${
                  stats.dueSoonCount > 0
                    ? "text-amber-500"
                    : "text-slate-400 dark:text-zinc-500"
                }`}
              />
            </div>
            <div
              className={`text-2xl font-bold mt-1.5 tabular-nums ${
                stats.dueSoonCount > 0
                  ? "text-amber-600 dark:text-amber-400"
                  : "text-slate-900 dark:text-zinc-100"
              }`}
            >
              {stats.dueSoonCount}
            </div>
            <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition">
              View schedule →
            </div>
          </Link>

          <Link
            href="/hackathons"
            className="group bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 hover:border-violet-300 dark:hover:border-violet-500/40 p-4 shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-violet-700 dark:text-violet-400">
                Hackathons
              </span>
              <Trophy className="w-4 h-4 text-violet-500" />
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mt-1.5 tabular-nums">
              {stats.hackathonCount}
            </div>
            <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
              {stats.activeHackathonCount} active builds
            </div>
          </Link>

          <Link
            href="/jobs"
            className="group bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 hover:border-emerald-300 dark:hover:border-emerald-500/40 p-4 shadow-2xs transition"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Jobs
              </span>
              <Briefcase className="w-4 h-4 text-emerald-500" />
            </div>
            <div className="text-2xl font-bold text-slate-900 dark:text-zinc-100 mt-1.5 tabular-nums">
              {stats.jobCount}
            </div>
            <div className="text-[11px] text-slate-400 dark:text-zinc-500 mt-0.5">
              {stats.activeJobCount} active applications
            </div>
          </Link>
        </section>

        {/* Main 2-Column Dashboard Grid */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Upcoming Deadlines */}
          <div className="lg:col-span-7 bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-4 sm:p-5 shadow-2xs flex flex-col">
            <div className="flex items-center justify-between mb-3.5">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                  Upcoming Deadlines
                </h2>
              </div>
              <Link
                href="/deadlines"
                className="inline-flex items-center gap-1 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                Full schedule
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            {stats.upcoming.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center py-8 px-4 text-center rounded-xl bg-slate-50/80 dark:bg-zinc-900/50 border border-dashed border-slate-200 dark:border-zinc-800">
                <p className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                  No upcoming deadlines yet
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 max-w-xs">
                  Paste any hackathon or job URL in the top bar—deadlines and countdowns appear here automatically.
                </p>
                <button
                  type="button"
                  onClick={() => openManualModal("job", false)}
                  className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Add Entry
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {stats.upcoming.map(({ entry, countdown }) => (
                  <Link
                    key={entry.id}
                    href={`/entries/${entry.id}`}
                    className="group p-3 rounded-xl border border-slate-200/80 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        {entry.type === "hackathon" ? (
                          <Trophy className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400 shrink-0" />
                        ) : (
                          <Briefcase className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate transition">
                          {entry.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                        {entry.organization || entry.platform || "—"} · {entry.status}
                      </div>
                    </div>
                    <div className="flex flex-col items-end shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${countdownBadgeClass(
                          countdown.urgency
                        )}`}
                      >
                        {countdown.shortLabel}
                      </span>
                      <span className="text-[10px] text-slate-400 dark:text-zinc-500 mt-0.5">
                        {countdown.formattedDate}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Pipeline Breakdown */}
          <div className="lg:col-span-5 bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-4 sm:p-5 shadow-2xs space-y-5">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Pipeline Breakdown
            </h2>

            {/* Jobs Pipeline */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Link
                  href="/jobs"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  Jobs ({stats.jobCount})
                </Link>
                <Link
                  href="/jobs"
                  className="text-[11px] text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-300"
                >
                  Open board →
                </Link>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden flex">
                {stats.jobCount > 0 &&
                  stats.jobStages
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <div
                        key={s.id}
                        style={{ width: `${(s.count / stats.jobCount) * 100}%` }}
                        className={`${STATUS_COLORS[s.color].bar} h-full`}
                        title={`${s.name}: ${s.count}`}
                      />
                    ))}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {stats.jobStages.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-zinc-400"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${STATUS_COLORS[s.color].dot}`} />
                    {s.name}
                    <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                      {s.count}
                    </span>
                  </span>
                ))}
              </div>
            </div>

            <div className="border-t border-slate-100 dark:border-zinc-800/80" />

            {/* Hackathons Pipeline */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Link
                  href="/hackathons"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-700 dark:text-violet-400 hover:underline"
                >
                  <Trophy className="w-3.5 h-3.5" />
                  Hackathons ({stats.hackathonCount})
                </Link>
                <Link
                  href="/hackathons"
                  className="text-[11px] text-slate-400 hover:text-slate-700 dark:text-zinc-500 dark:hover:text-zinc-300"
                >
                  Open board →
                </Link>
              </div>
              <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-zinc-800 overflow-hidden flex">
                {stats.hackathonCount > 0 &&
                  stats.hackathonStages
                    .filter((s) => s.count > 0)
                    .map((s) => (
                      <div
                        key={s.id}
                        style={{ width: `${(s.count / stats.hackathonCount) * 100}%` }}
                        className={`${STATUS_COLORS[s.color].bar} h-full`}
                        title={`${s.name}: ${s.count}`}
                      />
                    ))}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1">
                {stats.hackathonStages.map((s) => (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1 text-[11px] text-slate-600 dark:text-zinc-400"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${STATUS_COLORS[s.color].dot}`} />
                    {s.name}
                    <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                      {s.count}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Recently Updated Entries */}
        <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 shadow-2xs overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800/80 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
              Recently Updated
            </h2>
            <span className="text-[11px] text-slate-400 dark:text-zinc-500">
              Click any item to view details &amp; notes
            </span>
          </div>

          {stats.recent.length === 0 ? (
            <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-zinc-400">
              No entries yet. Paste a Devpost, Devfolio, Unstop, Greenhouse, or Lever link in the top bar to get started.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-zinc-800/80">
              {stats.recent.map((entry) => {
                const statusCol = statuses.find(
                  (s) => s.type === entry.type && s.name === entry.status
                );
                const statusStyle = STATUS_COLORS[statusCol?.color ?? "slate"];
                const priorityStyle = PRIORITY_STYLES[entry.priority];
                const countdown = getCountdown(entry.deadline);

                return (
                  <div
                    key={entry.id}
                    className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/80 dark:hover:bg-zinc-900/60 transition"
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
                        <div className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate transition">
                          {entry.title}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                          {entry.organization || "—"}
                          {entry.platform ? ` · ${entry.platform}` : ""}
                          {entry.compensation ? ` · ${entry.compensation}` : ""}
                        </div>
                      </div>
                    </Link>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${statusStyle.badge}`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${statusStyle.dot}`} />
                        {entry.status}
                      </span>

                      {entry.deadline && (
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${countdownBadgeClass(
                            countdown.urgency
                          )}`}
                        >
                          {countdown.shortLabel}
                        </span>
                      )}

                      <span
                        className={`hidden md:inline-flex w-2 h-2 rounded-full ${priorityStyle.dot}`}
                        title={`${priorityStyle.label} priority`}
                      />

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
          )}
        </section>
      </div>
    </div>
  );
}
