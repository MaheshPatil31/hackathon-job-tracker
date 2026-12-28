"use client";

import React, { useState } from "react";
import type { AISettings, EntryType, StatusColor } from "@/lib/types";
import { exportEntriesToCsv, exportEntriesToJson, STATUS_COLORS } from "@/lib/ui-utils";
import { SURFACE_TONES, useTheme } from "./ThemeProvider";
import { useTracker } from "./TrackerProvider";

const COLOR_LIST: StatusColor[] = [
  "slate",
  "blue",
  "indigo",
  "violet",
  "cyan",
  "amber",
  "emerald",
  "rose",
];

type SettingsSection = "ai" | "statuses" | "appearance" | "data";

const TONE_PREVIEW: Record<string, { bg: string; ink: string; accent: string }> = {
  obsidian: { bg: "#050505", ink: "#f5f5f2", accent: "#d7ff3f" },
  violet: { bg: "#050505", ink: "#f5f5f2", accent: "#b7a1ff" },
  paper: { bg: "#f5f5f2", ink: "#050505", accent: "#d7ff3f" },
};

export function SettingsPage() {
  const { surfaceTone, setSurfaceTone } = useTheme();
  const {
    entries,
    statuses,
    aiSettings,
    setAiSettings,
    createStatus,
    deleteStatus,
  } = useTracker();

  const [section, setSection] = useState<SettingsSection>("ai");

  const [draftProvider, setDraftProvider] = useState<AISettings["provider"] | null>(null);
  const [draftApiKey, setDraftApiKey] = useState<string | null>(null);
  const [draftModel, setDraftModel] = useState<string | null>(null);
  const [savingAi, setSavingAi] = useState(false);
  const [aiSavedMsg, setAiSavedMsg] = useState("");

  const provider = draftProvider ?? aiSettings.provider;
  const apiKey = draftApiKey ?? aiSettings.apiKey;
  const model = draftModel ?? aiSettings.model;

  const [statusType, setStatusType] = useState<EntryType>("job");
  const [newStatusName, setNewStatusName] = useState("");
  const [newStatusColor, setNewStatusColor] = useState<StatusColor>("indigo");
  const [statusError, setStatusError] = useState("");

  const handleSaveAi = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAi(true);
    setAiSavedMsg("");
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider, apiKey, model }),
      });
      const json = await res.json();
      if (res.ok) {
        setAiSettings(json.settings as AISettings);
        setDraftProvider(null);
        setDraftApiKey(null);
        setDraftModel(null);
        setAiSavedMsg("Saved locally to SQLite.");
        setTimeout(() => setAiSavedMsg(""), 2500);
      }
    } finally {
      setSavingAi(false);
    }
  };

  const handleAddStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newStatusName.trim()) return;
    setStatusError("");
    const res = await createStatus(statusType, newStatusName.trim(), newStatusColor);
    if (!res.ok) {
      setStatusError(res.error || "Could not create stage");
      return;
    }
    setNewStatusName("");
  };

  const handleDeleteStatus = async (id: string) => {
    setStatusError("");
    const res = await deleteStatus(id);
    if (!res.ok) {
      setStatusError(res.error || "Cannot delete stage");
    }
  };

  const filteredStatuses = statuses
    .filter((s) => s.type === statusType)
    .sort((a, b) => a.position - b.position);

  const tabs: Array<{ id: SettingsSection; label: string; meta: string }> = [
    { id: "ai", label: "AI Extraction", meta: aiSettings.provider === "none" ? "OFF" : aiSettings.provider.toUpperCase() },
    { id: "statuses", label: "Pipeline Stages", meta: String(statuses.length) },
    { id: "appearance", label: "Appearance", meta: surfaceTone.toUpperCase() },
    { id: "data", label: "Data & Export", meta: `${entries.length} ITEMS` },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[var(--bg)]">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-10 py-10 sm:py-12 space-y-10">
        {/* Razor-Beam Obsidian Header */}
        <div className="ob-sh pb-8 border-b border-[var(--ln2)]">
          <div className="ob-mono text-[var(--accent-text)] mb-3">Workspace Configuration</div>
          <h1 className="ob-display text-[clamp(48px,7vw,96px)] text-[var(--tx)]">
            Settings{" "}
            <span className="ob-display-wide text-[0.75em] text-[var(--tx2)]">
              &amp; Data
            </span>
          </h1>
          <p className="mt-4 text-[16px] sm:text-[18px] text-[var(--tx2)] max-w-2xl">
            Manage optional AI enrichment, customize your job and hackathon workflow stages, switch the Obsidian palette, and export your local database.
          </p>
        </div>

        {/* Crisp Horizontal Tab Strip */}
        <div className="flex flex-wrap gap-2 border-b border-[var(--ln)] pb-4">
          {tabs.map((t) => {
            const active = section === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSection(t.id)}
                className={`px-5 py-3 border text-[13px] font-bold uppercase tracking-[0.05em] transition cursor-pointer inline-flex items-center gap-3 ${
                  active
                    ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                    : "bg-[var(--sf1)] text-[var(--tx2)] border-[var(--ln2)] hover:text-[var(--tx)] hover:border-[var(--tx)]"
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    active ? "opacity-75" : "text-[var(--tx3)]"
                  }`}
                >
                  {t.meta}
                </span>
              </button>
            );
          })}
        </div>

        {/* Active Settings Panel */}
        <div className="bg-[var(--sf1)] border border-[var(--ln2)] p-6 sm:p-10">
          {section === "ai" && (
            <form onSubmit={handleSaveAi} className="space-y-8 max-w-3xl">
              <div className="space-y-2">
                <h2 className="ob-condensed text-[30px] sm:text-[36px] text-[var(--tx)] leading-none">
                  Hybrid AI Extraction
                </h2>
                <p className="text-[15.5px] text-[var(--tx2)] leading-relaxed">
                  The built-in scraper already extracts Greenhouse, Lever, Ashby, Unstop, Devpost, Devfolio, JSON-LD, and OpenGraph with zero API keys. Adding a Gemini or OpenAI key helps parse messy or unstructured pages.
                </p>
              </div>

              <div className="space-y-3">
                <label className="ob-mono text-[var(--tx2)] block">Provider</label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    { id: "none", label: "Scraper Only", desc: "Zero API key needed" },
                    { id: "gemini", label: "Google Gemini", desc: "Free tier available" },
                    { id: "openai", label: "OpenAI", desc: "GPT-4o mini default" },
                  ].map((opt) => {
                    const active = provider === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const p = opt.id as AISettings["provider"];
                          setDraftProvider(p);
                          if (p === "gemini") setDraftModel("gemini-2.5-flash");
                          if (p === "openai") setDraftModel("gpt-4o-mini");
                        }}
                        className={`p-5 border text-left transition cursor-pointer ${
                          active
                            ? "bg-[var(--accent)] text-[var(--on-accent)] border-[var(--accent)]"
                            : "bg-[var(--bg)] text-[var(--tx)] border-[var(--ln2)] hover:border-[var(--tx)]"
                        }`}
                      >
                        <div className="ob-condensed text-[20px] leading-tight">
                          {opt.label}
                        </div>
                        <div
                          className={`text-[13px] mt-1 ${
                            active ? "opacity-80" : "text-[var(--tx2)]"
                          }`}
                        >
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {provider !== "none" && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2">
                  <div className="space-y-2">
                    <label className="ob-mono text-[var(--tx2)] block">API Key</label>
                    <input
                      type="password"
                      value={apiKey}
                      onChange={(e) => setDraftApiKey(e.target.value)}
                      placeholder={
                        provider === "gemini"
                          ? "AIza... (or GEMINI_API_KEY in .env.local)"
                          : "sk-... (or OPENAI_API_KEY in .env.local)"
                      }
                      className="w-full h-12 bg-[var(--bg)] border border-[var(--ln2)] px-4 text-[15px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    {(aiSettings.hasEnvGemini || aiSettings.hasEnvOpenAI) && (
                      <p className="text-[13px] text-[var(--accent-text)]">
                        Environment key detected in .env.local (leave blank to use it).
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="ob-mono text-[var(--tx2)] block">Model Name</label>
                    <input
                      type="text"
                      value={model}
                      onChange={(e) => setDraftModel(e.target.value)}
                      placeholder={provider === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini"}
                      className="w-full h-12 bg-[var(--bg)] border border-[var(--ln2)] px-4 text-[15px] font-mono text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-4 pt-6 border-t border-[var(--ln)]">
                <span className="ob-mono text-[var(--accent-text)]">
                  {aiSavedMsg || "Stored locally on this machine"}
                </span>
                <button type="submit" disabled={savingAi} className="ob-btn">
                  {savingAi ? "Saving..." : "Save AI Settings"}
                </button>
              </div>
            </form>
          )}

          {section === "statuses" && (
            <div className="space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[var(--ln)] pb-6">
                <div className="space-y-2 max-w-2xl">
                  <h2 className="ob-condensed text-[30px] sm:text-[36px] text-[var(--tx)] leading-none">
                    Pipeline Stages
                  </h2>
                  <p className="text-[15.5px] text-[var(--tx2)]">
                    These are the workflow steps (columns) used on your Kanban boards, status dropdowns, and Overview breakdown. Add custom steps like <span className="text-[var(--tx)] font-medium">System Design</span> or <span className="text-[var(--tx)] font-medium">Shortlisted</span>, or remove ones you do not need.
                  </p>
                </div>

                <div className="inline-flex border border-[var(--ln2)] shrink-0">
                  <button
                    type="button"
                    onClick={() => setStatusType("job")}
                    className={`px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-[0.05em] cursor-pointer transition ${
                      statusType === "job"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--tx)]"
                    }`}
                  >
                    Jobs
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusType("hackathon")}
                    className={`px-4 py-2.5 text-[12.5px] font-bold uppercase tracking-[0.05em] cursor-pointer transition ${
                      statusType === "hackathon"
                        ? "bg-[var(--accent)] text-[var(--on-accent)]"
                        : "bg-[var(--bg)] text-[var(--tx2)] hover:text-[var(--tx)]"
                    }`}
                  >
                    Hackathons
                  </button>
                </div>
              </div>

              <div className="divide-y divide-[var(--ln)] border-y border-[var(--ln)]">
                {filteredStatuses.map((s, idx) => (
                  <div
                    key={s.id}
                    className="py-4 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-4 min-w-0">
                      <span className="font-mono text-[13px] text-[var(--tx3)] tabular-nums w-6">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={`w-3 h-3 rounded-full shrink-0 ${STATUS_COLORS[s.color].dot}`}
                      />
                      <span className="text-[17px] font-semibold text-[var(--tx)] truncate">
                        {s.name}
                      </span>
                      {s.is_terminal && (
                        <span className="px-2.5 py-0.5 border border-[var(--ln2)] bg-[var(--sf2)] ob-mono text-[10.5px] text-[var(--tx2)]">
                          Closed Stage
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteStatus(s.id)}
                      className="ob-mono text-[var(--tx3)] hover:text-rose-400 transition cursor-pointer shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>

              {statusError && (
                <p className="text-[14px] text-rose-400 font-medium">{statusError}</p>
              )}

              <form
                onSubmit={handleAddStatus}
                className="flex flex-col lg:flex-row gap-4 lg:items-center pt-2"
              >
                <input
                  type="text"
                  value={newStatusName}
                  onChange={(e) => setNewStatusName(e.target.value)}
                  placeholder={`New ${statusType === "job" ? "job" : "hackathon"} stage name (e.g. System Design)...`}
                  className="flex-1 h-12 bg-[var(--bg)] border border-[var(--ln2)] px-4 text-[15px] text-[var(--tx)] placeholder:text-[var(--tx3)] focus:outline-none focus:border-[var(--accent)]"
                />
                <div className="flex items-center gap-2">
                  {COLOR_LIST.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewStatusColor(c)}
                      title={c}
                      className={`w-6 h-6 rounded-full ${STATUS_COLORS[c].dot} cursor-pointer transition ${
                        newStatusColor === c
                          ? "ring-2 ring-offset-2 ring-[var(--accent)] ring-offset-[var(--sf1)] scale-110"
                          : "opacity-55 hover:opacity-100"
                      }`}
                    />
                  ))}
                </div>
                <button type="submit" className="ob-btn shrink-0">
                  Add Stage
                </button>
              </form>
            </div>
          )}

          {section === "appearance" && (
            <div className="space-y-8">
              <div className="space-y-2">
                <h2 className="ob-condensed text-[30px] sm:text-[36px] text-[var(--tx)] leading-none">
                  Obsidian Palette
                </h2>
                <p className="text-[15.5px] text-[var(--tx2)]">
                  Choose the contrast and accent pairing applied across the entire workspace.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                {SURFACE_TONES.map((tone) => {
                  const active = surfaceTone === tone.id;
                  const pv = TONE_PREVIEW[tone.id];
                  return (
                    <button
                      key={tone.id}
                      type="button"
                      onClick={() => setSurfaceTone(tone.id)}
                      className={`ob-slab p-6 text-left cursor-pointer flex flex-col gap-5 ${
                        active ? "ring-1 ring-[var(--accent)]" : ""
                      }`}
                    >
                      {/* Mini visual swatch preview */}
                      <div
                        className="h-24 w-full border border-white/15 p-3 flex flex-col justify-between"
                        style={{ backgroundColor: pv.bg }}
                      >
                        <div className="flex items-center justify-between">
                          <span
                            className="h-2 w-12"
                            style={{ backgroundColor: pv.ink }}
                          />
                          <span
                            className="h-3 w-3 rounded-full"
                            style={{ backgroundColor: pv.accent }}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <span
                            className="block h-3 w-28"
                            style={{ backgroundColor: pv.accent }}
                          />
                          <span
                            className="block h-2 w-20 opacity-45"
                            style={{ backgroundColor: pv.ink }}
                          />
                        </div>
                      </div>

                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="ob-condensed text-[24px] text-[var(--tx)] leading-none">
                            {tone.label}
                          </span>
                          {active && (
                            <span className="ob-mono text-[var(--accent-text)]">Active</span>
                          )}
                        </div>
                        <p className="text-[14px] text-[var(--tx2)] mt-1.5">
                          {tone.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {section === "data" && (
            <div className="space-y-8 max-w-3xl">
              <div className="space-y-2">
                <h2 className="ob-condensed text-[30px] sm:text-[36px] text-[var(--tx)] leading-none">
                  Local Storage &amp; Backup
                </h2>
                <p className="text-[15.5px] text-[var(--tx2)] leading-relaxed">
                  All {entries.length} entries, notes, and custom pipeline stages stay strictly on your machine inside SQLite at{" "}
                  <code className="px-2 py-0.5 bg-[var(--bg)] border border-[var(--ln2)] font-mono text-[13px] text-[var(--accent-text)]">
                    %APPDATA%\TrackForge\tracker.db
                  </code>
                  .
                </p>
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => exportEntriesToCsv(entries)}
                  disabled={entries.length === 0}
                  className="ob-btn"
                >
                  Export CSV
                </button>
                <button
                  type="button"
                  onClick={() => exportEntriesToJson(entries)}
                  disabled={entries.length === 0}
                  className="ob-btn ob-btn-ghost"
                >
                  Export JSON
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
