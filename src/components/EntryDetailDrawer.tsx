"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { countdownBadgeClass, getCountdown, PRIORITY_STYLES } from "@/lib/ui-utils";
import { useTracker } from "./TrackerProvider";

export function EntryDetailDrawer() {
  const {
    entries,
    statuses,
    inspectingEntryId,
    closeInspectDrawer,
    updateEntryStatus,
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
      closeInspectDrawer={closeInspectDrawer}
      updateEntryStatus={updateEntryStatus}
      patchEntry={patchEntry}
      openEditModal={openEditModal}
    />
  );
}

function EntryDetailDrawerInner({
  entry,
  statuses,
  closeInspectDrawer,
  updateEntryStatus,
  patchEntry,
  openEditModal,
}: {
  entry: NonNullable<ReturnType<typeof useTracker>["entries"][number]>;
  statuses: ReturnType<typeof useTracker>["statuses"];
  closeInspectDrawer: () => void;
  updateEntryStatus: ReturnType<typeof useTracker>["updateEntryStatus"];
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

  const typeStatuses = statuses
    .filter((s) => s.type === entry.type)
    .sort((a, b) => a.position - b.position);
  const countdown = getCountdown(entry.deadline);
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
      className="fixed inset-0 z-40 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeInspectDrawer();
      }}
    >
      <aside className="w-full max-w-lg h-full bg-[var(--surface)] border-l border-[var(--hairline)] shadow-2xl flex flex-col">
        {/* Top Bar */}
        <div className="shrink-0 h-13 px-5 border-b border-[var(--hairline)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[11px] font-medium text-[var(--muted)]">
              {shortId}
            </span>
            <span className="text-[var(--hairline-strong)]">/</span>
            <span className="text-xs font-medium text-[var(--foreground)]">
              {entry.type === "hackathon" ? "Hackathon" : "Job"}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs">
            {entry.url && (
              <a
                href={entry.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-[var(--muted)] hover:text-[var(--foreground)] transition"
              >
                Source
              </a>
            )}
            <button
              type="button"
              onClick={() => {
                closeInspectDrawer();
                openEditModal(entry);
              }}
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition cursor-pointer"
            >
              Edit
            </button>
            <Link
              href={`/entries/${entry.id}`}
              onClick={closeInspectDrawer}
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition"
            >
              Full page
            </Link>
            <button
              type="button"
              onClick={closeInspectDrawer}
              className="text-[var(--muted)] hover:text-[var(--foreground)] transition cursor-pointer font-mono"
            >
              Close
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-7">
          <div>
            <h2 className="ob-condensed text-[30px] sm:text-[36px] leading-[1.02] text-[var(--tx)]">
              {entry.title}
            </h2>
            <p className="text-[15px] text-[var(--tx2)] mt-2">
              {entry.organization || "—"}
              {entry.platform ? ` / ${entry.platform}` : ""}
              {entry.role_or_theme ? ` / ${entry.role_or_theme}` : ""}
            </p>
          </div>

          {/* Pipeline Stage */}
          <div className="space-y-2">
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
              Stage
            </div>
            <div className="flex flex-wrap gap-1.5">
              {typeStatuses.map((col) => {
                const active = col.name === entry.status;
                return (
                  <button
                    key={col.id}
                    type="button"
                    onClick={() => updateEntryStatus(entry.id, col.name)}
                    className={`px-3 py-1.5 text-[12px] font-bold uppercase tracking-[0.04em] border transition cursor-pointer ${
                      active
                        ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
                        : "border-[var(--ln2)] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                    }`}
                  >
                    {col.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Key Metadata Ledger */}
          <div className="grid grid-cols-2 gap-4 py-4 border-y border-[var(--hairline)]">
            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                Deadline
              </div>
              <div className="mt-1">
                {entry.deadline ? (
                  <span
                    className={`inline-block px-2 py-0.5 rounded text-[11px] font-medium border ${countdownBadgeClass(
                      countdown.urgency
                    )}`}
                  >
                    {countdown.shortLabel} · {countdown.formattedDate}
                  </span>
                ) : (
                  <span className="text-xs text-[var(--muted)]">None</span>
                )}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                Priority
              </div>
              <div className="mt-1 text-xs font-medium text-[var(--foreground)]">
                {priorityStyle.label}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                Location
              </div>
              <div className="mt-1 text-xs text-[var(--foreground)] truncate">
                {entry.location || entry.mode || "Not specified"}
              </div>
            </div>

            <div>
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                {entry.type === "hackathon" ? "Prize Pool" : "Compensation"}
              </div>
              <div className="mt-1 text-xs font-medium tabular-nums text-[var(--foreground)] truncate">
                {entry.compensation || "—"}
              </div>
            </div>
          </div>

          {/* Summary */}
          {entry.description && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                Summary
              </div>
              <p className="text-xs leading-relaxed text-[var(--muted)] whitespace-pre-line line-clamp-6">
                {entry.description}
              </p>
            </div>
          )}

          {/* Notes */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
                Notes
              </span>
              {savedNotice && (
                <span className="text-[11px] font-medium text-[var(--accent)]">
                  Saved
                </span>
              )}
            </div>
            <textarea
              value={notesDraft}
              onChange={(e) => setNotesDraft(e.target.value)}
              rows={4}
              placeholder="Add notes, links, or preparation details..."
              className="w-full rounded-lg border border-[var(--hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-xs text-[var(--foreground)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--hairline-strong)] resize-y"
            />
            {notesDirty && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={handleSaveNotes}
                  disabled={savingNotes}
                  className="ob-btn"
                >
                  {savingNotes ? "Saving..." : "Save Notes"}
                </button>
              </div>
            )}
          </div>

          {/* Timeline */}
          <div className="space-y-2.5 pt-4 border-t border-[var(--hairline)]">
            <div className="text-[10px] font-mono uppercase tracking-[0.12em] text-[var(--muted)]">
              Timeline
            </div>
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">Updated</span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--foreground)]">
                  {new Date(entry.updated_at).toLocaleDateString()}
                </span>
              </div>
              {entry.applied_at && (
                <div className="flex items-center justify-between">
                  <span className="text-[var(--muted)]">Applied</span>
                  <span className="font-mono text-[11px] tabular-nums text-[var(--foreground)]">
                    {entry.applied_at}
                  </span>
                </div>
              )}
              <div className="flex items-center justify-between">
                <span className="text-[var(--muted)]">Created ({entry.extraction_source})</span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--foreground)]">
                  {new Date(entry.created_at).toLocaleDateString()}
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
