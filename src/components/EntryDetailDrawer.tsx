"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Archive,
  ArchiveRestore,
  BellRing,
  ExternalLink,
  FileText,
  Ghost,
  Mail,
  Trophy,
  Users,
} from "lucide-react";
import {
  countdownBadgeClass,
  getCountdown,
  getStaleInfo,
  getWaitingInfo,
  PRIORITY_STYLES,
} from "@/lib/ui-utils";
import { useTracker } from "./TrackerProvider";

export function EntryDetailDrawer() {
  const {
    entries,
    statuses,
    reminderSettings,
    inspectingEntryId,
    closeInspectDrawer,
    updateEntryStatus,
    toggleArchiveEntry,
    logFollowUp,
    markGhosted,
    openEmailUpdateModal,
    patchEntry,
    openEditModal,
  } = useTracker();

  const entry = useMemo(
    () => (inspectingEntryId ? entries.find((e) => e.id === inspectingEntryId) ?? null : null),
    [entries, inspectingEntryId]
  );

  if (!entry) return null;

  return (
    <EntryDetailDrawerInner
      key={entry.id}
      entry={entry}
      statuses={statuses}
      staleJobDays={reminderSettings.staleJobDays}
      staleHackathonDays={reminderSettings.staleHackathonDays}
      closeInspectDrawer={closeInspectDrawer}
      updateEntryStatus={updateEntryStatus}
      toggleArchiveEntry={toggleArchiveEntry}
      logFollowUp={logFollowUp}
      markGhosted={markGhosted}
      openEmailUpdateModal={openEmailUpdateModal}
      patchEntry={patchEntry}
      openEditModal={openEditModal}
    />
  );
}

