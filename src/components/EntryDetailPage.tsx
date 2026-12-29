"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Briefcase,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  Globe,
  Link2,
  Loader2,
  MapPin,
  Pencil,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Trophy,
  Users,
} from "lucide-react";
import type { Priority, TrackerEntry } from "@/lib/types";
import { countdownBadgeClass, getCountdown, PRIORITY_STYLES } from "@/lib/ui-utils";
import { useTracker } from "./TrackerProvider";

export function EntryDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const {
    entries,
    statuses,
    loading: ctxLoading,
    patchEntry,
    deleteEntryById,
    openEditModal,
    upsertEntry,
  } = useTracker();

  const ctxEntry = entries.find((e) => e.id === id) ?? null;
  const [directResult, setDirectResult] = useState<{
    id: string;
    entry: TrackerEntry | null;
    notFound: boolean;
  } | null>(null);

  const entry = ctxEntry ?? (directResult?.id === id ? directResult.entry : null);
  const fetchingDirect = !ctxEntry && !ctxLoading && directResult?.id !== id;
  const notFound = !ctxEntry && directResult?.id === id && directResult.notFound;

  const [draftNotes, setDraftNotes] = useState<string | null>(null);
  const [draftSubmissionUrl, setDraftSubmissionUrl] = useState<string | null>(null);
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);
  const [reextracting, setReextracting] = useState(false);
  const [reextractNotice, setReextractNotice] = useState<{
    kind: "ok" | "warn";
    text: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Direct fetch fallback if user reloads /entries/[id]
  useEffect(() => {
    if (ctxEntry || ctxLoading) return;
    let cancelled = false;
    fetch(`/api/entries/${id}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled) return;
        if (json?.entry) {
          setDirectResult({ id, entry: json.entry, notFound: false });
          upsertEntry(json.entry, true);
        } else {
          setDirectResult({ id, entry: null, notFound: true });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDirectResult({ id, entry: null, notFound: true });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [id, ctxEntry, ctxLoading, upsertEntry]);

  if (ctxLoading || fetchingDirect) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center gap-2 text-slate-500 dark:text-zinc-400">
        <Loader2 className="w-5 h-5 animate-spin text-indigo-600 dark:text-indigo-400" />
        <span className="text-xs font-medium">Loading entry...</span>
      </div>
    );
  }

  if (notFound || !entry) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
        <p className="text-sm font-semibold text-slate-800 dark:text-zinc-200">
          Entry not found
        </p>
        <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
          It may have been deleted from your local database.
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Overview
        </Link>
      </div>
    );
  }

  const backHref = entry.type === "hackathon" ? "/hackathons" : "/jobs";
  const backLabel = entry.type === "hackathon" ? "Hackathons" : "Jobs";
  const availableStatuses = statuses.filter((s) => s.type === entry.type);
  const countdown = getCountdown(entry.deadline);
  const notes = draftNotes ?? entry.notes;
  const submissionUrl = draftSubmissionUrl ?? entry.submission_url;
  const notesDirty = notes !== entry.notes || submissionUrl !== entry.submission_url;

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await patchEntry(entry.id, { notes, submission_url: submissionUrl });
      setDraftNotes(null);
      setDraftSubmissionUrl(null);
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2000);
    } finally {
      setSavingNotes(false);
    }
  };

  const handleReextract = async () => {
    if (!entry.url) return;
    setReextracting(true);
    setReextractNotice(null);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: entry.url, forceType: entry.type }),
      });
      const json = await res.json();
      if (!res.ok) {
        setReextractNotice({
          kind: "warn",
          text: json.error || "Could not re-extract details from this link.",
        });
        return;
      }
      const { extracted } = json;
      await patchEntry(entry.id, {
        title: extracted.title || entry.title,
        organization: extracted.organization || entry.organization,
        platform: extracted.platform || entry.platform,
        deadline: extracted.deadline ?? entry.deadline,
        event_start: extracted.event_start ?? entry.event_start,
        event_end: extracted.event_end ?? entry.event_end,
        location: extracted.location || entry.location,
        mode: extracted.mode || entry.mode,
        compensation: extracted.compensation || entry.compensation,
        role_or_theme: extracted.role_or_theme || entry.role_or_theme,
        team_size: extracted.team_size || entry.team_size,
        eligibility: extracted.eligibility || entry.eligibility,
        tags: extracted.tags?.length ? extracted.tags : entry.tags,
        description: extracted.description || entry.description,
        requirements: extracted.requirements?.length ? extracted.requirements : entry.requirements,
        extraction_source: extracted.extraction_source,
      });
      if (extracted.warning) {
        setReextractNotice({ kind: "warn", text: extracted.warning });
      } else {
        setReextractNotice({
          kind: "ok",
          text:
            extracted.extraction_source === "scraper+ai"
              ? "Re-extracted with Scraper + AI."
              : "Re-extracted from link.",
        });
        setTimeout(() => setReextractNotice(null), 3500);
      }
    } catch (err) {
      setReextractNotice({
        kind: "warn",
        text: err instanceof Error ? err.message : "Failed to re-extract details.",
      });
    } finally {
      setReextracting(false);
    }
  };

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const ok = await deleteEntryById(entry.id);
      if (ok) {
        router.push(backHref);
      }
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Sticky Entry Action Header — Always Visible */}
      <div className="shrink-0 px-4 sm:px-6 py-3 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/80 dark:bg-[#111114]/80 backdrop-blur-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Link
            href={backHref}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-zinc-100 hover:bg-slate-50 dark:hover:bg-zinc-800 transition shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {backLabel}
          </Link>

          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0 ${
              entry.type === "hackathon"
                ? "bg-violet-100 text-violet-800 dark:bg-violet-500/20 dark:text-violet-300"
                : "bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300"
            }`}
          >
            {entry.type === "hackathon" ? (
              <Trophy className="w-3 h-3" />
            ) : (
              <Briefcase className="w-3 h-3" />
            )}
            {entry.type === "hackathon" ? "Hackathon" : "Job"}
          </span>

          {entry.platform && (
            <span className="hidden sm:inline-flex px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 shrink-0">
              {entry.platform}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {entry.url && (
            <button
              type="button"
              onClick={handleReextract}
              disabled={reextracting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 transition cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${reextracting ? "animate-spin" : ""}`} />
              <span className="hidden sm:inline">Re-extract</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => openEditModal(entry)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 transition cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit Details
          </button>

          {!confirmDelete ? (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label="Delete entry"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-800 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 hover:border-rose-200 dark:hover:border-rose-500/30 transition cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Delete</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-zinc-800">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2 py-1 text-xs font-medium text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-100 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Scrollable 2-Column Content */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        {reextractNotice && (
          <div
            className={`max-w-6xl mx-auto mb-4 px-4 py-2.5 rounded-xl border text-xs font-medium flex items-center justify-between gap-3 ${
              reextractNotice.kind === "warn"
                ? "border-amber-300 dark:border-amber-500/35 bg-amber-50 dark:bg-amber-500/10 text-amber-800 dark:text-amber-200"
                : "border-emerald-300 dark:border-emerald-500/35 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-800 dark:text-emerald-200"
            }`}
          >
            <span>{reextractNotice.text}</span>
            <button
              type="button"
              onClick={() => setReextractNotice(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}
        <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Main Left Column (8 cols) */}
          <div className="lg:col-span-8 space-y-5">
            {/* Title & Link Card */}
            <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-5 shadow-2xs">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-zinc-100 leading-snug">
                {entry.title}
              </h1>
              {entry.organization && (
                <p className="text-sm font-medium text-slate-500 dark:text-zinc-400 mt-1">
                  {entry.organization}
                </p>
              )}
              {entry.url && (
                <a
                  href={entry.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 mt-3.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 bg-indigo-50/70 dark:bg-indigo-500/10 px-3 py-1.5 rounded-xl border border-indigo-100 dark:border-indigo-500/25 max-w-full"
                >
                  <Globe className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{entry.url}</span>
                  <ExternalLink className="w-3 h-3 shrink-0" />
                </a>
              )}
            </section>

            {/* Personal Notes & Submission Link (with Save button right in header) */}
            <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-5 shadow-2xs space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    Notes &amp; Submission Links
                  </h2>
                  <p className="text-[11px] text-slate-400 dark:text-zinc-500">
                    Keep referrals, team members, pitch notes, or OA prep right here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  disabled={savingNotes || (!notesDirty && !notesSaved)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
                    notesSaved
                      ? "bg-emerald-600 text-white"
                      : notesDirty
                      ? "bg-indigo-600 hover:bg-indigo-500 text-white shadow-2xs"
                      : "bg-slate-100 dark:bg-zinc-800 text-slate-400 dark:text-zinc-500"
                  }`}
                >
                  {savingNotes ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : notesSaved ? (
                    <Check className="w-3.5 h-3.5" />
                  ) : (
                    <Save className="w-3.5 h-3.5" />
                  )}
                  {notesSaved ? "Saved" : "Save Notes"}
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5">
                  {entry.type === "hackathon" ? "Submission / Repo Link" : "Resume / Portal Link"}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2 className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="url"
                      value={submissionUrl}
                      onChange={(e) => setDraftSubmissionUrl(e.target.value)}
                      placeholder="https://github.com/..."
                      className="w-full rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 pl-8.5 pr-3 py-2 text-xs text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                    />
                  </div>
                  {submissionUrl && (
                    <a
                      href={submissionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl border border-slate-200 dark:border-zinc-700/80 text-slate-600 dark:text-zinc-300 hover:bg-slate-50 dark:hover:bg-zinc-800 flex items-center"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1.5">
                  Personal Notes
                </label>
                <textarea
                  rows={5}
                  value={notes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder="Write interview prep, teammates, project pitch, referral details..."
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 px-3 py-2.5 text-sm text-slate-800 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                />
              </div>
            </section>

            {/* Summary */}
            {entry.description && (
              <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-5 shadow-2xs">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2">
                  Summary
                </h2>
                <p className="text-sm text-slate-700 dark:text-zinc-300 leading-relaxed whitespace-pre-line">
                  {entry.description}
                </p>
              </section>
            )}

            {/* Requirements / Judging Criteria */}
            {entry.requirements.length > 0 && (
              <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-5 shadow-2xs">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2.5">
                  {entry.type === "hackathon" ? "Judging Criteria & Rules" : "Key Requirements"}
                </h2>
                <ul className="space-y-2">
                  {entry.requirements.map((req, i) => (
                    <li
                      key={i}
                      className="text-xs sm:text-sm text-slate-700 dark:text-zinc-300 flex items-start gap-2.5 leading-relaxed"
                    >
                      <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 mt-2 shrink-0" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Right Metadata Sidebar (4 cols) */}
          <div className="lg:col-span-4 space-y-4">
            {/* Status & Priority Quick Controls */}
            <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-4 shadow-2xs space-y-3">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Pipeline Status
                </label>
                <select
                  aria-label="Pipeline Status"
                  value={entry.status}
                  onChange={(e) => patchEntry(entry.id, { status: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
                >
                  {availableStatuses.map((s) => (
                    <option key={s.id} value={s.name}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  Priority
                </label>
                <select
                  aria-label="Priority"
                  value={entry.priority}
                  onChange={(e) => patchEntry(entry.id, { priority: e.target.value as Priority })}
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm font-semibold text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 cursor-pointer"
                >
                  {(["high", "medium", "low"] as Priority[]).map((p) => (
                    <option key={p} value={p}>
                      {PRIORITY_STYLES[p].label} Priority
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-1">
                  {entry.type === "hackathon" ? "Submission Deadline" : "Next Deadline / OA"}
                </label>
                <input
                  type="date"
                  value={entry.deadline ?? ""}
                  onChange={(e) =>
                    patchEntry(entry.id, { deadline: e.target.value || null })
                  }
                  className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                />
                {entry.deadline && (
                  <div className="mt-2 flex items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${countdownBadgeClass(
                        countdown.urgency
                      )}`}
                    >
                      <Clock className="w-3 h-3" />
                      {countdown.label}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Key Facts */}
            <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-4 shadow-2xs space-y-3 text-xs">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Key Details
              </h2>

              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                    <DollarSign className="w-3.5 h-3.5" />
                    {entry.type === "hackathon" ? "Prize Pool" : "Compensation"}
                  </span>
                  <span className="font-semibold text-slate-900 dark:text-zinc-100 text-right">
                    {entry.compensation || "—"}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                    <MapPin className="w-3.5 h-3.5" />
                    Location / Mode
                  </span>
                  <span className="font-medium text-slate-800 dark:text-zinc-200 text-right">
                    {[entry.location, entry.mode].filter(Boolean).join(" · ") || "—"}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                    <Calendar className="w-3.5 h-3.5" />
                    {entry.type === "hackathon" ? "Event Dates" : "Applied Date"}
                  </span>
                  <span className="font-medium text-slate-800 dark:text-zinc-200 text-right">
                    {entry.type === "hackathon" && (entry.event_start || entry.event_end)
                      ? `${entry.event_start ?? "?"} → ${entry.event_end ?? "?"}`
                      : entry.applied_at || "—"}
                  </span>
                </div>

                {entry.role_or_theme && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                      <Sparkles className="w-3.5 h-3.5" />
                      {entry.type === "hackathon" ? "Tracks" : "Type"}
                    </span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200 text-right">
                      {entry.role_or_theme}
                    </span>
                  </div>
                )}

                {entry.team_size && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                      <Users className="w-3.5 h-3.5" />
                      {entry.type === "hackathon" ? "Team Size" : "Team"}
                    </span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200 text-right">
                      {entry.team_size}
                    </span>
                  </div>
                )}

                {entry.eligibility && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-slate-500 dark:text-zinc-400">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Eligibility
                    </span>
                    <span className="font-medium text-slate-800 dark:text-zinc-200 text-right">
                      {entry.eligibility}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Tags & Stack */}
            {entry.tags.length > 0 && (
              <section className="bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-4 shadow-2xs">
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-zinc-400 mb-2.5">
                  Tags &amp; Stack
                </h2>
                <div className="flex flex-wrap gap-1.5">
                  {entry.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 dark:bg-zinc-800 text-slate-700 dark:text-zinc-300 border border-slate-200/80 dark:border-zinc-700"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
