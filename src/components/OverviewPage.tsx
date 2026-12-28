"use client";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { ExtractedPayload } from "@/lib/types";
import { getCountdown } from "@/lib/ui-utils";
import { ObsidianPolyhedron } from "./ObsidianPolyhedron";
import { useTracker } from "./TrackerProvider";

type IndexFilter = "all" | "due" | "hackathon" | "job";

const MARQUEE_PLATFORMS = [
  "DEVPOST",
  "DEVFOLIO",
  "UNSTOP",
  "GREENHOUSE",
  "LEVER",
  "ASHBY",
  "LINKEDIN",
  "LOCAL SQLITE",
];

export function OverviewPage() {
  const {
    entries,
    statuses,
    loading,
    openExtractPreview,
    openManualModal,
    openInspectDrawer,
  } = useTracker();

  const [filter, setFilter] = useState<IndexFilter>("all");
  const [pasteUrl, setPasteUrl] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extractError, setExtractError] = useState("");
  const [baseNow] = useState(() => Date.now());
  const [scrollY, setScrollY] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [spotlight, setSpotlight] = useState({ mx: 74, my: 38 });
  const scrollRef = useRef<HTMLDivElement>(null);

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const max = el.scrollHeight - el.clientHeight;
    setScrollY(el.scrollTop);
    setScrollProgress(max > 0 ? Math.min(1, Math.max(0, el.scrollTop / max)) : 0);
  };

  const handleHeroMove = (e: React.MouseEvent<HTMLElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
    const my = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
    setSpotlight({ mx, my });
  };

  const handleHeroExtract = async (e: React.FormEvent) => {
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
    const terminalSet = new Set(
      statuses.filter((s) => s.is_terminal).map((s) => `${s.type}:${s.name}`)
    );
    const hackathons = entries.filter((e) => e.type === "hackathon");
    const jobs = entries.filter((e) => e.type === "job");
    const active = entries.filter((e) => !terminalSet.has(`${e.type}:${e.status}`));
    const closedCount = entries.length - active.length;
    const closedPct = entries.length > 0 ? Math.round((closedCount / entries.length) * 100) : 0;

    const upcoming = entries
      .filter((e) => e.deadline && !terminalSet.has(`${e.type}:${e.status}`))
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

    const sortedByRecent = [...entries].sort((a, b) =>
      b.updated_at.localeCompare(a.updated_at)
    );

    return {
      total: entries.length,
      activeCount: active.length,
      closedCount,
      closedPct,
      hackathonCount: hackathons.length,
      activeHackathonCount: hackathons.filter(
        (e) => !terminalSet.has(`hackathon:${e.status}`)
      ).length,
      jobCount: jobs.length,
      activeJobCount: jobs.filter((e) => !terminalSet.has(`job:${e.status}`)).length,
      dueSoonCount,
      upcoming,
      next7Days,
      jobStages,
      hackathonStages,
      sortedByRecent,
    };
  }, [entries, statuses, baseNow]);

  const filteredList = useMemo(() => {
    if (filter === "due") return stats.upcoming.map((u) => u.entry);
    if (filter === "hackathon") return stats.sortedByRecent.filter((e) => e.type === "hackathon");
    if (filter === "job") return stats.sortedByRecent.filter((e) => e.type === "job");
    return stats.sortedByRecent;
  }, [filter, stats.upcoming, stats.sortedByRecent]);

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
  const parallaxText = Math.max(-scrollY * 0.14, -70);
  const heroOpacity = Math.max(0.25, 1 - scrollY / 640);
  const parallaxObj = Math.min(scrollY * 0.18, 80);

  return (
    <div
      ref={scrollRef}
      onScroll={handleScroll}
      className="flex-1 overflow-y-auto relative bg-[var(--bg)]"
    >
      {/* Top Scroll Progress Bar */}
      <div className="fixed top-0 left-0 right-0 h-[2px] z-[60] pointer-events-none">
        <div
          className="h-full origin-left bg-[var(--accent)]"
          style={{ transform: `scaleX(${scrollProgress})` }}
        />
      </div>

      {/* =================================================
          FULL-BLEED OBSIDIAN HERO STAGE WITH 3D OBJECT
          ================================================= */}
      <section
        onMouseMove={handleHeroMove}
        style={
          {
            "--mx": `${spotlight.mx}%`,
            "--my": `${spotlight.my}%`,
          } as React.CSSProperties
        }
        className="relative min-h-[70vh] flex flex-col justify-between pt-28 pb-12 px-6 sm:px-10 lg:px-14 overflow-hidden"
      >
        {/* Cursor-reactive spotlight */}
        <div className="ob-spotlight" />

        {/* Rotating 3D Wireframe Polyhedron Canvas */}
        <div
          style={{ transform: `translate3d(0, ${parallaxObj}px, 0)` }}
          className="pointer-events-none absolute right-[2%] lg:right-[4%] top-[10%] w-[52vw] sm:w-[44vw] lg:w-[40vw] max-w-[560px] aspect-square opacity-80"
        >
          <ObsidianPolyhedron className="w-full h-full" />
        </div>

        {/* Top Meta Rail */}
        <div className="relative z-10 flex items-center justify-between max-w-[1440px] w-full mx-auto">
          <div className="flex items-center gap-2.5 ob-mono text-[var(--tx2)]">
            <span className="ob-rec" />
            <span>{stats.activeCount} Active</span>
            <span className="text-[var(--tx3)]">/</span>
            <span>{stats.dueSoonCount} Due Soon</span>
          </div>
          <span className="ob-mono text-[var(--tx2)]">{dateTag}</span>
        </div>

        {/* Monumental Hero Headline + Inline URL Extractor */}
        <div
          style={{ transform: `translate3d(0, ${parallaxText}px, 0)`, opacity: heroOpacity }}
          className="relative z-10 max-w-[1440px] w-full mx-auto my-auto pt-8 pb-8"
        >
          <h1 className="ob-display text-[clamp(54px,8.6vw,138px)] text-[var(--tx)] max-w-[13ch]">
            Track every{" "}
            <span className="ob-mark">offer</span>{" "}
            <span className="ob-display-wide text-[0.78em] font-light text-[var(--tx2)]">&amp;</span>{" "}
            build.
          </h1>

          <p className="mt-6 text-[17px] sm:text-[20px] leading-[1.45] text-[var(--tx2)] max-w-2xl font-normal">
            Paste any hackathon or job application link to extract deadlines, status, compensation, and notes straight to local SQLite.
          </p>

          {/* Inline Bold URL Extractor */}
          <form
            onSubmit={handleHeroExtract}
            className="mt-8 flex flex-col sm:flex-row gap-3 max-w-3xl"
          >
            <input
              type="text"
              value={pasteUrl}
              onChange={(e) => {
                setPasteUrl(e.target.value);
                if (extractError) setExtractError("");
              }}
              placeholder="Paste hackathon or job URL..."
              className="flex-1 min-w-0 h-12 sm:h-[52px] bg-[var(--sf1)]/90 backdrop-blur-sm border border-[var(--ln2)] px-4 text-[15px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
            />
            <button
              type="submit"
              disabled={extracting || !pasteUrl.trim()}
              className="ob-btn h-12 sm:h-[52px] shrink-0"
            >
              {extracting ? "Extracting..." : "Extract"}
            </button>
            <button
              type="button"
              onClick={() => openManualModal("job", false)}
              className="ob-btn ob-btn-ghost h-12 sm:h-[52px] shrink-0"
            >
              Add Manual
            </button>
          </form>

          {extractError && (
            <p className="mt-3 text-[14px] text-rose-400 font-medium">{extractError}</p>
          )}
        </div>

        {/* Scroll Cue */}
        <div className="relative z-10 max-w-[1440px] w-full mx-auto flex items-center justify-between pt-4 border-t border-[var(--ln)]">
          <span className="ob-mono text-[var(--tx2)]">
            {stats.total} Total Tracked
          </span>
          <span className="ob-mono text-[var(--tx2)]">
            Scroll to Inspect Pipeline
          </span>
        </div>
      </section>

      {/* Seamless Marquee Strip */}
      <div className="overflow-hidden border-y border-[var(--ln)] py-3.5 bg-[var(--sf1)]">
        <div className="ob-marquee-track gap-12 pr-12">
          {[...MARQUEE_PLATFORMS, ...MARQUEE_PLATFORMS].map((name, i) => (
            <span
              key={`${name}-${i}`}
              className="ob-mono text-[12px] tracking-[0.18em] text-[var(--tx2)] flex items-center gap-12 whitespace-nowrap"
            >
              <span>{name}</span>
              <span className="w-1.5 h-1.5 bg-[var(--accent)] rotate-45 inline-block" />
            </span>
          ))}
        </div>
      </div>

      {/* =================================================
          GLOWING ACID-LIME TOP-RIM STACKED SHEET
          ================================================= */}
      <section className="ob-sheet mt-6 pt-12 sm:pt-16 pb-20 px-6 sm:px-10 lg:px-14">
        <div className="relative z-10 max-w-[1440px] mx-auto space-y-14">
          {/* 4-Column Chamfered Volcanic-Glass KPI Slabs */}
          <div className="ob-rv grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
            <div className="ob-slab p-6 sm:p-7 flex flex-col justify-between min-h-[164px]">
              <span className="ob-mono text-[var(--tx2)]">Active Pipeline</span>
              <div className="ob-kpi-num text-[var(--accent-text)] mt-4">
                {stats.activeCount}
              </div>
              <span className="text-[14px] text-[var(--tx2)] mt-2 tabular-nums">
                {stats.closedCount} closed ({stats.closedPct}%)
              </span>
            </div>

            <Link
              href="/deadlines"
              className="ob-slab p-6 sm:p-7 flex flex-col justify-between min-h-[164px]"
            >
              <span className="ob-mono text-[var(--tx2)]">Due in 7 Days</span>
              <div
                className={`ob-kpi-num mt-4 ${
                  stats.dueSoonCount > 0 ? "text-[var(--accent-text)]" : "text-[var(--tx)]"
                }`}
              >
                {stats.dueSoonCount}
              </div>
              <span className="text-[14px] text-[var(--tx2)] mt-2">
                Open deadline schedule
              </span>
            </Link>

            <Link
              href="/hackathons"
              className="ob-slab p-6 sm:p-7 flex flex-col justify-between min-h-[164px]"
            >
              <span className="ob-mono text-[var(--tx2)]">Hackathons</span>
              <div className="ob-kpi-num text-[var(--tx)] mt-4">
                {stats.hackathonCount}
              </div>
              <span className="text-[14px] text-[var(--tx2)] mt-2 tabular-nums">
                {stats.activeHackathonCount} active builds
              </span>
            </Link>

            <Link
              href="/jobs"
              className="ob-slab p-6 sm:p-7 flex flex-col justify-between min-h-[164px]"
            >
              <span className="ob-mono text-[var(--tx2)]">Jobs</span>
              <div className="ob-kpi-num text-[var(--tx)] mt-4">
                {stats.jobCount}
              </div>
              <span className="text-[14px] text-[var(--tx2)] mt-2 tabular-nums">
                {stats.activeJobCount} active applications
              </span>
            </Link>
          </div>

          {/* Razor-Beam Section Header + Filterable Index */}
          <div className="space-y-6">
            <div className="ob-sh pb-6 border-b border-[var(--ln2)] flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div>
                <h2 className="ob-display text-[clamp(44px,6vw,92px)] text-[var(--tx)]">
                  Pipeline{" "}
                  <span className="ob-display-wide text-[0.82em] text-[var(--tx2)]">
                    Index
                  </span>
                </h2>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {(
                  [
                    { id: "all", label: "All" },
                    { id: "due", label: "Due Soon" },
                    { id: "hackathon", label: "Hackathons" },
                    { id: "job", label: "Jobs" },
                  ] as Array<{ id: IndexFilter; label: string }>
                ).map((tab) => {
                  const active = filter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setFilter(tab.id)}
                      className={`px-4 py-2 text-[13px] font-bold uppercase tracking-[0.05em] border transition cursor-pointer ${
                        active
                          ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                          : "bg-transparent text-[var(--tx2)] border-[var(--ln2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {filteredList.length === 0 ? (
              <div className="py-16 px-6 border border-[var(--ln2)] bg-[var(--sf1)] flex flex-col sm:flex-row sm:items-center justify-between gap-6">
                <div className="space-y-2 max-w-xl">
                  <p className="ob-condensed text-[28px] sm:text-[34px] leading-tight text-[var(--tx)]">
                    No applications tracked yet.
                  </p>
                  <p className="text-[16px] text-[var(--tx2)]">
                    Paste a link in the extractor above or add your first hackathon or job entry manually.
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
              <div className="divide-y divide-[var(--ln)] border-b border-[var(--ln)]">
                {filteredList.slice(0, 14).map((entry) => {
                  const countdown = getCountdown(entry.deadline);
                  return (
                    <button
                      key={entry.id}
                      type="button"
                      onClick={() => openInspectDrawer(entry.id)}
                      className="ob-row w-full py-5 px-2 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-left cursor-pointer"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-8 min-w-0 flex-1">
                        <span
                          className={`w-28 shrink-0 ob-mono text-[12px] tabular-nums ${
                            countdown.urgency === "urgent" || countdown.urgency === "overdue"
                              ? "text-[var(--accent-text)]"
                              : "text-[var(--tx2)]"
                          }`}
                        >
                          {entry.deadline ? countdown.shortLabel : "NO DATE"}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="ob-row-title ob-condensed text-[22px] sm:text-[28px] leading-[1.08] text-[var(--tx)] truncate">
                            {entry.title}
                          </div>
                          <div className="text-[14px] text-[var(--tx2)] truncate mt-1">
                            {entry.organization || "—"}
                            {entry.platform ? `  /  ${entry.platform}` : ""}
                            {entry.compensation ? `  /  ${entry.compensation}` : ""}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span className="ob-mono text-[11px] text-[var(--tx2)] hidden md:inline">
                          {entry.type}
                        </span>
                        <span className="px-3 py-1 border border-[var(--ln2)] bg-[var(--sf2)] text-[12px] font-bold uppercase tracking-[0.04em] text-[var(--tx)]">
                          {entry.status}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* 3-Column Bottom Breakdown: 7-Day Pulse, Jobs Stages, Hackathons Stages */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 pt-4">
            {/* 7-Day Cadence */}
            <div className="bg-[var(--sf1)] border border-[var(--ln2)] p-6 space-y-5">
              <div className="flex items-baseline justify-between border-b border-[var(--ln)] pb-3">
                <h3 className="ob-condensed text-[24px] text-[var(--tx)]">
                  7-Day Cadence
                </h3>
                <Link
                  href="/deadlines"
                  className="ob-mono text-[var(--accent-text)] hover:underline"
                >
                  Schedule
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
                          className={`w-full max-w-[26px] transition-all duration-300 ${
                            day.count > 0 ? "bg-[var(--accent)]" : "bg-[var(--sf2)]"
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                      </div>
                      <span className="ob-mono text-[11px] text-[var(--tx2)]">
                        {day.dayLabel.slice(0, 2)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Jobs Pipeline */}
            <div className="bg-[var(--sf1)] border border-[var(--ln2)] p-6 space-y-4">
              <div className="flex items-baseline justify-between border-b border-[var(--ln)] pb-3">
                <h3 className="ob-condensed text-[24px] text-[var(--tx)]">
                  Jobs Stages
                </h3>
                <Link
                  href="/jobs"
                  className="ob-mono text-[var(--accent-text)] hover:underline"
                >
                  Board
                </Link>
              </div>
              <div className="h-2 w-full bg-[var(--sf2)] flex overflow-hidden">
                {stats.jobCount > 0 &&
                  stats.jobStages
                    .filter((s) => s.count > 0)
                    .map((s, idx) => (
                      <div
                        key={s.id}
                        style={{
                          width: `${(s.count / stats.jobCount) * 100}%`,
                          opacity: Math.max(0.28, 1 - idx * 0.14),
                        }}
                        className="h-full bg-[var(--tx)]"
                      />
                    ))}
              </div>
              <div className="divide-y divide-[var(--ln)]">
                {stats.jobStages.map((s) => (
                  <div
                    key={s.id}
                    className="py-2 flex items-center justify-between text-[14.5px]"
                  >
                    <span className="text-[var(--tx2)]">{s.name}</span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--tx)]">
                      {s.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Hackathons Pipeline */}
            <div className="bg-[var(--sf1)] border border-[var(--ln2)] p-6 space-y-4">
              <div className="flex items-baseline justify-between border-b border-[var(--ln)] pb-3">
                <h3 className="ob-condensed text-[24px] text-[var(--tx)]">
                  Hackathon Stages
                </h3>
                <Link
                  href="/hackathons"
                  className="ob-mono text-[var(--accent-text)] hover:underline"
                >
                  Board
                </Link>
              </div>
              <div className="h-2 w-full bg-[var(--sf2)] flex overflow-hidden">
                {stats.hackathonCount > 0 &&
                  stats.hackathonStages
                    .filter((s) => s.count > 0)
                    .map((s, idx) => (
                      <div
                        key={s.id}
                        style={{
                          width: `${(s.count / stats.hackathonCount) * 100}%`,
                          opacity: Math.max(0.3, 1 - idx * 0.14),
                        }}
                        className="h-full bg-[var(--accent)]"
                      />
                    ))}
              </div>
              <div className="divide-y divide-[var(--ln)]">
                {stats.hackathonStages.map((s) => (
                  <div
                    key={s.id}
                    className="py-2 flex items-center justify-between text-[14.5px]"
                  >
                    <span className="text-[var(--tx2)]">{s.name}</span>
                    <span className="font-mono font-semibold tabular-nums text-[var(--tx)]">
                      {s.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