function EntryDetailDrawerInner({
  entry,
  statuses,
  staleJobDays,
  staleHackathonDays,
  closeInspectDrawer,
  updateEntryStatus,
  toggleArchiveEntry,
  logFollowUp,
  markGhosted,
  openEmailUpdateModal,
  patchEntry,
  openEditModal,
}: {
  entry: NonNullable<ReturnType<typeof useTracker>["entries"][number]>;
  statuses: ReturnType<typeof useTracker>["statuses"];
  staleJobDays: number;
  staleHackathonDays: number;
  closeInspectDrawer: () => void;
  updateEntryStatus: ReturnType<typeof useTracker>["updateEntryStatus"];
  toggleArchiveEntry: ReturnType<typeof useTracker>["toggleArchiveEntry"];
  logFollowUp: ReturnType<typeof useTracker>["logFollowUp"];
  markGhosted: ReturnType<typeof useTracker>["markGhosted"];
  openEmailUpdateModal: ReturnType<typeof useTracker>["openEmailUpdateModal"];
  patchEntry: ReturnType<typeof useTracker>["patchEntry"];
  openEditModal: ReturnType<typeof useTracker>["openEditModal"];
}) {
  const [notesDraft, setNotesDraft] = useState(entry.notes || "");
  const [savingNotes, setSavingNotes] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeInspectDrawer();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [closeInspectDrawer]);

  const isJob = entry.type === "job";
  const isHackathon = entry.type === "hackathon";
  const typeStatuses = statuses
    .filter((s) => s.type === entry.type)
    .sort((a, b) => a.position - b.position);
  const countdown = getCountdown(entry.deadline);
  const waiting = getWaitingInfo(entry.applied_at, entry.created_at);
  const stale = getStaleInfo(entry, staleJobDays, staleHackathonDays);
  const priorityStyle = PRIORITY_STYLES[entry.priority];
  const shortId = `TF-${entry.id.slice(0, 4).toUpperCase()}`;
  const notesDirty = notesDraft !== (entry.notes || "");

  const handleSaveNotes = async () => {
    if (!notesDirty) return;
    setSavingNotes(true);
    await patchEntry(entry.id, { notes: notesDraft });
    setSavingNotes(false);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex justify-end bg-black/55 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeInspectDrawer();
      }}
    >
      <aside className="w-full max-w-lg h-full bg-[var(--sf1)] border-l border-[var(--ln2)] shadow-2xl flex flex-col">
        {/* Top Bar */}
        <div className="shrink-0 h-14 px-5 border-b border-[var(--ln2)] bg-[var(--bg)]/60 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[11px] font-medium text-[var(--tx3)]">
              {shortId}
            </span>
            <span className="text-[var(--ln2)]">/</span>
            <span className="ob-mono text-[11px] text-[var(--accent-text)]">
              {isHackathon ? "Hackathon" : "Job"}
            </span>
            {entry.is_archived && (
              <span className="px-2 py-0.5 border border-[var(--ln2)] bg-[var(--sf2)] ob-mono text-[10px] text-[var(--tx2)]">
                Archived
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <button
              type="button"
              onClick={() => openEmailUpdateModal(entry)}
              title="Update from Email / Text"
              className="inline-flex items-center gap-1 ob-mono text-[11px] text-[var(--accent-text)] hover:underline transition cursor-pointer"
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              Email
            </button>
            <button
              type="button"
              onClick={() => toggleArchiveEntry(entry.id, !entry.is_archived)}
              className="inline-flex items-center gap-1 ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--accent-text)] transition cursor-pointer"
            >
              {entry.is_archived ? (
                <>
                  <ArchiveRestore className="w-3.5 h-3.5" aria-hidden="true" />
                  Restore
                </>
              ) : (
                <>
                  <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                  Archive
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                closeInspectDrawer();
                openEditModal(entry);
              }}
              className="ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] transition cursor-pointer"
            >
              Edit
            </button>
            <Link
              href={`/entries/${entry.id}`}
              onClick={closeInspectDrawer}
              className="ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] transition"
            >
              Full Page
            </Link>
            <button
              type="button"
              onClick={closeInspectDrawer}
              className="ob-mono text-[11px] text-[var(--tx3)] hover:text-[var(--tx)] transition cursor-pointer"
            >
              ESC
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-6">
          <div>
            <h2 className="ob-condensed text-[30px] sm:text-[34px] leading-[1.02] text-[var(--tx)]">
              {entry.title}
            </h2>
            <p className="text-[14.5px] text-[var(--tx2)] mt-2">
              {entry.organization || "—"}
              {entry.platform ? ` / ${entry.platform}` : ""}
              {entry.role_or_theme ? ` / ${entry.role_or_theme}` : ""}
            </p>
            {entry.url && (
              <a
                href={entry.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 mt-3 ob-mono text-[11px] text-[var(--accent-text)] hover:underline"
              >
                Open Source Link
                <ExternalLink className="w-3 h-3" aria-hidden="true" />
              </a>
            )}
          </div>

          {/* Stale / Follow-Up Nudge */}
          {stale.isStale && (
            <div className="border border-amber-500/40 bg-amber-500/10 p-4 space-y-3">
              <div className="flex items-center gap-2 ob-mono text-[11px] text-amber-700 dark:text-amber-300">
                <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{stale.label}</span>
              </div>
              <p className="text-[13px] text-[var(--tx2)]">
                {isJob
                  ? "No update logged recently. Send a recruiter follow-up or archive as ghosted."
                  : "Waiting on shortlist/results for a while. Log a follow-up or update status."}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => logFollowUp(entry.id)}
                  className="px-3 py-1.5 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[10.5px] text-[var(--tx)] hover:border-[var(--accent)] hover:text-[var(--accent-text)] transition cursor-pointer"
                >
                  Log Follow-Up
                </button>
                {isJob && (
                  <button
                    type="button"
                    onClick={() => markGhosted(entry.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[10.5px] text-[var(--tx2)] hover:border-rose-500/60 hover:text-rose-400 transition cursor-pointer"
                  >
                    <Ghost className="w-3 h-3" aria-hidden="true" />
                    Mark Ghosted
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Pipeline Stage */}
          <div className="space-y-2.5">
            <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Stage</div>
            <div className="flex flex-wrap gap-1.5">
              {typeStatuses.map((col) => {
                const active = col.name === entry.status;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => updateEntryStatus(entry.id, col.name)}
                    className={`px-3 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.04em] border transition cursor-pointer ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                        : "border-[var(--ln2)] bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                    }`}
                  >
                    {col.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Key Metadata Ledger */}
          <div className="grid grid-cols-2 gap-4 py-4 border-y border-[var(--ln)]">
            <div>
              <div className="ob-mono text-[10.5px] text-[var(--tx3)]">
                {isJob ? "Applied / Waiting" : "Deadline"}
              </div>
              <div className="mt-1.5">
                {isJob ? (
                  <div className="space-y-1">
                    <div className="font-mono text-[12.5px] text-[var(--tx)] tabular-nums">
                      {waiting.label}
                    </div>
                    {entry.deadline && (
                      <span
                        className={`inline-block px-2 py-0.5 text-[10.5px] font-mono font-semibold border ${countdownBadgeClass(
                          countdown.urgency
                        )}`}
                      >
                        OA/Int: {countdown.shortLabel} · {countdown.formattedDate}
                      </span>
                    )}
                  </div>
                ) : entry.deadline ? (
                  <span
                    className={`inline-block px-2 py-0.5 text-[11px] font-mono font-semibold border ${countdownBadgeClass(
                      countdown.urgency
                    )}`}
                  >
                    {countdown.shortLabel} · {countdown.formattedDate}
                  </span>
                ) : (
                  <span className="text-[12.5px] text-[var(--tx3)]">None</span>
                )}
              </div>
            </div>

            <div>
              <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Priority</div>
              <div className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[12.5px] text-[var(--tx)]">
                <span className={`w-2 h-2 rounded-full ${priorityStyle.dot}`} />
                {priorityStyle.label}
              </div>
            </div>

            <div>
              <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Location / Mode</div>
              <div className="mt-1.5 text-[13px] text-[var(--tx)] truncate">
                {[entry.location, entry.mode].filter(Boolean).join(" · ") || "Not specified"}
              </div>
            </div>

            <div>
              <div className="ob-mono text-[10.5px] text-[var(--tx3)]">
                {isHackathon ? "Prize Pool" : "Compensation"}
              </div>
              <div className="mt-1.5 font-mono text-[13px] font-medium tabular-nums text-[var(--tx)] truncate">
                {entry.compensation || "—"}
              </div>
            </div>

            {isHackathon && (entry.team_members || entry.outcome || entry.pitch_url) && (
              <>
                {entry.team_members && (
                  <div>
                    <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Team Members</div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-[var(--tx)]">
                      <Users className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                      {entry.team_members}
                    </div>
                  </div>
                )}
                {entry.outcome && (
                  <div>
                    <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Result / Outcome</div>
                    <div className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-semibold text-emerald-400">
                      <Trophy className="w-3.5 h-3.5" aria-hidden="true" />
                      {entry.outcome}
                    </div>
                  </div>
                )}
                {entry.pitch_url && (
                  <div className="col-span-2">
                    <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Pitch Deck</div>
                    <a
                      href={entry.pitch_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] text-[var(--accent-text)] hover:underline truncate max-w-full"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">{entry.pitch_url}</span>
                    </a>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Summary */}
          {entry.description && (
            <div className="space-y-1.5">
              <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Summary</div>
              <p className="text-[13px] leading-relaxed text-[var(--tx2)] whitespace-pre-line line-clamp-6">
                {entry.description}
              </p>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="ob-mono text-[10.5px] text-[var(--tx3)]">Notes</span>
              {savedNotice && (
                <span className="ob-mono text-[11px] text-[var(--accent-text)]">Saved</span>
              )}
            </div>
            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              rows={4}
              placeholder="Add notes, links, or preparation details..."
              className="w-full border border-[var(--ln2)] bg-[var(--bg)] px-3.5 py-2.5 text-[13.5px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)] resize-y"
            />
            {notesDirty && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  disabled={savingNotes}
                  className="ob-btn !min-h-9 !h-9 !px-4 !text-[12px]"
                >
                  {savingNotes ? "Saving..." : "Save Notes"}
                </button>
              </div>
            )}
          </div>

          {/* Stage History Timeline */}
          <div className="space-y-3 pt-4 border-t border-[var(--ln)]">
            <div className="flex items-center justify-between">
              <div className="ob-mono text-[10.5px] text-[var(--tx3)]">Stage History</div>
              {entry.last_followed_up_at && (
                <span className="font-mono text-[10.5px] text-[var(--accent-text)]">
                  Followed up {entry.last_followed_up_at}
                </span>
              )}
            </div>
            {entry.status_history && entry.status_history.length > 0 ? (
              <ol className="relative border-l border-[var(--ln2)] ml-1.5 pl-4 space-y-2.5">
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
              <div className="space-y-2 text-[12.5px]">
                <div className="flex items-center justify-between">
                  <span className="text-[var(--tx2)]">Created ({entry.extraction_source})</span>
                  <span className="font-mono text-[11.5px] tabular-nums text-[var(--tx)]">
                    {new Date(entry.created_at).toLocaleDateString()}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}
