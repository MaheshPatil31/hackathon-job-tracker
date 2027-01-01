"use client";

import React, { useEffect, useMemo, useState } from "react";
import type {
  EntryType,
  ExtractedPayload,
  Priority,
  StatusColumn,
  TrackerEntry,
} from "@/lib/types";
import { findDuplicateEntry } from "@/lib/ui-utils";
import { ObsidianSelect } from "./ObsidianSelect";

interface EntryPreviewModalProps {
  open: boolean;
  initialData: Partial<ExtractedPayload> | null;
  editingEntry?: TrackerEntry | null;
  existingEntries?: TrackerEntry[];
  statuses: StatusColumn[];
  onClose: () => void;
  onSaved: (entry: TrackerEntry, isEdit: boolean) => void;
}

type ModalTab = "essentials" | "details" | "paste";

const INPUT_CLASS =
  "w-full h-10 border border-[var(--ln2)] bg-[var(--bg)] px-3.5 text-[14px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)] transition-colors";

const TEXTAREA_CLASS =
  "w-full border border-[var(--ln2)] bg-[var(--bg)] px-3.5 py-2.5 text-[14px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)] transition-colors resize-y";

const LABEL_CLASS = "block ob-mono text-[11px] text-[var(--tx2)] mb-1.5";

export function EntryPreviewModal(props: EntryPreviewModalProps) {
  if (!props.open) return null;
  const formKey = props.editingEntry
    ? `edit-${props.editingEntry.id}-${props.editingEntry.updated_at}`
    : `new-${props.initialData?.url ?? ""}-${props.initialData?.title ?? ""}-${props.initialData?.type ?? ""}-${props.initialData?.warning ?? ""}`;
  return <EntryPreviewModalInner key={formKey} {...props} />;
}

