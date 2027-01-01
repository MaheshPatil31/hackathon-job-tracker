"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type {
  AISettings,
  EntryType,
  ExtractedPayload,
  ReminderSettings,
  StatusColor,
  StatusColumn,
  TrackerEntry,
} from "@/lib/types";

interface TrackerContextValue {
  entries: TrackerEntry[];
  statuses: StatusColumn[];
  aiSettings: AISettings;
  reminderSettings: ReminderSettings;
  loading: boolean;
  // Modal & drawer controls
  previewOpen: boolean;
  previewData: Partial<ExtractedPayload> | null;
  editingEntry: TrackerEntry | null;
  inspectingEntryId: string | null;
  emailUpdateEntry: TrackerEntry | null;
  openExtractPreview: (data: Partial<ExtractedPayload>) => void;
  openManualModal: (defaultType?: EntryType, startWithText?: boolean) => void;
  openEditModal: (entry: TrackerEntry) => void;
  openEmailUpdateModal: (entry: TrackerEntry) => void;
  closeEmailUpdateModal: () => void;
  openInspectDrawer: (entryId: string) => void;
  closeInspectDrawer: () => void;
  closeModal: () => void;
  // Data mutations
  refreshAll: () => Promise<void>;
  refreshStatuses: () => Promise<void>;
  upsertEntry: (entry: TrackerEntry, isEdit: boolean) => void;
  removeEntry: (id: string) => void;
  updateEntryStatus: (entryId: string, newStatus: string) => Promise<void>;
  toggleArchiveEntry: (entryId: string, archived: boolean) => Promise<void>;
  logFollowUp: (entryId: string) => Promise<TrackerEntry | null>;
  markGhosted: (entryId: string) => Promise<void>;
  bulkUpdateEntries: (entryIds: string[], patch: Record<string, unknown>) => Promise<void>;
  patchEntry: (entryId: string, patch: Record<string, unknown>) => Promise<TrackerEntry | null>;
  deleteEntryById: (entryId: string) => Promise<boolean>;
  createStatus: (
    type: EntryType,
    name: string,
    color: StatusColor,
    options?: { is_terminal?: boolean; auto_archive?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateStatusById: (
    id: string,
    patch: Partial<{ name: string; color: StatusColor; is_terminal: boolean; auto_archive: boolean }>
  ) => Promise<{ ok: boolean; error?: string }>;
  deleteStatus: (id: string) => Promise<{ ok: boolean; error?: string }>;
  setAiSettings: (settings: AISettings) => void;
  setReminderSettings: (settings: ReminderSettings) => void;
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
  const [reminderSettings, setReminderSettings] = useState<ReminderSettings>({
    enabled: true,
    leadHours: 24,
    includeOverdue: true,
    staleJobDays: 14,
    staleHackathonDays: 10,
  });
  const [loading, setLoading] = useState(true);

  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewData, setPreviewData] = useState<Partial<ExtractedPayload> | null>(null);
  const [editingEntry, setEditingEntry] = useState<TrackerEntry | null>(null);
  const [inspectingEntryId, setInspectingEntryId] = useState<string | null>(null);
  const [emailUpdateEntry, setEmailUpdateEntry] = useState<TrackerEntry | null>(null);

  const openInspectDrawer = useCallback((entryId: string) => {
    setInspectingEntryId(entryId);
  }, []);

  const closeInspectDrawer = useCallback(() => {
    setInspectingEntryId(null);
  }, []);

  const openEmailUpdateModal = useCallback((entry: TrackerEntry) => {
    setEmailUpdateEntry(entry);
  }, []);

  const closeEmailUpdateModal = useCallback(() => {
    setEmailUpdateEntry(null);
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
        if (j.reminders) setReminderSettings(j.reminders);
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
        prev.map((e) => {
          if (e.id !== entryId) return e;
          const oldCol = statuses.find((s) => s.type === e.type && s.name === e.status);
          const newCol = statuses.find((s) => s.type === e.type && s.name === newStatus);
          let nextArchived = e.is_archived;
          if (newCol?.auto_archive) {
            nextArchived = true;
          } else if (oldCol?.auto_archive && !newCol?.auto_archive) {
            nextArchived = false;
          }
          return { ...e, status: newStatus, is_archived: nextArchived };
        })
      );
      await patchEntry(entryId, { status: newStatus });
    },
    [patchEntry, statuses]
  );

  const toggleArchiveEntry = useCallback(
    async (entryId: string, archived: boolean) => {
      setEntries((prev) =>
        prev.map((e) => (e.id === entryId ? { ...e, is_archived: archived } : e))
      );
      await patchEntry(entryId, { is_archived: archived });
    },
    [patchEntry]
  );

  const logFollowUp = useCallback(
    async (entryId: string): Promise<TrackerEntry | null> => {
      const today = new Date().toISOString().slice(0, 10);
      return patchEntry(entryId, { last_followed_up_at: today });
    },
    [patchEntry]
  );

  const markGhosted = useCallback(
    async (entryId: string) => {
      const hasGhosted = statuses.some((s) => s.type === "job" && s.name === "Ghosted");
      if (hasGhosted) {
        await updateEntryStatus(entryId, "Ghosted");
      } else {
        await toggleArchiveEntry(entryId, true);
      }
    },
    [statuses, updateEntryStatus, toggleArchiveEntry]
  );

  const bulkUpdateEntries = useCallback(
    async (entryIds: string[], patch: Record<string, unknown>) => {
      if (entryIds.length === 0) return;
      await Promise.all(entryIds.map((id) => patchEntry(id, patch)));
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
    async (
      type: EntryType,
      name: string,
      color: StatusColor,
      options?: { is_terminal?: boolean; auto_archive?: boolean }
    ) => {
      const res = await fetch("/api/statuses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type,
          name,
          color,
          is_terminal: options?.is_terminal ?? false,
          auto_archive: options?.auto_archive ?? false,
        }),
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

  const updateStatusById = useCallback(
    async (
      id: string,
      patch: Partial<{ name: string; color: StatusColor; is_terminal: boolean; auto_archive: boolean }>
    ) => {
      const res = await fetch(`/api/statuses/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const json = await res.json();
      if (!res.ok) {
        return { ok: false, error: json.error || "Could not update status" };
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
        reminderSettings,
        loading,
        previewOpen,
        previewData,
        editingEntry,
        inspectingEntryId,
        emailUpdateEntry,
        openExtractPreview,
        openManualModal,
        openEditModal,
        openEmailUpdateModal,
        closeEmailUpdateModal,
        openInspectDrawer,
        closeInspectDrawer,
        closeModal,
        refreshAll,
        refreshStatuses,
        upsertEntry,
        removeEntry,
        updateEntryStatus,
        toggleArchiveEntry,
        logFollowUp,
        markGhosted,
        bulkUpdateEntries,
        patchEntry,
        deleteEntryById,
        createStatus,
        updateStatusById,
        deleteStatus,
        setAiSettings,
        setReminderSettings,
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
