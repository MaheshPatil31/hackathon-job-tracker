"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  DollarSign,
  ExternalLink,
  FileText,
  Ghost,
  Globe,
  Link2,
  Loader2,
  Mail,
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
import {
  countdownBadgeClass,
  getCountdown,
  getStaleInfo,
  getWaitingInfo,
  PRIORITY_STYLES,
  STATUS_COLORS,
} from "@/lib/ui-utils";
import { ObsidianSelect } from "./ObsidianSelect";
import { useTracker } from "./TrackerProvider";

const INPUT_CLASS =
  "w-full h-10 border border-[var(--ln2)] bg-[var(--bg)] px-3.5 text-[13.5px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)] transition-colors";

export function EntryDetailPage({ id }: { id: string }) {
  const router = useRouter();
  const {
    entries,
    statuses,
    reminderSettings,
    loading: ctxLoading,
    updateEntryStatus,
    toggleArchiveEntry,
    logFollowUp,
    markGhosted,
    openEmailUpdateModal,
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
  const [draftPitchUrl, setDraftPitchUrl] = useState<string | null>(null);
  const [draftTeamMembers, setDraftTeamMembers] = useState<string | null>(null);
  const [draftOutcome, setDraftOutcome] = useState<string | null>(null);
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
      <div className="flex-1 flex flex-col items-center justify-center gap-3 bg-[var(--bg)]">
        <Loader2 className="w-5 h-5 animate-spin text-[var(--accent-text)]" />
        <span className="ob-mono text-[var(--tx2)]">Loading entry...</span>
      </div>
    );
  }

  if (notFound || !entry) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-[var(--bg)]">
        <p className="ob-condensed text-[28px] text-[var(--tx)]">Entry not found</p>
        <p className="text-[14px] text-[var(--tx2)] mt-1.5">
          It may have been deleted from your local database.
        </p>
        <Link href="/" className="mt-5 ob-btn">
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          Back to Overview
        </Link>
      </div>
    );
  }

  const isHackathon = entry.type === "hackathon";
  const isJob = entry.type === "job";
  const backHref = isHackathon ? "/hackathons" : "/jobs";
  const backLabel = isHackathon ? "Hackathons" : "Jobs";
  const availableStatuses = statuses
    .filter((s) => s.type === entry.type)
    .sort((a, b) => a.position - b.position);
  const statusCol = availableStatuses.find((s) => s.name === entry.status);
  const statusStyle = STATUS_COLORS[statusCol?.color ?? "slate"];
  const countdown = getCountdown(entry.deadline);
  const waiting = getWaitingInfo(entry.applied_at, entry.created_at);
  const stale = getStaleInfo(
    entry,
    reminderSettings.staleJobDays,
    reminderSettings.staleHackathonDays
  );

  const notes = draftNotes ?? entry.notes;
  const submissionUrl = draftSubmissionUrl ?? entry.submission_url;
  const pitchUrl = draftPitchUrl ?? entry.pitch_url;
  const teamMembers = draftTeamMembers ?? entry.team_members;
  const outcome = draftOutcome ?? entry.outcome;
  const notesDirty =
    notes !== entry.notes ||
    submissionUrl !== entry.submission_url ||
    pitchUrl !== entry.pitch_url ||
    teamMembers !== entry.team_members ||
    outcome !== entry.outcome;

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await patchEntry(entry.id, {
        notes,
        submission_url: submissionUrl,
        ...(isHackathon
          ? { pitch_url: pitchUrl, team_members: teamMembers, outcome }
          : {}),
      });
      setDraftNotes(null);
      setDraftSubmissionUrl(null);
      setDraftPitchUrl(null);
      setDraftTeamMembers(null);
      setDraftOutcome(null);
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
        pitch_url: extracted.pitch_url || entry.pitch_url,
        submission_url: extracted.submission_url || entry.submission_url,
        team_members: extracted.team_members || entry.team_members,
        outcome: extracted.outcome || entry.outcome,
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
    <div className="flex-1 overflow-y-auto bg-[var(--bg)]">
      <div className="max-w-[1360px] mx-auto px-6 sm:px-10 py-8 sm:py-10 space-y-8">
        {/* Top Action Bar */}
        <div className="pb-6 border-b border-[var(--ln2)] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0">
            <Link
              href={backHref}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--ln2)] bg-[var(--sf1)] ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--tx)] transition shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              {backLabel}
            </Link>

            <span
              className={`px-2.5 py-1 border text-[11px] font-bold uppercase tracking-[0.04em] ${statusStyle.badge}`}
            >
              {entry.status}
            </span>

            {entry.is_archived && (
              <span className="px-2.5 py-1 border border-[var(--accent)]/50 bg-[var(--accent)]/12 ob-mono text-[10.5px] text-[var(--accent-text)]">
                Archived
              </span>
            )}

            {entry.platform && (
              <span className="px-2.5 py-1 border border-[var(--ln)] bg-[var(--sf1)] ob-mono text-[10.5px] text-[var(--tx2)]">
                {entry.platform}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openEmailUpdateModal(entry)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[var(--accent)]/60 bg-[var(--accent)]/12 ob-mono text-[11px] text-[var(--accent-text)] hover:bg-[var(--accent)] hover:text-[var(--on-accent)] transition cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              Update from Email
            </button>

            <button
              type="button"
              onClick={() => toggleArchiveEntry(entry.id, !entry.is_archived)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[var(--ln2)] bg-[var(--sf1)] ob-mono text-[11px] text-[var(--tx)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition cursor-pointer"
            >
              {entry.is_archived ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                  Restore to Active
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  Archive
                </>
              )}
            </button>

            {entry.url && (
              <button
                type="button"
                onClick={handleReextract}
                disabled={reextracting}
                className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[var(--ln2)] bg-[var(--sf1)] ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--tx)] transition cursor-pointer disabled:opacity-50"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${reextracting ? "animate-spin" : ""}`}
                  aria-hidden="true"
                />
                Re-extract
              </button>
            )}

            <button
              type="button"
              onClick={() => openEditModal(entry)}
              className="ob-btn !min-h-9 !h-9 !px-4 !text-[12px]"
            >
              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
              Edit Details
            </button>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label="Delete entry permanently"
                className="inline-flex items-center gap-1.5 h-9 px-3 border border-[var(--ln2)] bg-[var(--sf1)] ob-mono text-[11px] text-rose-400 hover:border-rose-500/60 hover:bg-rose-500/10 transition cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                Delete
              </button>
            ) : (
              <div className="flex items-center gap-1.5 pl-2 border-l border-[var(--ln2)]">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2.5 py-1.5 ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDelete}
                  className="h-9 px-3 bg-rose-600 hover:bg-rose-500 text-white ob-mono text-[11px] cursor-pointer disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Confirm Delete"}
                </button>
              </div>
            )}
          </div>
        </div>

        {reextractNotice && (
          <div
            className={`px-4 py-3 border text-[13px] font-medium flex items-center justify-between gap-3 ${
              reextractNotice.kind === "warn"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
                : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
            }`}
          >
            <span>{reextractNotice.text}</span>
            <button
              type="button"
              onClick={() => setReextractNotice(null)}
              className="ob-mono text-[11px] opacity-75 hover:opacity-100 cursor-pointer shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {stale.isStale && (
          <div className="border border-amber-500/40 bg-amber-500/10 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 ob-mono text-[11px] text-amber-700 dark:text-amber-300">
                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{stale.label}</span>
              </div>
              <p className="text-[13.5px] text-[var(--tx2)]">
                {isJob
                  ? "This application has been waiting with no response. Log a recruiter follow-up or archive it as ghosted."
                  : "This hackathon has been waiting on results for a while. Log a follow-up or update its stage."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => logFollowUp(entry.id)}
                className="h-9 px-3.5 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[11px] text-[var(--tx)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition cursor-pointer"
              >
                Log Follow-Up
              </button>
              {isJob && (
                <button
                  type="button"
                  onClick={() => markGhosted(entry.id)}
                  className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[11px] text-[var(--tx2)] hover:border-rose-500/60 hover:text-rose-400 transition cursor-pointer"
                >
                  <Ghost className="w-3.5 h-3.5" aria-hidden="true" />
                  Mark Ghosted
                </button>
              )}
            </div>
          </div>
        )}

        {/* Two-Column Obsidian Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Left Column (8 cols) */}
          <div className="lg:col-span-8 space-y-6">
            {/* Title & Source Header */}
            <section className="ob-sh border border-[var(--ln2)] bg-[var(--sf1)] p-6 sm:p-8 space-y-4">
              <div>
                <h1 className="ob-condensed text-[34px] sm:text-[46px] leading-[0.96] text-[var(--tx)]">
                  {entry.title}
                </h1>
                {entry.organization && (
                  <p className="text-[16px] font-medium text-[var(--tx2)] mt-2">
                    {entry.organization}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {entry.url && (
                  <a
                    href={entry.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-3.5 py-2 border border-[var(--ln2)] bg-[var(--bg)] text-[12.5px] font-mono text-[var(--accent-text)] hover:border-[var(--accent)] transition max-w-full"
                  >
                    <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{entry.url}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                )}
                {isHackathon && entry.outcome && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-2 border border-emerald-500/40 bg-emerald-500/10 text-emerald-400 font-mono text-[12px] uppercase font-semibold">
                    <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                    {entry.outcome}
                  </span>
                )}
              </div>
            </section>

            {/* Stage Progress Strip */}
            <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="ob-mono text-[11px] text-[var(--tx2)]">Pipeline Stage</h2>
                <span className="ob-mono text-[10.5px] text-[var(--tx3)]">
                  Click any stage to update
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {availableStatuses.map((s) => {
                  const active = s.name === entry.status;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => updateEntryStatus(entry.id, s.name)}
                      className={`px-3.5 py-2 border text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer inline-flex items-center gap-2 ${
                        active
                          ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                          : "bg-[var(--bg)] text-[var(--tx2)] border-[var(--ln2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                      }`}
                    >
                      <span
                        className={`w-2 h-2 rounded-full ${
                          active ? "bg-[var(--on-accent)]" : STATUS_COLORS[s.color].dot
                        }`}
                      />
                      <span>{s.name}</span>
                      {s.auto_archive && !active && (
                        <span className="font-mono text-[9.5px] opacity-60">Archive</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Notes, Links & Hackathon Tracking Fields */}
            <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--ln)] pb-4">
                <div>
                  <h2 className="ob-condensed text-[24px] leading-none text-[var(--tx)]">
                    {isHackathon ? "Build, Pitch & Notes" : "Notes & Links"}
                  </h2>
                  <p className="text-[13px] text-[var(--tx2)] mt-1">
                    {isHackathon
                      ? "Track your pitch deck, repo link, teammates, placement, and build notes."
                      : "Keep referrals, portal links, interview prep, and recruiter follow-ups here."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  disabled={savingNotes || (!notesDirty && !notesSaved)}
                  className={`ob-btn !min-h-9 !h-9 !px-4 !text-[12px] shrink-0 ${
                    !notesDirty && !notesSaved ? "ob-btn-ghost opacity-50" : ""
                  }`}
                >
                  {savingNotes ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : notesSaved ? (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {notesSaved ? "Saved" : "Save Changes"}
                </button>
              </div>

              {isHackathon && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                      Pitch Deck / PPT URL
                    </label>
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <FileText
                          className="w-3.5 h-3.5 text-[var(--tx3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                          aria-hidden="true"
                        />
                        <input
                          type="url"
                          value={pitchUrl}
                          onChange={(e) => setDraftPitchUrl(e.target.value)}
                          placeholder="https://docs.google.com/presentation/..."
                          className={`${INPUT_CLASS} pl-9`}
                        />
                      </div>
                      {pitchUrl && (
                        <a
                          href={pitchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-10 h-10 border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] flex items-center justify-center shrink-0"
                        >
                          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>

                  <div>
                    <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                      Result / Placement
                    </label>
                    <input
                      type="text"
                      value={outcome}
                      onChange={(e) => setDraftOutcome(e.target.value)}
                      placeholder="e.g., 1st Place, Top 10 Finalist, Best AI Track"
                      className={INPUT_CLASS}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                      Team Name &amp; Members
                    </label>
                    <input
                      type="text"
                      value={teamMembers}
                      onChange={(e) => setDraftTeamMembers(e.target.value)}
                      placeholder="e.g., Team Forge — Mahesh, Aarav, Priya"
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                  {isHackathon ? "Submission / GitHub Repo Link" : "Resume / Portal Link"}
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Link2
                      className="w-3.5 h-3.5 text-[var(--tx3)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="url"
                      value={submissionUrl}
                      onChange={(e) => setDraftSubmissionUrl(e.target.value)}
                      placeholder="https://github.com/..."
                      className={`${INPUT_CLASS} pl-9`}
                    />
                  </div>
                  {submissionUrl && (
                    <a
                      href={submissionUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-10 h-10 border border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--accent-text)] hover:border-[var(--accent)] flex items-center justify-center shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </div>

              <div>
                <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                  Personal Notes
                </label>
                <textarea
                  rows={5}
                  value={notes}
                  onChange={(e) => setDraftNotes(e.target.value)}
                  placeholder={
                    isHackathon
                      ? "Problem statement, pitch angle, mentor feedback, demo checklist..."
                      : "Recruiter contact, referral details, OA topics, interview prep..."
                  }
                  className="w-full border border-[var(--ln2)] bg-[var(--bg)] px-3.5 py-2.5 text-[14px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)] resize-y"
                />
              </div>
            </section>

            {/* Summary */}
            {entry.description && (
              <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-6 space-y-2.5">
                <h2 className="ob-mono text-[11px] text-[var(--tx2)]">Summary</h2>
                <p className="text-[14px] text-[var(--tx2)] leading-relaxed whitespace-pre-line">
                  {entry.description}
                </p>
              </section>
            )}

            {/* Requirements / Judging Criteria */}
            {entry.requirements.length > 0 && (
              <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-6 space-y-3">
                <h2 className="ob-mono text-[11px] text-[var(--tx2)]">
                  {isHackathon ? "Judging Criteria & Rules" : "Key Requirements"}
                </h2>
                <ul className="space-y-2">
                  {entry.requirements.map((req, i) => (
                    <li
                      key={i}
                      className="text-[13.5px] text-[var(--tx2)] flex items-start gap-2.5 leading-relaxed"
                    >
                      <span className="w-1.5 h-1.5 bg-[var(--accent)] mt-2 shrink-0" />
                      <span>{req}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>

          {/* Right Metadata Sidebar (4 cols) */}
          <div className="lg:col-span-4 space-y-5">
            {/* Quick Controls */}
            <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-5 space-y-4">
              <div>
                <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                  Priority
                </label>
                <ObsidianSelect
                  ariaLabel="Priority"
                  value={entry.priority}
                  onChange={(v) => patchEntry(entry.id, { priority: v as Priority })}
                  className="w-full"
                  buttonClassName="w-full h-10 px-3.5 border border-[var(--ln2)] bg-[var(--bg)] text-[13.5px] font-medium text-[var(--tx)] inline-flex items-center justify-between gap-2 hover:border-[var(--tx)] focus:outline-none focus:border-[var(--accent)] cursor-pointer transition"
                  options={(["high", "medium", "low"] as Priority[]).map((p) => ({
                    value: p,
                    label: `${PRIORITY_STYLES[p].label} Priority`,
                  }))}
                />
              </div>

              {isJob && (
                <div>
                  <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                    Applied Date
                  </label>
                  <input
                    type="date"
                    value={entry.applied_at ?? ""}
                    onChange={(e) =>
                      patchEntry(entry.id, { applied_at: e.target.value || null })
                    }
                    className={INPUT_CLASS}
                  />
                  <div className="mt-2 font-mono text-[11.5px] text-[var(--accent-text)] tabular-nums">
                    {waiting.label}
                  </div>
                </div>
              )}

              <div>
                <label className="block ob-mono text-[10.5px] text-[var(--tx2)] mb-1.5">
                  {isHackathon ? "Submission Deadline" : "OA / Interview Date (Optional)"}
                </label>
                <input
                  type="date"
                  value={entry.deadline ?? ""}
                  onChange={(e) =>
                    patchEntry(entry.id, { deadline: e.target.value || null })
                  }
                  className={INPUT_CLASS}
                />
                {entry.deadline && (
                  <div className="mt-2">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-mono font-semibold border ${countdownBadgeClass(
                        countdown.urgency
                      )}`}
                    >
                      <Clock className="w-3 h-3" aria-hidden="true" />
                      {countdown.label}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Key Facts */}
            <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-5 space-y-3.5 text-[13px]">
              <h2 className="ob-mono text-[11px] text-[var(--tx2)] border-b border-[var(--ln)] pb-2.5">
                Key Details
              </h2>

              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[var(--tx2)]">
                    <DollarSign className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                    {isHackathon ? "Prize Pool" : "Compensation"}
                  </span>
                  <span className="font-mono font-semibold text-[var(--tx)] text-right tabular-nums">
                    {entry.compensation || "—"}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[var(--tx2)]">
                    <MapPin className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                    Location / Mode
                  </span>
                  <span className="font-medium text-[var(--tx)] text-right">
                    {[entry.location, entry.mode].filter(Boolean).join(" · ") || "—"}
                  </span>
                </div>

                <div className="flex items-start justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[var(--tx2)]">
                    <Calendar className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                    {isHackathon ? "Event Dates" : "Applied Date"}
                  </span>
                  <span className="font-mono text-[12px] text-[var(--tx)] text-right tabular-nums">
                    {isHackathon && (entry.event_start || entry.event_end)
                      ? `${entry.event_start ?? "?"} → ${entry.event_end ?? "?"}`
                      : entry.applied_at || "—"}
                  </span>
                </div>

                {entry.role_or_theme && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[var(--tx2)]">
                      <Sparkles className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                      {isHackathon ? "Tracks" : "Type"}
                    </span>
                    <span className="font-medium text-[var(--tx)] text-right">
                      {entry.role_or_theme}
                    </span>
                  </div>
                )}

                {entry.team_size && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[var(--tx2)]">
                      <Users className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                      {isHackathon ? "Team Size" : "Team"}
                    </span>
                    <span className="font-medium text-[var(--tx)] text-right">
                      {entry.team_size}
                    </span>
                  </div>
                )}

                {entry.eligibility && (
                  <div className="flex items-start justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[var(--tx2)]">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                      Eligibility
                    </span>
                    <span className="font-medium text-[var(--tx)] text-right">
                      {entry.eligibility}
                    </span>
                  </div>
                )}
              </div>
            </section>

            {/* Stage History Timeline */}
            <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-5 space-y-3.5">
              <div className="flex items-center justify-between border-b border-[var(--ln)] pb-2.5">
                <h2 className="ob-mono text-[11px] text-[var(--tx2)]">Stage History</h2>
                {entry.last_followed_up_at && (
                  <span className="font-mono text-[10.5px] text-[var(--accent-text)]">
                    Followed up {entry.last_followed_up_at}
                  </span>
                )}
              </div>

              {entry.status_history && entry.status_history.length > 0 ? (
                <ol className="relative border-l border-[var(--ln2)] ml-1.5 pl-4 space-y-3">
                  {[...entry.status_history].reverse().map((ev, idx) => (
                    <li key={`${ev.at}-${idx}`} className="relative text-[12.5px]">
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[21px] top-1.5 w-2 h-2 rounded-full ${
                          idx === 0 ? "bg-[var(--accent)]" : "bg-[var(--ln2)]"
                        }`}
                      />
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="font-semibold text-[var(--tx)]">
                          {ev.note ? ev.note : ev.status}
                        </span>
                        <span className="font-mono text-[11px] text-[var(--tx3)] tabular-nums shrink-0">
                          {new Date(ev.at).toLocaleDateString("en-US", {
                            month: "short",
                            day: "numeric",
                          })}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="text-[12.5px] text-[var(--tx3)]">
                  Created {new Date(entry.created_at).toLocaleDateString()}
                </p>
              )}
            </section>

            {/* Tags & Stack */}
            {entry.tags.length > 0 && (
              <section className="border border-[var(--ln2)] bg-[var(--sf1)] p-5 space-y-3">
                <h2 className="ob-mono text-[11px] text-[var(--tx2)]">Tags &amp; Stack</h2>
                <div className="flex flex-wrap gap-1.5">
                  {entry.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 border border-[var(--ln2)] bg-[var(--bg)] font-mono text-[11.5px] text-[var(--tx)]"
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