function EntryPreviewModalInner({
  initialData,
  editingEntry,
  existingEntries = [],
  statuses,
  onClose,
  onSaved,
}: EntryPreviewModalProps) {
  const isEdit = Boolean(editingEntry);
  const [updatingExisting, setUpdatingExisting] = useState(false);

  const getDefaultStatusForType = (t: EntryType) => {
    const list = statuses.filter((s) => s.type === t && !s.auto_archive);
    return list.find((s) => s.name === "Applied")?.name ?? list[0]?.name ?? "Applied";
  };

  const resolveInitialStatus = (t: EntryType, suggested?: string) => {
    const valid = statuses.filter((s) => s.type === t);
    if (suggested && valid.some((s) => s.name === suggested)) {
      return suggested;
    }
    return getDefaultStatusForType(t);
  };

  const d = initialData ?? {};
  const initialType: EntryType = editingEntry?.type ?? d.type ?? "job";

  const [activeTab, setActiveTab] = useState<ModalTab>(
    !editingEntry && d.warning && !d.title ? "paste" : "essentials"
  );
  const [type, setType] = useState<EntryType>(initialType);
  const [title, setTitle] = useState(editingEntry?.title ?? d.title ?? "");
  const [organization, setOrganization] = useState(
    editingEntry?.organization ?? d.organization ?? ""
  );
  const [url, setUrl] = useState(editingEntry?.url ?? d.url ?? "");
  const [platform, setPlatform] = useState(editingEntry?.platform ?? d.platform ?? "");
  const [status, setStatus] = useState(
    editingEntry?.status ?? resolveInitialStatus(initialType, d.suggested_status)
  );
  const [priority, setPriority] = useState<Priority>(editingEntry?.priority ?? "medium");
  const [appliedAt, setAppliedAt] = useState(
    editingEntry?.applied_at ?? new Date().toISOString().slice(0, 10)
  );
  const [deadline, setDeadline] = useState(editingEntry?.deadline ?? d.deadline ?? "");
  const [eventStart, setEventStart] = useState(editingEntry?.event_start ?? d.event_start ?? "");
  const [eventEnd, setEventEnd] = useState(editingEntry?.event_end ?? d.event_end ?? "");
  const [location, setLocation] = useState(editingEntry?.location ?? d.location ?? "");
  const [mode, setMode] = useState(editingEntry?.mode ?? d.mode ?? "");
  const [compensation, setCompensation] = useState(
    editingEntry?.compensation ?? d.compensation ?? ""
  );
  const [roleOrTheme, setRoleOrTheme] = useState(
    editingEntry?.role_or_theme ?? d.role_or_theme ?? ""
  );
  const [teamSize, setTeamSize] = useState(editingEntry?.team_size ?? d.team_size ?? "");
  const [eligibility, setEligibility] = useState(
    editingEntry?.eligibility ?? d.eligibility ?? ""
  );
  const [tags, setTags] = useState<string[]>(editingEntry?.tags ?? d.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [description, setDescription] = useState(
    editingEntry?.description ?? d.description ?? ""
  );
  const [requirementsText, setRequirementsText] = useState(
    (editingEntry?.requirements ?? d.requirements ?? []).join("\n")
  );
  const [notes, setNotes] = useState(editingEntry?.notes ?? "");
  const [submissionUrl, setSubmissionUrl] = useState(
    editingEntry?.submission_url ?? d.submission_url ?? ""
  );
  const [pitchUrl, setPitchUrl] = useState(editingEntry?.pitch_url ?? d.pitch_url ?? "");
  const [teamMembers, setTeamMembers] = useState(
    editingEntry?.team_members ?? d.team_members ?? ""
  );
  const [outcome, setOutcome] = useState(editingEntry?.outcome ?? d.outcome ?? "");
  const [logoUrl] = useState(editingEntry?.logo_url ?? d.logo_url ?? "");
  const [extractionSource, setExtractionSource] = useState<
    "scraper" | "scraper+ai" | "text" | "text+ai" | "manual"
  >(editingEntry?.extraction_source ?? d.extraction_source ?? "manual");
  const [warning, setWarning] = useState<string | undefined>(
    editingEntry ? undefined : d.warning
  );
  const [confidence, setConfidence] = useState<number | undefined>(
    editingEntry ? undefined : d.confidence
  );

  const [pastedText, setPastedText] = useState("");
  const [extractingText, setExtractingText] = useState(false);
  const [reextractingUrl, setReextractingUrl] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const availableStatuses = statuses.filter((s) => s.type === type);

  const duplicateMatch = useMemo(() => {
    if (isEdit || existingEntries.length === 0) return null;
    return findDuplicateEntry(existingEntries, { url, title, organization, type });
  }, [isEdit, existingEntries, url, title, organization, type]);

  const handleUpdateExistingMatch = async () => {
    if (!duplicateMatch) return;
    setUpdatingExisting(true);
    setError("");
    try {
      const today = new Date().toISOString().slice(0, 10);
      const patch: Record<string, unknown> = {};
      if (status && status !== duplicateMatch.status) patch.status = status;
      if (deadline) patch.deadline = deadline;
      if (compensation && !duplicateMatch.compensation) patch.compensation = compensation;
      if (location && !duplicateMatch.location) patch.location = location;
      if (mode && !duplicateMatch.mode) patch.mode = mode;
      if (pitchUrl) patch.pitch_url = pitchUrl;
      if (submissionUrl) patch.submission_url = submissionUrl;
      if (teamMembers) patch.team_members = teamMembers;
      if (outcome) patch.outcome = outcome;
      const incomingNote = (notes || description).trim();
      if (incomingNote) {
        const snippet = `[${today} Update] ${incomingNote.slice(0, 260)}`;
        patch.notes = duplicateMatch.notes
          ? `${duplicateMatch.notes.trim()}\n\n${snippet}`
          : snippet;
      }

      const res = await fetch(`/api/entries/${duplicateMatch.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not update existing entry");
      onSaved(json.entry as TrackerEntry, true);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update existing entry");
    } finally {
      setUpdatingExisting(false);
    }
  };

  const extraFieldsFilled = [
    eventStart,
    eventEnd,
    roleOrTheme,
    teamSize,
    teamMembers,
    pitchUrl,
    outcome,
    eligibility,
    description,
    requirementsText,
    notes,
    submissionUrl,
    tags.length > 0 ? "1" : "",
  ].filter(Boolean).length;

  const handleTypeSwitch = (newType: EntryType) => {
    setType(newType);
    const validForNew = statuses.filter((s) => s.type === newType);
    if (!validForNew.some((s) => s.name === status)) {
      setStatus(getDefaultStatusForType(newType));
    }
  };

  const addTag = () => {
    const cleaned = tagInput.trim();
    if (!cleaned) return;
    if (!tags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTags([...tags, cleaned]);
    }
    setTagInput("");
  };

  const applyExtractedFields = (ex: ExtractedPayload) => {
    setType(ex.type);
    if (ex.title) setTitle(ex.title);
    if (ex.organization) setOrganization(ex.organization);
    if (ex.platform && ex.platform !== "Pasted Text") setPlatform(ex.platform);
    if (ex.deadline) setDeadline(ex.deadline);
    if (ex.event_start) setEventStart(ex.event_start);
    if (ex.event_end) setEventEnd(ex.event_end);
    if (ex.location) setLocation(ex.location);
    if (ex.mode) setMode(ex.mode);
    if (ex.compensation) setCompensation(ex.compensation);
    if (ex.role_or_theme) setRoleOrTheme(ex.role_or_theme);
    if (ex.team_size) setTeamSize(ex.team_size);
    if (ex.eligibility) setEligibility(ex.eligibility);
    if (ex.tags?.length) setTags(ex.tags);
    if (ex.description) setDescription(ex.description);
    if (ex.requirements?.length) setRequirementsText(ex.requirements.join("\n"));
    if (ex.pitch_url) setPitchUrl(ex.pitch_url);
    if (ex.submission_url) setSubmissionUrl(ex.submission_url);
    if (ex.team_members) setTeamMembers(ex.team_members);
    if (ex.outcome) setOutcome(ex.outcome);
    setExtractionSource(ex.extraction_source);
    setConfidence(ex.confidence);
    setWarning(ex.warning);

    const validForNew = statuses.filter((s) => s.type === ex.type);
    if (ex.suggested_status && validForNew.some((s) => s.name === ex.suggested_status)) {
      setStatus(ex.suggested_status);
    } else if (!validForNew.some((s) => s.name === status)) {
      setStatus(getDefaultStatusForType(ex.type));
    }
  };

  const handleReextractUrl = async () => {
    if (!url.trim()) return;
    setError("");
    setReextractingUrl(true);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Re-extraction failed");
      applyExtractedFields(json.extracted as ExtractedPayload);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to re-extract from link");
    } finally {
      setReextractingUrl(false);
    }
  };

  const handleExtractFromPastedText = async () => {
    if (pastedText.trim().length < 20) {
      setError("Paste at least a couple sentences from the job or hackathon page.");
      return;
    }
    setError("");
    setExtractingText(true);
    try {
      const res = await fetch("/api/extract", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, rawText: pastedText }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Extraction failed");
      applyExtractedFields(json.extracted as ExtractedPayload);
      setActiveTab("essentials");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to parse pasted text");
    } finally {
      setExtractingText(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError("Title is required.");
      setActiveTab("essentials");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const payload = {
        type,
        title: title.trim(),
        organization: organization.trim(),
        url: url.trim(),
        platform: platform.trim(),
        status: status || getDefaultStatusForType(type),
        priority,
        applied_at: appliedAt || null,
        deadline: deadline || null,
        event_start: eventStart || null,
        event_end: eventEnd || null,
        location: location.trim(),
        mode: mode.trim(),
        compensation: compensation.trim(),
        role_or_theme: roleOrTheme.trim(),
        team_size: teamSize.trim(),
        eligibility: eligibility.trim(),
        tags,
        description: description.trim(),
        requirements: requirementsText
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean),
        notes: notes.trim(),
        submission_url: submissionUrl.trim(),
        pitch_url: pitchUrl.trim(),
        team_members: teamMembers.trim(),
        outcome: outcome.trim(),
        logo_url: logoUrl.trim(),
        extraction_source: extractionSource,
      };

      const endpoint = isEdit ? `/api/entries/${editingEntry!.id}` : "/api/entries";
      const method = isEdit ? "PATCH" : "POST";
      const res = await fetch(endpoint, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to save entry");
      onSaved(json.entry as TrackerEntry, isEdit);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save entry");
    } finally {
      setSaving(false);
    }
  };

  const sourceLabel: Record<typeof extractionSource, string> = {
    scraper: "Smart Scraper",
    "scraper+ai": "Scraper + AI",
    text: "From Pasted Text",
    "text+ai": "Text + AI",
    manual: "Manual Entry",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 sm:p-6">
      <div className="fixed inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit Entry" : "Add New Entry"}
        className="relative z-10 bg-[var(--sf1)] w-full max-w-[760px] max-h-[min(88vh,740px)] border border-[var(--ln2)] border-t-2 border-t-[var(--accent)] shadow-2xl flex flex-col overflow-hidden"
      >
        {/* Pinned Header */}
        <div className="shrink-0 px-6 py-4 border-b border-[var(--ln)] flex items-center justify-between gap-4 bg-[var(--bg)]/60">
          <div className="min-w-0">
            <h2 className="ob-condensed text-[26px] leading-none text-[var(--tx)] truncate">
              {isEdit
                ? "Edit Entry"
                : title
                ? "Review Extracted Details"
                : "Add New Entry"}
            </h2>
            <div className="flex items-center gap-2.5 mt-1.5 ob-mono text-[11px] text-[var(--accent-text)]">
              <span>{sourceLabel[extractionSource]}</span>
              {confidence ? (
                <span className="text-[var(--tx2)]">
                  / {Math.round(confidence * 100)}% Match
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {url.trim() && (
              <button
                type="button"
                onClick={handleReextractUrl}
                disabled={reextractingUrl}
                className="px-2.5 py-1 border border-[var(--ln2)] bg-[var(--bg)] ob-mono text-[11px] text-[var(--tx2)] hover:text-[var(--tx)] hover:border-[var(--tx)] transition cursor-pointer disabled:opacity-50"
              >
                {reextractingUrl ? "Re-extracting..." : "Re-extract"}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="ob-mono text-[var(--tx2)] hover:text-[var(--tx)] px-2 py-1 transition cursor-pointer shrink-0"
              aria-label="Close modal"
            >
              ESC
            </button>
          </div>
        </div>

        {/* Pinned Tabs */}
        <div className="shrink-0 px-6 border-b border-[var(--ln)] flex items-center gap-6 bg-[var(--sf1)]">
          <button
            type="button"
            onClick={() => setActiveTab("essentials")}
            className={`py-3 text-[12.5px] font-bold uppercase tracking-[0.06em] border-b-2 transition cursor-pointer ${
              activeTab === "essentials"
                ? "border-[var(--accent)] text-[var(--tx)]"
                : "border-transparent text-[var(--tx2)] hover:text-[var(--tx)]"
            }`}
          >
            Essentials
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={`py-3 text-[12.5px] font-bold uppercase tracking-[0.06em] border-b-2 transition cursor-pointer inline-flex items-center gap-2 ${
              activeTab === "details"
                ? "border-[var(--accent)] text-[var(--tx)]"
                : "border-transparent text-[var(--tx2)] hover:text-[var(--tx)]"
            }`}
          >
            <span>Details &amp; Notes</span>
            {extraFieldsFilled > 0 && (
              <span className="px-1.5 py-0.5 bg-[var(--sf2)] border border-[var(--ln)] font-mono text-[10px] text-[var(--accent-text)] tabular-nums leading-none">
                {extraFieldsFilled}
              </span>
            )}
          </button>

          {!isEdit && (
            <button
              type="button"
              onClick={() => setActiveTab("paste")}
              className={`py-3 text-[12.5px] font-bold uppercase tracking-[0.06em] border-b-2 transition cursor-pointer inline-flex items-center gap-2 ${
                activeTab === "paste"
                  ? "border-[var(--accent)] text-[var(--tx)]"
                  : "border-transparent text-[var(--tx2)] hover:text-[var(--tx)]"
              }`}
            >
              <span>Paste Page Text</span>
              {warning && <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />}
            </button>
          )}
        </div>

        {/* Scrollable Body + Pinned Footer */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5 space-y-5">
            {duplicateMatch && (
              <div className="border border-[var(--accent)]/60 bg-[var(--accent)]/10 px-4 py-3 text-[13px] text-[var(--tx)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="ob-mono text-[10.5px] text-[var(--accent-text)]">
                    Existing Entry Matched
                  </div>
                  <p className="mt-0.5 truncate">
                    <strong>{duplicateMatch.title}</strong> ({duplicateMatch.status}
                    {duplicateMatch.is_archived ? " · Archived" : ""})
                  </p>
                </div>
                <button
                  type="button"
                  disabled={updatingExisting}
                  onClick={handleUpdateExistingMatch}
                  className="ob-btn !min-h-8 !h-8 !px-3.5 !text-[11px] shrink-0"
                >
                  {updatingExisting ? "Updating..." : "Update Existing Instead"}
                </button>
              </div>
            )}

            {warning && activeTab !== "paste" && (
              <div className="border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-[13px] text-amber-200 flex items-center justify-between gap-4">
                <p className="leading-snug">{warning}</p>
                <div className="flex items-center gap-3 shrink-0">
                  {url.trim() && (
                    <button
                      type="button"
                      disabled={reextractingUrl}
                      onClick={handleReextractUrl}
                      className="ob-mono text-amber-300 underline cursor-pointer disabled:opacity-50"
                    >
                      {reextractingUrl ? "Retrying..." : "Re-extract"}
                    </button>
                  )}
                  {!isEdit && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("paste")}
                      className="ob-mono text-amber-300 underline cursor-pointer"
                    >
                      Paste Text
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeTab === "essentials" && (
              <div className="space-y-4 pb-2">
                {/* Category, Status, Priority */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>Category</label>
                    <div className="grid grid-cols-2 h-10 bg-[var(--bg)] border border-[var(--ln2)] p-0.5">
                      <button
                        type="button"
                        onClick={() => handleTypeSwitch("hackathon")}
                        className={`text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                          type === "hackathon"
                            ? "bg-[var(--accent)] text-[var(--on-accent)]"
                            : "text-[var(--tx2)] hover:text-[var(--tx)]"
                        }`}
                      >
                        Hackathon
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTypeSwitch("job")}
                        className={`text-[12px] font-bold uppercase tracking-[0.04em] transition cursor-pointer ${
                          type === "job"
                            ? "bg-[var(--accent)] text-[var(--on-accent)]"
                            : "text-[var(--tx2)] hover:text-[var(--tx)]"
                        }`}
                      >
                        Job
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>Status</label>
                    <ObsidianSelect
                      ariaLabel="Status"
                      value={status}
                      onChange={setStatus}
                      className="w-full"
                      buttonClassName="w-full h-10 px-3.5 border border-[var(--ln2)] bg-[var(--bg)] text-[14px] font-medium text-[var(--tx)] inline-flex items-center justify-between gap-2 hover:border-[var(--tx)] focus:outline-none focus:border-[var(--accent)] cursor-pointer transition"
                      options={availableStatuses.map((s) => ({
                        value: s.name,
                        label: s.name,
                      }))}
                    />
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>Priority</label>
                    <ObsidianSelect
                      ariaLabel="Priority"
                      value={priority}
                      onChange={(v) => setPriority(v as Priority)}
                      className="w-full"
                      buttonClassName="w-full h-10 px-3.5 border border-[var(--ln2)] bg-[var(--bg)] text-[14px] font-medium text-[var(--tx)] inline-flex items-center justify-between gap-2 hover:border-[var(--tx)] focus:outline-none focus:border-[var(--accent)] cursor-pointer transition"
                      options={[
                        { value: "high", label: "High Priority" },
                        { value: "medium", label: "Medium Priority" },
                        { value: "low", label: "Low Priority" },
                      ]}
                    />
                  </div>
                </div>

                {/* Title & Organization */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Hackathon Name *" : "Job Title / Role *"}
                    </label>
                    <input
                      type="text"
                      required
                      autoFocus={!isEdit}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder={
                        type === "hackathon"
                          ? "e.g., Global AI Buildathon 2027"
                          : "e.g., Software Engineer, Frontend"
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Organizer / Host" : "Company"}
                    </label>
                    <input
                      type="text"
                      value={organization}
                      onChange={(e) => setOrganization(e.target.value)}
                      placeholder={
                        type === "hackathon" ? "e.g., MLH / Google / ETHGlobal" : "e.g., Stripe"
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Date, Prize/Salary, Mode */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {type === "hackathon" ? (
                    <div>
                      <label className={LABEL_CLASS}>Submission Deadline</label>
                      <input
                        type="date"
                        value={deadline}
                        onChange={(e) => setDeadline(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  ) : (
                    <div>
                      <label className={LABEL_CLASS}>Applied Date</label>
                      <input
                        type="date"
                        value={appliedAt}
                        onChange={(e) => setAppliedAt(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Prize Pool" : "Salary / Stipend"}
                    </label>
                    <input
                      type="text"
                      value={compensation}
                      onChange={(e) => setCompensation(e.target.value)}
                      placeholder={
                        type === "hackathon" ? "e.g., $25,000 in prizes" : "e.g., $140k – $170k"
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Mode</label>
                    <ObsidianSelect
                      ariaLabel="Mode"
                      value={mode}
                      onChange={setMode}
                      className="w-full"
                      buttonClassName="w-full h-10 px-3.5 border border-[var(--ln2)] bg-[var(--bg)] text-[14px] font-medium text-[var(--tx)] inline-flex items-center justify-between gap-2 hover:border-[var(--tx)] focus:outline-none focus:border-[var(--accent)] cursor-pointer transition"
                      options={[
                        { value: "", label: "Unspecified" },
                        { value: "Remote", label: "Remote / Online" },
                        { value: "Hybrid", label: "Hybrid" },
                        { value: "In-Person", label: "In-Person / On-Site" },
                      ]}
                    />
                  </div>
                </div>

                {/* Source Link & Platform */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="sm:col-span-2">
                    <label className={LABEL_CLASS}>Source Link</label>
                    <input
                      type="url"
                      value={url}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://..."
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Platform</label>
                    <input
                      type="text"
                      value={platform}
                      onChange={(e) => setPlatform(e.target.value)}
                      placeholder="Devpost, Greenhouse..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Location */}
                <div>
                  <label className={LABEL_CLASS}>Location</label>
                  <input
                    type="text"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    placeholder="e.g., Bengaluru / San Francisco / Online"
                    className={INPUT_CLASS}
                  />
                </div>
              </div>
            )}

            {activeTab === "details" && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {type === "hackathon" ? (
                    <div>
                      <label className={LABEL_CLASS}>Applied / Registered Date</label>
                      <input
                        type="date"
                        value={appliedAt}
                        onChange={(e) => setAppliedAt(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  ) : (
                    <div>
                      <label className={LABEL_CLASS}>OA / Interview Date (Optional)</label>
                      <input
                        type="date"
                        value={deadline}
                        onChange={(e) => setDeadline(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  )}
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Hack Start" : "Interview / Start"}
                    </label>
                    <input
                      type="date"
                      value={eventStart}
                      onChange={(e) => setEventStart(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Hack End" : "Target End"}
                    </label>
                    <input
                      type="date"
                      value={eventEnd}
                      onChange={(e) => setEventEnd(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {type === "hackathon" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label className={LABEL_CLASS}>Pitch Deck / PPT Link</label>
                      <input
                        type="url"
                        value={pitchUrl}
                        onChange={(e) => setPitchUrl(e.target.value)}
                        placeholder="https://docs.google.com/..."
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Team Name / Members</label>
                      <input
                        type="text"
                        value={teamMembers}
                        onChange={(e) => setTeamMembers(e.target.value)}
                        placeholder="e.g., Team Forge — 3 members"
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div>
                      <label className={LABEL_CLASS}>Result / Placement</label>
                      <input
                        type="text"
                        value={outcome}
                        onChange={(e) => setOutcome(e.target.value)}
                        placeholder="e.g., 1st Place, Top 10 Finalist"
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Themes / Tracks" : "Employment Type"}
                    </label>
                    <input
                      type="text"
                      value={roleOrTheme}
                      onChange={(e) => setRoleOrTheme(e.target.value)}
                      placeholder={
                        type === "hackathon" ? "AI/ML, Open Track" : "Full-time · Mid-level"
                      }
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Team Size" : "Department / Team"}
                    </label>
                    <input
                      type="text"
                      value={teamSize}
                      onChange={(e) => setTeamSize(e.target.value)}
                      placeholder={type === "hackathon" ? "1–4 members" : "Core Infrastructure"}
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Eligibility</label>
                    <input
                      type="text"
                      value={eligibility}
                      onChange={(e) => setEligibility(e.target.value)}
                      placeholder={type === "hackathon" ? "Open to all" : "2+ years"}
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                <div>
                  <label className={LABEL_CLASS}>Tags &amp; Skills</label>
                  {tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs font-mono border border-[var(--ln2)] bg-[var(--sf2)] text-[var(--tx)]"
                        >
                          {t}
                          <button
                            type="button"
                            onClick={() => setTags(tags.filter((x) => x !== t))}
                            className="text-[var(--tx2)] hover:text-[var(--accent-text)] cursor-pointer"
                            aria-label={`Remove ${t}`}
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          addTag();
                        }
                      }}
                      placeholder="Add a skill or theme (press Enter)..."
                      className={INPUT_CLASS}
                    />
                    <button
                      type="button"
                      onClick={addTag}
                      className="ob-btn ob-btn-ghost !min-h-10 !h-10 !px-4 shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>Summary</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Summary of the hackathon or role..."
                      className={TEXTAREA_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon"
                        ? "Judging Criteria / Rules (1 per line)"
                        : "Key Requirements (1 per line)"}
                    </label>
                    <textarea
                      rows={3}
                      value={requirementsText}
                      onChange={(e) => setRequirementsText(e.target.value)}
                      placeholder="One highlight per line..."
                      className={TEXTAREA_CLASS}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "GitHub / Submission Link" : "Resume / Portal Link"}
                    </label>
                    <input
                      type="url"
                      value={submissionUrl}
                      onChange={(e) => setSubmissionUrl(e.target.value)}
                      placeholder="https://..."
                      className={INPUT_CLASS}
                    />
                  </div>
                  <div>
                    <label className={LABEL_CLASS}>Personal Notes</label>
                    <input
                      type="text"
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Referrals, teammates, pitch idea..."
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === "paste" && !isEdit && (
              <div className="space-y-4">
                <div className="bg-[var(--bg)] border border-[var(--ln)] px-4 py-3 text-[13.5px] text-[var(--tx2)] leading-relaxed">
                  Some sites (LinkedIn, Workday, login-walled portals) block automated fetching. Copy the page text (<kbd className="kbd-cap">Ctrl A</kbd> then <kbd className="kbd-cap">Ctrl C</kbd>) and paste it below to auto-fill every field.
                </div>

                <textarea
                  rows={8}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste the full job posting or hackathon page content here..."
                  className={TEXTAREA_CLASS}
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={extractingText}
                    onClick={handleExtractFromPastedText}
                    className="ob-btn"
                  >
                    {extractingText ? "Extracting..." : "Extract Fields"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Pinned Footer */}
          <div className="shrink-0 px-6 py-4 border-t border-[var(--ln)] bg-[var(--bg)]/60 flex items-center justify-between gap-4">
            <div className="min-w-0 flex-1">
              {error ? (
                <p className="text-[13px] font-medium text-rose-400 truncate">{error}</p>
              ) : (
                <p className="ob-mono text-[11px] text-[var(--tx3)] hidden sm:block">
                  Saved locally in SQLite
                </p>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-[12.5px] font-bold uppercase tracking-[0.05em] text-[var(--tx2)] hover:text-[var(--tx)] transition cursor-pointer"
              >
                Cancel
              </button>
              <button type="submit" disabled={saving} className="ob-btn">
                {saving
                  ? "Saving..."
                  : isEdit
                  ? "Save Changes"
                  : "Save to Tracker"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
