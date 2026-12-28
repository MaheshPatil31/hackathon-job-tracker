"use client";

import React, { useState } from "react";
import {
  Check,
  Database,
  Download,
  KeyRound,
  Layers,
  Loader2,
  Monitor,
  Moon,
  Palette,
  Plus,
  Sparkles,
  Sun,
  Trash2,
} from "lucide-react";
import type { AISettings, EntryType, StatusColor } from "@/lib/types";
import { exportEntriesToCsv, exportEntriesToJson, STATUS_COLORS } from "@/lib/ui-utils";
import { type ThemePreference, useTheme } from "./ThemeProvider";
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

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const {
    entries,
    statuses,
    aiSettings,
    setAiSettings,
    createStatus,
    deleteStatus,
  } = useTracker();

  const [section, setSection] = useState<SettingsSection>("ai");

  // AI form state (nullable overrides over loaded settings)
  const [draftProvider, setDraftProvider] = useState<AISettings["provider"] | null>(null);
  const [draftApiKey, setDraftApiKey] = useState<string | null>(null);
  const [draftModel, setDraftModel] = useState<string | null>(null);
  const [savingAi, setSavingAi] = useState(false);
  const [aiSavedMsg, setAiSavedMsg] = useState("");

  const provider = draftProvider ?? aiSettings.provider;
  const apiKey = draftApiKey ?? aiSettings.apiKey;
  const model = draftModel ?? aiSettings.model;

  // Custom statuses state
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
        setAiSavedMsg("Settings saved locally.");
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
      setStatusError(res.error || "Could not create status");
      return;
    }
    setNewStatusName("");
  };

  const handleDeleteStatus = async (id: string) => {
    setStatusError("");
    const res = await deleteStatus(id);
    if (!res.ok) {
      setStatusError(res.error || "Cannot delete status");
    }
  };

  const filteredStatuses = statuses
    .filter((s) => s.type === statusType)
    .sort((a, b) => a.position - b.position);

  const tabs: Array<{ id: SettingsSection; label: string; icon: typeof Sparkles }> = [
    { id: "ai", label: "AI Extraction", icon: Sparkles },
    { id: "statuses", label: "Custom Statuses", icon: Layers },
    { id: "appearance", label: "Appearance", icon: Palette },
    { id: "data", label: "Data & Export", icon: Database },
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Page Header */}
      <div className="shrink-0 px-4 sm:px-6 py-4 border-b border-slate-200/80 dark:border-zinc-800/80 bg-white/60 dark:bg-[#111114]/60">
        <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-100">
          Settings
        </h1>
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Configure AI enrichment, pipeline columns, theme, and local SQLite backups.
        </p>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-5">
        <div className="max-w-5xl mx-auto grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
          {/* Section Nav */}
          <nav className="md:col-span-3 flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0">
            {tabs.map((t) => {
              const Icon = t.icon;
              const active = section === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSection(t.id)}
                  className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer shrink-0 ${
                    active
                      ? "bg-slate-900 text-white dark:bg-zinc-100 dark:text-zinc-950"
                      : "text-slate-600 hover:bg-white dark:text-zinc-400 dark:hover:bg-zinc-900 hover:text-slate-900 dark:hover:text-zinc-100"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {t.label}
                </button>
              );
            })}
          </nav>

          {/* Active Settings Card */}
          <div className="md:col-span-9 bg-white dark:bg-[#121216] rounded-2xl border border-slate-200/80 dark:border-zinc-800/80 p-5 sm:p-6 shadow-2xs">
            {section === "ai" && (
              <form onSubmit={handleSaveAi} className="space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    Hybrid AI Extraction
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    The built-in scraper already handles Greenhouse, Lever, Ashby, Unstop, Devpost,
                    Devfolio, JSON-LD, and OpenGraph with zero API keys. Adding a Gemini or OpenAI
                    key improves extraction on messy pages.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1.5">
                    AI Provider
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: "none", label: "Scraper Only" },
                      { id: "gemini", label: "Google Gemini" },
                      { id: "openai", label: "OpenAI" },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          const p = opt.id as AISettings["provider"];
                          setDraftProvider(p);
                          if (p === "gemini") setDraftModel("gemini-2.5-flash");
                          if (p === "openai") setDraftModel("gpt-4o-mini");
                        }}
                        className={`py-2.5 px-3 rounded-xl border text-xs font-semibold transition cursor-pointer ${
                          provider === opt.id
                            ? "bg-slate-900 text-white border-slate-900 dark:bg-zinc-100 dark:text-zinc-950 dark:border-zinc-100"
                            : "bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-800"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {provider !== "none" && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        API Key
                      </label>
                      <div className="relative">
                        <KeyRound className="w-4 h-4 text-slate-400 dark:text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="password"
                          value={apiKey}
                          onChange={(e) => setDraftApiKey(e.target.value)}
                          placeholder={
                            provider === "gemini"
                              ? "AIza... (or set GEMINI_API_KEY in .env.local)"
                              : "sk-... (or set OPENAI_API_KEY in .env.local)"
                          }
                          className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                        />
                      </div>
                      {(aiSettings.hasEnvGemini || aiSettings.hasEnvOpenAI) && (
                        <p className="text-[11px] text-emerald-600 dark:text-emerald-400 mt-1">
                          Environment key detected in `.env.local` (leave blank to use it).
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-zinc-300 mb-1">
                        Model Name
                      </label>
                      <input
                        type="text"
                        value={model}
                        onChange={(e) => setDraftModel(e.target.value)}
                        placeholder={provider === "gemini" ? "gemini-2.5-flash" : "gpt-4o-mini"}
                        className="w-full rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-sm text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                      />
                    </div>
                  </>
                )}

                <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-zinc-800">
                  <span className="text-xs text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                    {aiSavedMsg && (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        {aiSavedMsg}
                      </>
                    )}
                  </span>
                  <button
                    type="submit"
                    disabled={savingAi}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    {savingAi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                    Save AI Settings
                  </button>
                </div>
              </form>
            )}

            {section === "statuses" && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                      Custom Pipeline Statuses
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                      Customize Kanban columns and dropdown statuses for each board.
                    </p>
                  </div>
                  <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-zinc-800">
                    <button
                      type="button"
                      onClick={() => setStatusType("job")}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
                        statusType === "job"
                          ? "bg-white dark:bg-zinc-800 text-emerald-700 dark:text-emerald-300 shadow-2xs"
                          : "text-slate-600 dark:text-zinc-400"
                      }`}
                    >
                      Job Statuses
                    </button>
                    <button
                      type="button"
                      onClick={() => setStatusType("hackathon")}
                      className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer transition ${
                        statusType === "hackathon"
                          ? "bg-white dark:bg-zinc-800 text-violet-700 dark:text-violet-300 shadow-2xs"
                          : "text-slate-600 dark:text-zinc-400"
                      }`}
                    >
                      Hackathon Statuses
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {filteredStatuses.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between px-3.5 py-2.5 rounded-xl border border-slate-200/80 dark:border-zinc-800 bg-slate-50/60 dark:bg-zinc-900/50"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`w-2.5 h-2.5 rounded-full ${STATUS_COLORS[s.color].dot}`} />
                        <span className="text-sm font-medium text-slate-800 dark:text-zinc-200">
                          {s.name}
                        </span>
                        {s.is_terminal && (
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-zinc-800 text-slate-500 dark:text-zinc-400">
                            Terminal
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteStatus(s.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:text-zinc-500 dark:hover:text-rose-400 dark:hover:bg-rose-500/10 cursor-pointer"
                        title="Delete status (entries move to first column)"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>

                {statusError && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    {statusError}
                  </p>
                )}

                <form
                  onSubmit={handleAddStatus}
                  className="pt-3 border-t border-slate-100 dark:border-zinc-800 flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center"
                >
                  <input
                    type="text"
                    value={newStatusName}
                    onChange={(e) => setNewStatusName(e.target.value)}
                    placeholder="New status name (e.g., System Design, Shortlisted)..."
                    className="flex-1 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-3 py-2 text-xs text-slate-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/25"
                  />
                  <div className="flex items-center gap-1.5">
                    {COLOR_LIST.map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setNewStatusColor(c)}
                        className={`w-5 h-5 rounded-full ${STATUS_COLORS[c].dot} cursor-pointer transition ${
                          newStatusColor === c
                            ? "ring-2 ring-offset-2 ring-slate-900 dark:ring-zinc-100 dark:ring-offset-zinc-900 scale-110"
                            : "opacity-60 hover:opacity-100"
                        }`}
                      />
                    ))}
                  </div>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-zinc-100 text-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add
                  </button>
                </form>
              </div>
            )}

            {section === "appearance" && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    Appearance &amp; Theme
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Choose how TrackForge looks. You can also toggle this anytime from the bottom of the sidebar.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      {
                        id: "light",
                        title: "Light",
                        desc: "Crisp neutral studio canvas",
                        icon: Sun,
                      },
                      {
                        id: "dark",
                        title: "Dark",
                        desc: "Deep obsidian low-glare surfaces",
                        icon: Moon,
                      },
                      {
                        id: "system",
                        title: "System",
                        desc: "Match your Windows theme",
                        icon: Monitor,
                      },
                    ] as Array<{
                      id: ThemePreference;
                      title: string;
                      desc: string;
                      icon: typeof Sun;
                    }>
                  ).map((opt) => {
                    const Icon = opt.icon;
                    const active = theme === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTheme(opt.id)}
                        className={`p-4 rounded-xl border text-left transition cursor-pointer ${
                          active
                            ? "border-indigo-500 bg-indigo-50/50 dark:bg-indigo-500/10 ring-1 ring-indigo-500/40"
                            : "border-slate-200 dark:border-zinc-800 hover:bg-slate-50 dark:hover:bg-zinc-900"
                        }`}
                      >
                        <Icon
                          className={`w-5 h-5 mb-2 ${
                            active
                              ? "text-indigo-600 dark:text-indigo-400"
                              : "text-slate-400 dark:text-zinc-500"
                          }`}
                        />
                        <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100">
                          {opt.title}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                          {opt.desc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {section === "data" && (
              <div className="space-y-4">
                <div>
                  <h2 className="text-sm font-bold text-slate-900 dark:text-zinc-100">
                    Local SQLite Storage &amp; Export
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">
                    All entries, notes, and statuses live privately on your machine at{" "}
                    <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-zinc-800 font-mono text-[11px] text-slate-700 dark:text-zinc-300">
                      %APPDATA%\TrackForge\tracker.db
                    </code>
                    .
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => exportEntriesToCsv(entries)}
                    className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-indigo-300 dark:hover:border-indigo-500/40 hover:bg-indigo-50/30 dark:hover:bg-indigo-500/5 transition text-left cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                      <Download className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                      Export CSV
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      Download {entries.length} tracked item{entries.length === 1 ? "" : "s"} for
                      Excel or Google Sheets.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => exportEntriesToJson(entries)}
                    className="p-4 rounded-xl border border-slate-200 dark:border-zinc-800 hover:border-emerald-300 dark:hover:border-emerald-500/40 hover:bg-emerald-50/30 dark:hover:bg-emerald-500/5 transition text-left cursor-pointer"
                  >
                    <div className="text-sm font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-2">
                      <Download className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Export JSON Backup
                    </div>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1">
                      Full structured backup including tags, requirements, and notes.
                    </p>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
