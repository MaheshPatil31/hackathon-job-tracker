"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  Briefcase,
  ClipboardPaste,
  FileText,
  Loader2,
  Plus,
  SlidersHorizontal,
  Sparkles,
  Trophy,
  X,
} from "lucide-react";
import type {
  EntryType,
  ExtractedPayload,
  Priority,
  StatusColumn,
  TrackerEntry,
} from "@/lib/types";

interface EntryPreviewModalProps {
  open: boolean;
  initialData: Partial<ExtractedPayload> | null;
  editingEntry?: TrackerEntry | null;
  statuses: StatusColumn[];
  onClose: () => void;
  onSaved: (entry: TrackerEntry, isEdit: boolean) => void;
}

type ModalTab = "essentials" | "details" | "paste";

const INPUT_CLASS =
  "w-full rounded-xl border border-slate-200 dark:border-zinc-700/80 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/25 focus:border-indigo-500 transition";

const LABEL_CLASS =
  "block text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400 mb-1";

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
  statuses,
  onClose,
  onSaved,
}: EntryPreviewModalProps) {
  const isEdit = Boolean(editingEntry);

  const getDefaultStatusForType = (t: EntryType) => {
    const list = statuses.filter((s) => s.type === t);
    if (t === "job") {
      return list.find((s) => s.name === "Applied")?.name ?? list[0]?.name ?? "Applied";
    }
    return list.find((s) => s.name === "Registered")?.name ?? list[0]?.name ?? "Registered";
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
    editingEntry?.status ?? getDefaultStatusForType(initialType)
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
  const [submissionUrl, setSubmissionUrl] = useState(editingEntry?.submission_url ?? "");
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

  const extraFieldsFilled = [
    eventStart,
    eventEnd,
    roleOrTheme,
    teamSize,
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
      const ex = json.extracted as ExtractedPayload;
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
      setExtractionSource(ex.extraction_source);
      setConfidence(ex.confidence);
      setWarning(undefined);
      setActiveTab("essentials");

      const validForNew = statuses.filter((s) => s.type === ex.type);
      if (!validForNew.some((s) => s.name === status)) {
        setStatus(getDefaultStatusForType(ex.type));
      }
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
    "scraper+ai": "Smart Scraper + AI",
    text: "Extracted from Text",
    "text+ai": "Text + AI",
    manual: "Manual Entry",
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 backdrop-blur-xs p-3 sm:p-5">
      <div className="fixed inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={isEdit ? "Edit Entry" : "Review Extracted Details"}
        className="relative z-10 bg-white dark:bg-[#131317] w-full max-w-2xl max-h-[min(86vh,680px)] rounded-2xl shadow-2xl border border-slate-200 dark:border-zinc-800 flex flex-col overflow-hidden"
      >
        {/* Strictly Pinned Header */}
        <div className="shrink-0 px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800 flex items-center justify-between gap-4 bg-slate-50/70 dark:bg-zinc-900/60">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                type === "hackathon"
                  ? "bg-violet-100 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300"
                  : "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
              }`}
            >
              {type === "hackathon" ? (
                <Trophy className="w-4 h-4" />
              ) : (
                <Briefcase className="w-4 h-4" />
              )}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100 truncate">
                {isEdit
                  ? "Edit Entry"
                  : title
                  ? "Review Extracted Details"
                  : "Add New Entry"}
              </h2>
              <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                <span className="inline-flex items-center gap-1 font-medium text-indigo-600 dark:text-indigo-400">
                  <Sparkles className="w-3 h-3" />
                  {sourceLabel[extractionSource]}
                </span>
                {confidence ? <span>· {Math.round(confidence * 100)}% match</span> : null}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 dark:text-zinc-500 dark:hover:text-zinc-200 dark:hover:bg-zinc-800 transition cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Strictly Pinned Tabs */}
        <div className="shrink-0 px-5 pt-2 border-b border-slate-100 dark:border-zinc-800 flex items-center gap-1 bg-white dark:bg-[#131317]">
          <button
            type="button"
            onClick={() => setActiveTab("essentials")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
              activeTab === "essentials"
                ? "border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Essentials
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
              activeTab === "details"
                ? "border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300"
                : "border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Details &amp; Notes
            {extraFieldsFilled > 0 && (
              <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-slate-100 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300 tabular-nums">
                {extraFieldsFilled}
              </span>
            )}
          </button>

          {!isEdit && (
            <button
              type="button"
              onClick={() => setActiveTab("paste")}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 transition cursor-pointer ${
                activeTab === "paste"
                  ? "border-indigo-600 text-indigo-700 dark:border-indigo-400 dark:text-indigo-300"
                  : "border-transparent text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-200"
              }`}
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              Paste Page Text
              {warning && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
            </button>
          )}
        </div>

        {/* Form wraps scrollable middle + strictly pinned footer */}
        <form onSubmit={handleSubmit} className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
            {warning && activeTab !== "paste" && (
              <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-3 text-xs text-amber-900 dark:text-amber-200 flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                <div className="flex-1">
                  <p className="leading-relaxed">{warning}</p>
                  {!isEdit && (
                    <button
                      type="button"
                      onClick={() => setActiveTab("paste")}
                      className="mt-1 font-semibold underline cursor-pointer"
                    >
                      Open Paste Page Text tab →
                    </button>
                  )}
                </div>
              </div>
            )}

            {activeTab === "essentials" && (
              <div className="space-y-3.5">
                {/* Category, Status, Priority */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={LABEL_CLASS}>Category</label>
                    <div className="grid grid-cols-2 p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                      <button
                        type="button"
                        onClick={() => handleTypeSwitch("hackathon")}
                        className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                          type === "hackathon"
                            ? "bg-white dark:bg-zinc-800 text-violet-700 dark:text-violet-300 shadow-2xs"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        <Trophy className="w-3.5 h-3.5" />
                        Hackathon
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTypeSwitch("job")}
                        className={`flex items-center justify-center gap-1.5 py-1.5 text-xs font-semibold rounded-lg transition cursor-pointer ${
                          type === "job"
                            ? "bg-white dark:bg-zinc-800 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                            : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-zinc-200"
                        }`}
                      >
                        <Briefcase className="w-3.5 h-3.5" />
                        Job
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>Status</label>
                    <select
                      value={status}
                      onChange={(e) => setStatus(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      {availableStatuses.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className={LABEL_CLASS}>Priority</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as Priority)}
                      className={INPUT_CLASS}
                    >
                      <option value="high">High Priority</option>
                      <option value="medium">Medium Priority</option>
                      <option value="low">Low Priority</option>
                    </select>
                  </div>
                </div>

                {/* Title & Organization */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Hackathon Name *" : "Job Title / Role *"}
                    </label>
                    <input
                      type="text"
                      required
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

                {/* Deadline, Prize/Salary, Mode */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={LABEL_CLASS}>
                      {type === "hackathon" ? "Submission Deadline" : "Next Deadline / OA"}
                    </label>
                    <input
                      type="date"
                      value={deadline}
                      onChange={(e) => setDeadline(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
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
                    <select
                      value={mode}
                      onChange={(e) => setMode(e.target.value)}
                      className={INPUT_CLASS}
                    >
                      <option value="">Unspecified</option>
                      <option value="Remote">Remote / Online</option>
                      <option value="Hybrid">Hybrid</option>
                      <option value="In-Person">In-Person / On-Site</option>
                    </select>
                  </div>
                </div>

                {/* Source Link, Platform, Location */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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
              <div className="space-y-3.5">
                {/* Secondary Dates */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className={LABEL_CLASS}>Applied / Saved Date</label>
                    <input
                      type="date"
                      value={appliedAt}
                      onChange={(e) => setAppliedAt(e.target.value)}
                      className={INPUT_CLASS}
                    />
                  </div>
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

                {/* Role/Theme, Team, Eligibility */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

                {/* Tags */}
                <div>
                  <label className={LABEL_CLASS}>Tags &amp; Skills</label>
                  {tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 mb-2">
                      {tags.map((t) => (
                        <span
                          key={t}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-500/30"
                        >
                          {t}
                          <button
                            type="button"
                            onClick={() => setTags(tags.filter((x) => x !== t))}
                            className="hover:text-indigo-950 dark:hover:text-white cursor-pointer"
                          >
                            <X className="w-3 h-3" />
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
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 text-xs font-semibold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add
                    </button>
                  </div>
                </div>

                {/* Summary & Requirements */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className={LABEL_CLASS}>Summary</label>
                    <textarea
                      rows={3}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="Summary of the hackathon or role..."
                      className={INPUT_CLASS}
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
                      className={INPUT_CLASS}
                    />
                  </div>
                </div>

                {/* Submission Link & Personal Notes */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
              <div className="space-y-3">
                <div className="rounded-xl bg-slate-50 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-zinc-800 p-3 text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                  Some sites (LinkedIn, Workday, login-walled portals) block automated fetching.
                  Copy the page text (<kbd className="px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 font-mono text-[10px]">Ctrl+A</kbd>{" "}
                  then <kbd className="px-1 py-0.5 rounded bg-white dark:bg-zinc-800 border border-slate-200 dark:border-zinc-700 font-mono text-[10px]">Ctrl+C</kbd>) and paste it below to auto-fill all fields.
                </div>

                <textarea
                  rows={8}
                  value={pastedText}
                  onChange={(e) => setPastedText(e.target.value)}
                  placeholder="Paste the full job posting or hackathon page content here..."
                  className={INPUT_CLASS}
                />

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={extractingText}
                    onClick={handleExtractFromPastedText}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer shadow-2xs"
                  >
                    {extractingText ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5" />
                    )}
                    Extract Fields from Text
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Strictly Pinned Non-Scrolling Footer — Always Visible */}
          <div className="shrink-0 px-5 py-3 border-t border-slate-100 dark:border-zinc-800 bg-slate-50/80 dark:bg-zinc-900/70 flex items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              {error ? (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400 truncate">
                  {error}
                </p>
              ) : (
                <p className="text-[11px] text-slate-400 dark:text-zinc-500 hidden sm:block">
                  Saved privately to local SQLite
                </p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onClose}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-zinc-800 transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 transition cursor-pointer shadow-2xs"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {isEdit ? "Save Changes" : "Save to Tracker"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
