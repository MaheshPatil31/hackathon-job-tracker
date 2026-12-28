"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type {
  AISettings,
  EntryType,
  ExtractedPayload,
  StatusColor,
  StatusColumn,
  TrackerEntry,
} from "@/lib/types";

interface TrackerContextValue {
  entries: TrackerEntry[];
  statuses: StatusColumn[];
  aiSettings: AISettings;
  loading: boolean;
  // Modal & drawer controls
  previewOpen: boolean;
  previewData: Partial<ExtractedPayload> | null;
  editingEntry: TrackerEntry | null;
  inspectingEntryId: string | null;
  openExtractPreview: (data: Partial<ExtractedPayload>) => void;
  openManualModal: (defaultType?: EntryType, startWithText?: boolean) => void;
  openEditModal: (entry: TrackerEntry) => void;
  openInspectDrawer: (entryId: string) => void;
  closeInspectDrawer: () => void;
  closeModal: () => void;
  // Data mutations
  refreshAll: () => Promise<void>;
  refreshStatuses: () => Promise<void>;
  upsertEntry: (entry: TrackerEntry, isEdit: boolean) => void;
  removeEntry: (id: string) => void;
  updateEntryStatus: (entryId: string, newStatus: string) => Promise<void>;
  patchEntry: (entryId: string, patch: Record<string, unknown>) => Promise<TrackerEntry | null>;
  deleteEntryById: (entryId: string) => Promise<boolean>;
  createStatus: (type: EntryType, name: string, color: StatusColor) => Promise<{ ok: boolean; error?: string }>;
  deleteStatus: (id: string) => Promise<{ ok: boolean; error?: string }>;
  setAiSettings: (settings: AISettings) => void;
}

const TrackerContext = createContext<TrackerContextValue | null>(null);

export function TrackerProvider({ children }: { children: React.ReactNode }) {
  const [entries, setEntries] = useState<TrackerEntry[]>([]);
  const [statuses, setStatuses] = useState<StatusColumn[]>([]);
  const [aiSettings, setAiSettings] = useState<AISettings>({
    provider: "none",
    apiKey: "",
    model: "gemini-2.5-flash",
  });
  const [loading, setLoading] = useState(true);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<Partial<ExtractedPayload> | null>(null);
  const [editingEntry, setEditingEntry] = useState<TrackerEntry | null>(null);
  const [inspectingEntryId, setInspectingEntryId] = useState<string | null>(null);

  const openInspectDrawer = useCallback((entryId: string) => {
    setInspectingEntryId(entryId);
  }, []);

  const closeInspectDrawer = useCallback(() => {
    setInspectingEntryId(null);
  }, []);

  const refreshAll = useCallback(async () => {
    try {
      const [entriesRes, statusesRes, settingsRes] = await Promise.all([
        fetch("/api/entries"),
        fetch("/api/statuses"),
        fetch("/api/settings"),
      ]);
      if (entriesRes.ok) {
        const j = await entriesRes.json();
        setEntries(j.entries ?? []);
      }
      if (statusesRes.ok) {
        const j = await statusesRes.json();
        setStatuses(j.statuses ?? []);
      }
      if (settingsRes.ok) {
        const j = await settingsRes.json();
        if (j.settings) setAiSettings(j.settings);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const refreshStatuses = useCallback(async () => {
    const [statusesRes, entriesRes] = await Promise.all([
      fetch("/api/statuses"),
      fetch("/api/entries"),
    ]);
    if (statusesRes.ok) {
      const j = await statusesRes.json();
      setStatuses(j.statuses ?? []);
    }
    if (entriesRes.ok) {
      const j = await entriesRes.json();
      setEntries(j.entries ?? []);
    }
  }, []);

  const openExtractPreview = useCallback((data: Partial<ExtractedPayload>) => {
    setEditingEntry(null);
    setPreviewData(data);
    setPreviewOpen(true);
  }, []);

  const openManualModal = useCallback((defaultType: EntryType = "job", startWithText = false) => {
    setEditingEntry(null);
    setPreviewData({
      type: defaultType,
      extraction_source: "manual",
      warning: startWithText
        ? "Paste any job posting or hackathon page text below to auto-extract every field."
        : undefined,
    });
    setPreviewOpen(true);
  }, []);

  const openEditModal = useCallback((entry: TrackerEntry) => {
    setEditingEntry(entry);
    setPreviewData(null);
    setPreviewOpen(true);
  }, []);

  const closeModal = useCallback(() => {
    setPreviewOpen(false);
    setEditingEntry(null);
  }, []);

  const upsertEntry = useCallback((saved: TrackerEntry, isEdit: boolean) => {
    setEntries((prev) => {
      if (isEdit || prev.some((e) => e.id === saved.id)) {
        return prev.map((e) => (e.id === saved.id ? saved : e));
      }
      return [saved, ...prev];
    });
  }, []);

  const removeEntry = useCallback((id: string) => {
    setEntries((prev) => prev.filter((e) => e.id !== id));
  }, []);

  const patchEntry = useCallback(
    async (entryId: string, patch: Record<string, unknown>): Promise<TrackerEntry | null> => {
      const res = await fetch(`/api/entries/${entryId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) return null;
      const json = await res.json();
      const updated = json.entry as TrackerEntry;
      setEntries((prev) => prev.map((e) => (e.id === entryId ? updated : e)));
      return updated;
    },
    []
  );

  const updateEntryStatus = useCallback(
    async (entryId: string, newStatus: string) => {
      setEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, status: newStatus } : e))
      );
      await patchEntry(entryId, { status: newStatus });
    },
    [patchEntry]
  );

  const deleteEntryById = useCallback(async (entryId: string): Promise<boolean> => {
    const res = await fetch(`/api/entries/${entryId}`, { method: "DELETE" });
    if (res.ok) {
      setEntries((prev) => prev.filter((e) => e.id !== entryId));
      return true;
    }
    return false;
  }, []);

  const createStatus = useCallback(
    async (type: EntryType, name: string, color: StatusColor) => {
      const res = await fetch("/api/statuses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, name, color }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || "Could not create status" };
      }
      await refreshStatuses();
      return { ok: true };
    },
    [refreshStatuses]
  );

  const deleteStatus = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/statuses/${id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || "Cannot delete status" };
      }
      await refreshStatuses();
      return { ok: true };
    },
    [refreshStatuses]
  );

  return (
    <TrackerContext.Provider
      value={{
        entries,
        statuses,
        aiSettings,
        loading,
        previewOpen,
        previewData,
        editingEntry,
        inspectingEntryId,
        openExtractPreview,
        openManualModal,
        openEditModal,
        openInspectDrawer,
        closeInspectDrawer,
        closeModal,
        refreshAll,
        refreshStatuses,
        upsertEntry,
        removeEntry,
        updateEntryStatus,
        patchEntry,
        deleteEntryById,
        createStatus,
        deleteStatus,
        setAiSettings,
      }}
    >
      {children}
    </TrackerContext.Provider>
  );
}

export function useTracker() {
  const ctx = useContext(TrackerContext);
  if (!ctx) throw new Error("useTracker must be used inside TrackerProvider");
  return ctx;
}
