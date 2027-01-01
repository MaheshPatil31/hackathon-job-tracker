"use client";

import React, { useEffect, useState } from "react";
import { ArrowRight, Mail, Sparkles } from "lucide-react";
import type { ExtractedPayload, StatusColumn, TrackerEntry } from "@/lib/types";
import { ObsidianSelect } from "./ObsidianSelect";
import { useTracker } from "./TrackerProvider";

export function EmailUpdateModal() {
  const { emailUpdateEntry, statuses, closeEmailUpdateModal, patchEntry } = useTracker();
  if (!emailUpdateEntry) return null;

  return (
    <EmailUpdateModalInner
      key={`${emailUpdateEntry.id}-${emailUpdateEntry.updated_at}`}
      entry={emailUpdateEntry}
      statuses={statuses}
      onClose={closeEmailUpdateModal}
      onApply={patchEntry}
    />
  );
}

function EmailUpdateModalInner({
  entry,
  statuses,
  onClose,
  onApply,
}: {
  entry: TrackerEntry;
  statuses: StatusColumn[];
  onClose: () => void;
  onApply: (entryId: string, patch: Record<string, unknown>) => Promise<TrackerEntry | null>;
}) {
  const isJob = entry.type === "job";
  const typeStatuses = statuses
    .filter((s) => s.type === entry.type)
    .sort((a, b) => a.position - b.position);

  const [rawText, setRawText] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState("");
  const [extracted, setExtracted] = useState<ExtractedPayload | null>(null);

  // Editable diff fields
  const [applyStatus, setApplyStatus] = useState(false);
  const [nextStatus, setNextStatus] = useState(entry.status);
  const [applyDeadline, setApplyDeadline] = useState(false);
  const [nextDeadline, setNextDeadline] = useState(entry.deadline ?? "");
  const [applyPitchUrl, setApplyPitchUrl] = useState(false);
  const [nextPitchUrl, setNextPitchUrl] = useState("");
  const [applySubmissionUrl, setApplySubmissionUrl] = useState(false);
  const [nextSubmissionUrl, setNextSubmissionUrl] = useState("");
  const [applyTeam, setApplyTeam] = useState(false);
  const [nextTeam, setNextTeam] = useState("");
  const [applyOutcome, setApplyOutcome] = useState(false);
  const [nextOutcome, setNextOutcome] = useState("");
  const [appendNote, setAppendNote] = useState(true);
  const [noteSnippet, setNoteSnippet] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const handleAnalyze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rawText.trim().length < 20) {
      setError("Paste at least a couple lines from the email or portal update.");
      return;
    }
    setError("");
    setAnalyzing(true);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rawText: rawText.trim(),
          url: entry.url || undefined,
          forceType: entry.type,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not analyze update text.");
      const ex = json.extracted as ExtractedPayload;
      setExtracted(ex);

      const validSuggested =
        ex.suggested_status && typeStatuses.some((s) => s.name === ex.suggested_status)
          ? ex.suggested_status
          : null;
      if (validSuggested && validSuggested !== entry.status) {
        setNextStatus(validSuggested);
        setApplyStatus(true);
      } else {
        setNextStatus(entry.status);
        setApplyStatus(false);
      }

      if (ex.deadline && ex.deadline !== entry.deadline) {
        setNextDeadline(ex.deadline);
        setApplyDeadline(true);
      } else {
        setNextDeadline(entry.deadline ?? "");
        setApplyDeadline(false);
      }

      if (ex.pitch_url && ex.pitch_url !== entry.pitch_url) {
        setNextPitchUrl(ex.pitch_url);
        setApplyPitchUrl(true);
      } else {
        setNextPitchUrl("");
        setApplyPitchUrl(false);
      }

      if (ex.submission_url && ex.submission_url !== entry.submission_url) {
        setNextSubmissionUrl(ex.submission_url);
        setApplySubmissionUrl(true);
      } else {
        setNextSubmissionUrl("");
        setApplySubmissionUrl(false);
      }

      if (ex.team_members && ex.team_members !== entry.team_members) {
        setNextTeam(ex.team_members);
        setApplyTeam(true);
      } else {
        setNextTeam("");
        setApplyTeam(false);
      }

      if (ex.outcome && ex.outcome !== entry.outcome) {
        setNextOutcome(ex.outcome);
        setApplyOutcome(true);
      } else {
        setNextOutcome("");
        setApplyOutcome(false);
      }

      const today = new Date().toISOString().slice(0, 10);
      const summary = (ex.description || rawText.trim().replace(/\s+/g, " ")).slice(0, 260);
      setNoteSnippet(`[${today} Update] ${summary}`);
      setAppendNote(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to analyze update.");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleApply = async () => {
    const patch: Record<string, unknown> = {};
    if (applyStatus && nextStatus && nextStatus !== entry.status) {
      patch.status = nextStatus;
    }
    if (applyDeadline && nextDeadline) {
      patch.deadline = nextDeadline;
    }
    if (applyPitchUrl && nextPitchUrl.trim()) {
      patch.pitch_url = nextPitchUrl.trim();
    }
    if (applySubmissionUrl && nextSubmissionUrl.trim()) {
      patch.submission_url = nextSubmissionUrl.trim();
    }
    if (applyTeam && nextTeam.trim()) {
      patch.team_members = nextTeam.trim();
    }
    if (applyOutcome && nextOutcome.trim()) {
      patch.outcome = nextOutcome.trim();
    }
    if (appendNote && noteSnippet.trim()) {
      patch.notes = entry.notes
        ? `${entry.notes.trim()}\n\n${noteSnippet.trim()}`
        : noteSnippet.trim();
    }

    if (Object.keys(patch).length === 0) {
      setError("Select at least one change to apply.");
      return;
    }

    setApplying(true);
    setError("");
    try {
      const updated = await onApply(entry.id, patch);
      if (!updated) throw new Error("Could not update entry.");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to apply update.");
    } finally {
      setApplying(false);
    }
  };

  const selectedStatusCol = typeStatuses.find((s) => s.name === nextStatus);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-6"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Update Entry from Email or Text"
        className="w-full max-w-[680px] max-h-[min(88vh,700px)] bg-[var(--sf1)] border border-[var(--ln2)] border-t-2 border-t-[var(--accent)] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Header */}
        <div className="shrink-0 px-6 py-4 border-b border-[var(--ln)] bg-[var(--bg)]/60 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2 ob-mono text-[11px] text-[var(--accent-text)]">
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Update Existing {isJob ? "Job" : "Hackathon"}</span>
            </div>
            <h2 className="ob-condensed text-[24px] leading-tight text-[var(--tx)] truncate mt-1">
              {entry.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="ob-mono text-[var(--tx2)] hover:text-[var(--tx)] px-2 py-1 cursor-pointer shrink-0"
          >
            ESC
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">
          {!extracted ? (
            <form onSubmit={handleAnalyze} className="space-y-4">
              <p className="text-[14px] text-[var(--tx2)] leading-relaxed">
                Paste a recruiter email, OA invite, hackathon shortlist confirmation, or rejection notice. TrackForge will preview stage, date, and note changes before saving.
              </p>

              <textarea
                rows={7}
                autoFocus
                value={rawText}
                onChange={(e) => {
                  setRawText(e.target.value);
                  if (error) setError("");
                }}
                placeholder={
                  isJob
                    ? "e.g., Hi Mahesh, please complete your HackerRank Online Assessment by Jan 18, 2027..."
                    : "e.g., Congratulations! Your team has been shortlisted for the offline finale on Feb 20..."
                }
                className="w-full border border-[var(--ln2)] bg-[var(--bg)] px-3.5 py-2.5 text-[14px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)] resize-y"
              />

              {error && <p className="text-[13px] text-rose-400 font-medium">{error}</p>}

              <div className="flex items-center justify-end gap-3 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="ob-btn ob-btn-ghost !min-h-10 !h-10 !px-4 !text-[12px]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={analyzing || rawText.trim().length < 20}
                  className="ob-btn !min-h-10 !h-10 !px-5 !text-[12px]"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  {analyzing ? "Analyzing..." : "Analyze Update"}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--ln)]">
                <span className="ob-mono text-[11px] text-[var(--accent-text)]">
                  Preview Changes Before Applying
                </span>
                <button
                  type="button"
                  onClick={() => setExtracted(null)}
                  className="ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] underline cursor-pointer"
                >
                  Edit Pasted Text
                </button>
              </div>

              {/* Stage Change Row */}
              <div className="border border-[var(--ln2)] bg-[var(--bg)] p-4 space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyStatus}
                    onChange={(e) => setApplyStatus(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span className="ob-mono text-[11px] text-[var(--tx)]">Update Stage</span>
                  {selectedStatusCol?.auto_archive && applyStatus && (
                    <span className="px-2 py-0.5 border border-rose-500/40 bg-rose-500/10 ob-mono text-[10px] text-rose-400">
                      Auto-Archives
                    </span>
                  )}
                </label>

                <div className="flex flex-wrap items-center gap-3 pl-6">
                  <span className="px-2.5 py-1 border border-[var(--ln)] bg-[var(--sf1)] ob-mono text-[11px] text-[var(--tx2)]">
                    {entry.status}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                  <ObsidianSelect
                    ariaLabel="New stage"
                    value={nextStatus}
                    onChange={(val) => {
                      setNextStatus(val);
                      if (val !== entry.status) setApplyStatus(true);
                    }}
                    options={typeStatuses.map((s) => ({
                      value: s.name,
                      label: s.auto_archive ? `${s.name} (Auto-Archive)` : s.name,
                    }))}
                  />
                </div>
              </div>

              {/* Date Change Row */}
              <div className="border border-[var(--ln2)] bg-[var(--bg)] p-4 space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={applyDeadline}
                    onChange={(e) => setApplyDeadline(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span className="ob-mono text-[11px] text-[var(--tx)]">
                    {isJob ? "Set OA / Interview Date" : "Update Deadline"}
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-3 pl-6">
                  <span className="font-mono text-[12px] text-[var(--tx2)]">
                    {entry.deadline || "None"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--tx3)]" aria-hidden="true" />
                  <input
                    type="date"
                    value={nextDeadline}
                    onChange={(e) => {
                      setNextDeadline(e.target.value);
                      if (e.target.value) setApplyDeadline(true);
                    }}
                    className="h-9 border border-[var(--ln2)] bg-[var(--sf1)] px-3 text-[13px] text-[var(--tx)] focus:outline-none focus:border-[var(--accent)]"
                  />
                </div>
              </div>

              {/* Optional Hackathon Extracted Fields */}
              {!isJob && (nextPitchUrl || nextSubmissionUrl || nextTeam || nextOutcome) && (
                <div className="border border-[var(--ln2)] bg-[var(--bg)] p-4 space-y-3">
                  <div className="ob-mono text-[11px] text-[var(--tx2)]">
                    Detected Hackathon Fields
                  </div>
                  {nextPitchUrl && (
                    <label className="flex items-start gap-2.5 text-[13px] text-[var(--tx)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyPitchUrl}
                        onChange={(e) => setApplyPitchUrl(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[var(--accent)]"
                      />
                      <span className="truncate">
                        <strong className="text-[var(--tx2)]">Pitch Deck:</strong> {nextPitchUrl}
                      </span>
                    </label>
                  )}
                  {nextSubmissionUrl && (
                    <label className="flex items-start gap-2.5 text-[13px] text-[var(--tx)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applySubmissionUrl}
                        onChange={(e) => setApplySubmissionUrl(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[var(--accent)]"
                      />
                      <span className="truncate">
                        <strong className="text-[var(--tx2)]">Repo / Submission:</strong>{" "}
                        {nextSubmissionUrl}
                      </span>
                    </label>
                  )}
                  {nextTeam && (
                    <label className="flex items-start gap-2.5 text-[13px] text-[var(--tx)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyTeam}
                        onChange={(e) => setApplyTeam(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[var(--accent)]"
                      />
                      <span>
                        <strong className="text-[var(--tx2)]">Team:</strong> {nextTeam}
                      </span>
                    </label>
                  )}
                  {nextOutcome && (
                    <label className="flex items-start gap-2.5 text-[13px] text-[var(--tx)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyOutcome}
                        onChange={(e) => setApplyOutcome(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-[var(--accent)]"
                      />
                      <span>
                        <strong className="text-[var(--tx2)]">Outcome:</strong> {nextOutcome}
                      </span>
                    </label>
                  )}
                </div>
              )}

              {/* Append Timestamped Note */}
              <div className="border border-[var(--ln2)] bg-[var(--bg)] p-4 space-y-2.5">
                <label className="flex items-center gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={appendNote}
                    onChange={(e) => setAppendNote(e.target.checked)}
                    className="w-4 h-4 accent-[var(--accent)]"
                  />
                  <span className="ob-mono text-[11px] text-[var(--tx)]">
                    Append Summary to Notes
                  </span>
                </label>
                {appendNote && (
                  <textarea
                    rows={3}
                    value={noteSnippet}
                    onChange={(e) => setNoteSnippet(e.target.value)}
                    className="w-full border border-[var(--ln2)] bg-[var(--sf1)] px-3 py-2 text-[13px] text-[var(--tx)] focus:outline-none focus:border-[var(--accent)] resize-y"
                  />
                )}
              </div>

              {error && <p className="text-[13px] text-rose-400 font-medium">{error}</p>}
            </div>
          )}
        </div>

        {/* Footer for Diff Preview */}
        {extracted && (
          <div className="shrink-0 px-6 py-4 border-t border-[var(--ln)] bg-[var(--bg)]/60 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="ob-btn ob-btn-ghost !min-h-10 !h-10 !px-4 !text-[12px]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={applying}
              onClick={handleApply}
              className="ob-btn !min-h-10 !h-10 !px-5 !text-[12px]"
            >
              {applying ? "Applying..." : "Apply Update"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
