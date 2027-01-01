"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { Archive, ArchiveRestore } from "lucide-react";
import type { ExtractedPayload } from "@/lib/types";
import {
  getCountdown,
  getWaitingInfo,
  isEntryArchived,
  STATUS_COLORS,
} from "@/lib/ui-utils";
import { useTracker } from "./TrackerProvider";

type IndexFilter = "all" | "due" | "hackathon" | "job" | "archived";

export function OverviewPage() {
  const {
    entries,
    statuses,
    loading,
    openExtractPreview,
    openManualModal,
    openInspectDrawer,
    toggleArchiveEntry,
  } = useTracker();

  const [filter, setFilter] = useState<IndexFilter>("all");
  const [pasteUrl, setPasteUrl] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");
  const [baseNow] = useState(() => Date.now());

  const handleQuickExtract = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteUrl.trim()) return;
    setExtractError("");
    setExtracting(true);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: pasteUrl.trim() }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Could not extract details from that link.");
      }
      openExtractPreview(json.extracted as ExtractedPayload);
      setPasteUrl("");
    } catch (err) {
      setExtractError(err instanceof Error ? err.message : "Extraction failed");
    } finally {
      setExtracting(false);
    }
  };

  const stats = useMemo(() => {
    const activeEntries = entries.filter((e) => !isEntryArchived(e, statuses));
    const archivedEntries = entries.filter((e) => isEntryArchived(e, statuses));

    const activeHackathons = activeEntries.filter((e) => e.type === "hackathon");
    const archivedHackathonsCount = archivedEntries.filter((e) => e.type === "hackathon").length;
    const activeJobs = activeEntries.filter((e) => e.type === "job");
    const archivedJobsCount = archivedEntries.filter((e) => e.type === "job").length;

    const selectedOrLiveHackathons = activeHackathons.filter((e) =>
      ["Selected", "In Hackathon"].includes(e.status)
    ).length;
    const hackathonWins = activeHackathons.filter((e) => e.status === "Won").length;

    const jobsWaiting = activeJobs.filter((e) => e.status === "Applied").length;
    const jobsOa = activeJobs.filter((e) => e.status === "Assessment / OA").length;
    const jobsInterview = activeJobs.filter((e) => e.status === "Interview").length;
    const jobsOffer = activeJobs.filter((e) => e.status === "Offer Letter").length;

    const upcoming = activeEntries
      .filter((e) => Boolean(e.deadline))
      .map((e) => ({ entry: e, countdown: getCountdown(e.deadline) }))
      .filter((x) => x.countdown.daysDiff !== null && x.countdown.daysDiff >= -7)
      .sort((a, b) => (a.countdown.daysDiff ?? 999) - (b.countdown.daysDiff ?? 999));

    const dueSoonCount = upcoming.filter(
      (x) => x.countdown.daysDiff !== null && x.countdown.daysDiff <= 7
    ).length;

    const next7Days = Array.from({ length: 7 }, (_, idx) => {
      const d = new Date(baseNow + idx * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const dayLabel = d.toLocaleDateString("en-US", { weekday: "short" });
      const count = upcoming.filter((u) => u.countdown.daysDiff === idx).length;
      return { idx, iso, dayLabel, count };
    });

    const jobStages = statuses
      .filter((s) => s.type === "job" && !s.auto_archive)
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        ...s,
        count: activeJobs.filter((e) => e.status === s.name).length,
      }));

    const hackathonStages = statuses
      .filter((s) => s.type === "hackathon" && !s.auto_archive)
      .sort((a, b) => a.position - b.position)
      .map((s) => ({
        ...s,
        count: activeHackathons.filter((e) => e.status === s.name).length,
      }));

    const sortedActiveByRecent = [...activeEntries].sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at)
    );
    const sortedArchivedByRecent = [...archivedEntries].sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at)
    );

    return {
      activeCount: activeEntries.length,
      archivedCount: archivedEntries.length,
      activeHackathonCount: activeHackathons.length,
      archivedHackathonsCount,
      selectedOrLiveHackathons,
      hackathonWins,
      activeJobCount: activeJobs.length,
      archivedJobsCount,
      jobsWaiting,
      jobsOa,
      jobsInterview,
      jobsOffer,
      momentumCount: jobsOa + jobsInterview + jobsOffer + hackathonWins,
      dueSoonCount,
      upcoming,
      next7Days,
      jobStages,
      hackathonStages,
      sortedActiveByRecent,
      sortedArchivedByRecent,
    };
  }, [entries, statuses, baseNow]);

  const filteredList = useMemo(() => {
    if (filter === "due") return stats.upcoming.map((u) => u.entry);
    if (filter === "hackathon") {
      return stats.sortedActiveByRecent.filter((e) => e.type === "hackathon");
    }
    if (filter === "job") {
      return stats.sortedActiveByRecent.filter((e) => e.type === "job");
    }
    if (filter === "archived") return stats.sortedArchivedByRecent;
    return stats.sortedActiveByRecent;
  }, [filter, stats.upcoming, stats.sortedActiveByRecent, stats.sortedArchivedByRecent]);

  const dateTag = useMemo(
    () =>
      new Date(baseNow).toLocaleDateString("en-US", {
        weekday: "short",
        month: "short",
        day: "numeric",
      }),
    [baseNow]
  );

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[var(--bg)]">
        <span className="ob-mono text-[var(--accent-text)]">Loading TrackForge...</span>
      </div>
    );
  }

  const maxDayCount = Math.max(1, ...stats.next7Days.map((d) => d.count));

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg)]">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10 py-8 sm:py-10 space-y-10">
        {/* Compact Obsidian Command Header + Inline URL Extractor */}
        <section className="ob-sh pb-8 border-b border-[var(--ln2)] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 ob-mono text-[var(--accent-text)] tabular-nums">
              <span className="ob-rec" />
              <span>{stats.activeCount} Active</span>
              <span className="text-[var(--tx3)]">/</span>
              <span className="text-[var(--tx2)]">{stats.archivedCount} Archived</span>
            </div>
            <span className="ob-mono text-[var(--tx2)]">{dateTag}</span>
          </div>

          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div>
              <h1 className="ob-display text-[clamp(44px,6.4vw,88px)] text-[var(--tx)] leading-[0.88]">
                Command{" "}
                <span className="ob-display-wide text-[0.75em] text-[var(--tx2)]">
                  Overview
                </span>
              </h1>
              <p className="mt-3 text-[15px] sm:text-[16px] text-[var(--tx2)] max-w-2xl">
                Paste any hackathon or job link to auto-extract deadlines, stages, compensation, and notes into local SQLite.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => openManualModal("job", false)}
                className="ob-btn !min-h-10 !h-10 !px-4 !text-[12.5px]"
              >
                Add Job
              </button>
              <button
                type="button"
                onClick={() => openManualModal("hackathon", false)}
                className="ob-btn ob-btn-ghost !min-h-10 !h-10 !px-4 !text-[12.5px]"
              >
                Add Hackathon
              </button>
            </div>
          </div>

          <form
            onSubmit={handleQuickExtract}
            className="flex flex-col sm:flex-row gap-2.5 max-w-3xl"
          >
            <input
              type="text"
              value={pasteUrl}
              onChange={(e) => {
                setPasteUrl(e.target.value);
                if (extractError) setExtractError("");
              }}
              placeholder="Paste a Devpost, Devfolio, Unstop, Greenhouse, Lever, or Ashby URL..."
              className="flex-1 min-w-0 h-11 bg-[var(--sf1)] border border-[var(--ln2)] px-4 text-[14.5px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={extracting || !pasteUrl.trim()}
              className="ob-btn !min-h-11 !h-11 shrink-0"
            >
              {extracting ? "Extracting..." : "Extract"}
            </button>
          </form>

          {extractError && (
            <p className="text-[13.5px] text-rose-400 font-medium">{extractError}</p>
          )}
        </section>

        {/* 4-Column Domain-Aware Chamfered KPI Slabs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Link
            href="/hackathons"
            className="ob-slab p-5 sm:p-6 flex flex-col justify-between min-h-[144px]"
          >
            <span className="ob-mono text-[11px] text-[var(--tx2)]">Active Hackathons</span>
            <div className="ob-kpi-num text-[var(--tx)] mt-3">
              {stats.activeHackathonCount}
            </div>
            <span className="text-[13px] text-[var(--tx2)] mt-1.5 tabular-nums">
              {stats.selectedOrLiveHackathons > 0
                ? `${stats.selectedOrLiveHackathons} selected / live`
                : `${stats.hackathonWins} won · ${stats.archivedHackathonsCount} archived`}
            </span>
          </Link>

          <Link
            href="/deadlines"
            className="ob-slab p-5 sm:p-6 flex flex-col justify-between min-h-[144px]"
          >
            <span className="ob-mono text-[11px] text-[var(--accent-text)]">Due in 7 Days</span>
            <div
              className={`ob-kpi-num mt-3 ${
                stats.dueSoonCount > 0 ? "text-[var(--accent-text)]" : "text-[var(--tx)]"
              }`}
            >
              {stats.dueSoonCount}
            </div>
            <span className="text-[13px] text-[var(--tx2)] mt-1.5">
              Active dated deadlines
            </span>
          </Link>

          <Link
            href="/jobs"
            className="ob-slab p-5 sm:p-6 flex flex-col justify-between min-h-[144px]"
          >
            <span className="ob-mono text-[11px] text-[var(--tx2)]">Active Jobs</span>
            <div className="ob-kpi-num text-[var(--tx)] mt-3">
              {stats.activeJobCount}
            </div>
            <span className="text-[13px] text-[var(--tx2)] mt-1.5 tabular-nums">
              {stats.jobsWaiting} awaiting reply · {stats.archivedJobsCount} archived
            </span>
          </Link>

          <Link
            href="/jobs"
            className="ob-slab p-5 sm:p-6 flex flex-col justify-between min-h-[144px]"
          >
            <span className="ob-mono text-[11px] text-emerald-700 dark:text-emerald-400">Active Momentum</span>
            <div className="ob-kpi-num text-[var(--accent-text)] mt-3">
              {stats.momentumCount}
            </div>
            <span className="text-[13px] text-[var(--tx2)] mt-1.5 tabular-nums">
              {stats.jobsOa} OA · {stats.jobsInterview} Int · {stats.jobsOffer} Offer · {stats.hackathonWins} Won
            </span>
          </Link>
        </section>

        {/* Active Pipeline Index (Archived items excluded from active tabs) */}
        <section className="space-y-5">
          <div className="pb-5 border-b border-[var(--ln2)] flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            <div>
              <h2 className="ob-condensed text-[30px] sm:text-[38px] leading-none text-[var(--tx)]">
                {filter === "archived" ? "Archived Entries" : "Active Pipeline"}
              </h2>
              <p className="text-[13.5px] text-[var(--tx2)] mt-1.5">
                {filter === "archived"
                  ? "Closed, rejected, and archived items preserved safely in your database."
                  : "Only active opportunities appear here. Archived and rejected entries stay tucked in Archive."}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  { id: "all", label: "All Active", count: stats.activeCount },
                  { id: "hackathon", label: "Hackathons", count: stats.activeHackathonCount },
                  { id: "job", label: "Jobs", count: stats.activeJobCount },
                  { id: "due", label: "Due Soon", count: stats.dueSoonCount },
                  { id: "archived", label: "Archived", count: stats.archivedCount },
                ] as Array<{ id: IndexFilter; label: string; count: number }>
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    className={`px-3.5 py-2 text-[12px] font-bold uppercase tracking-[0.05em] border transition cursor-pointer inline-flex items-center gap-2 whitespace-nowrap ${
                      active
                        ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                        : "bg-[var(--sf1)] text-[var(--tx2)] border-[var(--ln2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono text-[11px] tabular-nums opacity-80">
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {filteredList.length === 0 ? (
            <div className="py-12 px-6 border border-[var(--ln2)] bg-[var(--sf1)] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
              <div className="space-y-1.5 max-w-xl">
                <p className="ob-condensed text-[26px] leading-tight text-[var(--tx)]">
                  {filter === "archived"
                    ? "No archived entries yet."
                    : filter === "due"
                    ? "No upcoming deadlines in the next window."
                    : "No active applications in this view."}
                </p>
                <p className="text-[14.5px] text-[var(--tx2)]">
                  {filter === "archived"
                    ? "Rejected jobs and completed hackathons you archive will show up here."
                    : "Paste a link above or add a hackathon or job entry manually."}
                </p>
              </div>
              {filter !== "archived" && (
                <div className="flex flex-wrap gap-2.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openManualModal("job", false)}
                    className="ob-btn !min-h-10 !h-10"
                  >
                    Add Job
                  </button>
                  <button
                    type="button"
                    onClick={() => openManualModal("hackathon", false)}
                    className="ob-btn ob-btn-ghost !min-h-10 !h-10"
                  >
                    Add Hackathon
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="border border-[var(--ln2)] bg-[var(--sf1)] divide-y divide-[var(--ln)]">
              {filteredList.slice(0, 14).map((entry) => {
                const isJob = entry.type === "job";
                const countdown = getCountdown(entry.deadline);
                const waiting = getWaitingInfo(entry.applied_at, entry.created_at);
                const statusCol = statuses.find(
                  (s) => s.type === entry.type && s.name === entry.status
                );
                const statusStyle = STATUS_COLORS[statusCol?.color ?? "slate"];

                // Domain-aware left rail: Jobs show waiting time (or OA/Int date if set); Hackathons show deadline countdown
                let leftLabel = "—";
                let leftAccent = false;
                if (isJob) {
                  if (entry.deadline) {
                    leftLabel = `OA ${countdown.shortLabel}`;
                    leftAccent =
                      countdown.urgency === "urgent" || countdown.urgency === "overdue";
                  } else {
                    leftLabel = waiting.shortLabel;
                  }
                } else if (entry.deadline) {
                  leftLabel = countdown.shortLabel;
                  leftAccent =
                    countdown.urgency === "urgent" || countdown.urgency === "overdue";
                } else if (entry.event_start) {
                  leftLabel = entry.event_start.slice(5);
                }

                return (
                  <div
                    key={entry.id}
                    className="ob-row px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <button
                      type="button"
                      onClick={() => openInspectDrawer(entry.id)}
                      className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span
                        className={`w-28 shrink-0 ob-mono text-[11.5px] tabular-nums ${
                          leftAccent ? "text-[var(--accent-text)]" : "text-[var(--tx2)]"
                        }`}
                      >
                        {leftLabel}
                      </span>

                      <div className="min-w-0 flex-1">
                        <div className="ob-row-title ob-condensed text-[21px] sm:text-[24px] leading-[1.1] text-[var(--tx)] truncate">
                          {entry.title}
                        </div>
                        <div className="text-[13.5px] text-[var(--tx2)] truncate mt-0.5">
                          {entry.organization || "—"}
                          {entry.platform ? `  /  ${entry.platform}` : ""}
                          {entry.compensation ? `  /  ${entry.compensation}` : ""}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="ob-mono text-[10.5px] text-[var(--tx3)] hidden md:inline">
                        {entry.type}
                      </span>
                      <span
                        className={`px-2.5 py-1 border text-[11.5px] font-bold uppercase tracking-[0.04em] whitespace-nowrap ${statusStyle.badge}`}
                      >
                        {entry.status}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleArchiveEntry(entry.id, !entry.is_archived)}
                        title={entry.is_archived ? "Restore to active" : "Archive entry"}
                        aria-label={
                          entry.is_archived
                            ? `Restore ${entry.title}`
                            : `Archive ${entry.title}`
                        }
                        className="w-8 h-8 inline-flex items-center justify-center border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] transition cursor-pointer"
                      >
                        {entry.is_archived ? (
                          <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3-Column Bottom Breakdown: 7-Day Schedule, Jobs Funnel, Hackathons Funnel */}
        <section className="grid grid-cols-1 lg:grid-cols-3 gap-6 pb-4">
          {/* 7-Day Cadence */}
          <div className="bg-[var(--sf1)] border border-[var(--ln2)] p-6 space-y-5">
            <div className="flex items-baseline justify-between border-b border-[var(--ln)] pb-3">
              <h3 className="ob-condensed text-[22px] text-[var(--tx)]">
                7-Day Schedule
              </h3>
              <Link
                href="/deadlines"
                className="ob-mono text-[11px] text-[var(--accent-text)] hover:underline"
              >
                Deadlines
              </Link>
            </div>
            <div className="grid grid-cols-7 gap-2.5 items-end h-36 pt-2">
              {stats.next7Days.map((day) => {
                const pct =
                  day.count > 0
                    ? Math.max(20, Math.round((day.count / maxDayCount) * 100))
                    : 8;
                return (
                  <div
                    key={day.iso}
                    title={`${day.dayLabel}: ${day.count} deadline(s)`}
                    className="flex flex-col items-center justify-end h-full gap-2"
                  >
                    <span className="font-mono text-[11px] text-[var(--tx2)] tabular-nums">
                      {day.count > 0 ? day.count : ""}
                    </span>
                    <div className="w-full flex-1 flex items-end justify-center">
                      <div
                        className={`w-full max-w-[26px] transition-[height,background-color] duration-300 ${
                          day.count > 0 ? "bg-[var(--accent)]" : "bg-[var(--sf2)]"
                        }`}
                        style={{ height: `${pct}%` }}
                      />
                    </div>
                    <span className="ob-mono text-[10.5px] text-[var(--tx2)]">
                      {day.dayLabel.slice(0, 2)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Jobs Funnel */}
          <div className="bg-[var(--sf1)] border border-[var(--ln2)] p-6 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[var(--ln)] pb-3">
              <h3 className="ob-condensed text-[22px] text-[var(--tx)]">
                Jobs Stages
              </h3>
              <Link
                href="/jobs"
                className="ob-mono text-[11px] text-[var(--accent-text)] hover:underline"
              >
                Open Jobs
              </Link>
            </div>
            <div className="h-2 w-full bg-[var(--sf2)] flex overflow-hidden">
              {stats.activeJobCount > 0 &&
                stats.jobStages
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <div
                      key={s.id}
                      style={{
                        width: `${(s.count / stats.activeJobCount) * 100}%`,
                      }}
                      className={`h-full ${STATUS_COLORS[s.color].bar}`}
                    />
                  ))}
            </div>
            <div className="divide-y divide-[var(--ln)]">
              {stats.jobStages.map((s) => (
                <div
                  key={s.id}
                  className="py-2 flex items-center justify-between text-[14px]"
                >
                  <span className="inline-flex items-center gap-2 text-[var(--tx2)]">
                    <span className={`w-2 h-2 rounded-full ${STATUS_COLORS[s.color].dot}`} />
                    {s.name}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--tx)]">
                    {s.count}
                  </span>
                </div>
              ))}
              {stats.archivedJobsCount > 0 && (
                <div className="pt-2.5 flex items-center justify-between text-[12.5px] text-[var(--tx3)]">
                  <span>Archived / Rejected</span>
                  <span className="font-mono tabular-nums">{stats.archivedJobsCount}</span>
                </div>
              )}
            </div>
          </div>

          {/* Hackathons Funnel */}
          <div className="bg-[var(--sf1)] border border-[var(--ln2)] p-6 space-y-4">
            <div className="flex items-baseline justify-between border-b border-[var(--ln)] pb-3">
              <h3 className="ob-condensed text-[22px] text-[var(--tx)]">
                Hackathon Stages
              </h3>
              <Link
                href="/hackathons"
                className="ob-mono text-[11px] text-[var(--accent-text)] hover:underline"
              >
                Open Hackathons
              </Link>
            </div>
            <div className="h-2 w-full bg-[var(--sf2)] flex overflow-hidden">
              {stats.activeHackathonCount > 0 &&
                stats.hackathonStages
                  .filter((s) => s.count > 0)
                  .map((s) => (
                    <div
                      key={s.id}
                      style={{
                        width: `${(s.count / stats.activeHackathonCount) * 100}%`,
                      }}
                      className={`h-full ${STATUS_COLORS[s.color].bar}`}
                    />
                  ))}
            </div>
            <div className="divide-y divide-[var(--ln)]">
              {stats.hackathonStages.map((s) => (
                <div
                  key={s.id}
                  className="py-2 flex items-center justify-between text-[14px]"
                >
                  <span className="inline-flex items-center gap-2 text-[var(--tx2)]">
                    <span className={`w-2 h-2 rounded-full ${STATUS_COLORS[s.color].dot}`} />
                    {s.name}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-[var(--tx)]">
                    {s.count}
                  </span>
                </div>
              ))}
              {stats.archivedHackathonsCount > 0 && (
                <div className="pt-2.5 flex items-center justify-between text-[12.5px] text-[var(--tx3)]">
                  <span>Archived / Closed</span>
                  <span className="font-mono tabular-nums">{stats.archivedHackathonsCount}</span>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
