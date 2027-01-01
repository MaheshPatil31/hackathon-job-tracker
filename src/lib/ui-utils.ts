import type { EntryType, Priority, StatusColor, StatusColumn, TrackerEntry } from "./types";

export const STATUS_COLORS: Record<
  StatusColor,
  { badge: string; dot: string; border: string; columnBg: string; bar: string }
> = {
  slate: {
    badge:
      "bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-200 dark:border-zinc-700",
    dot: "bg-slate-500 dark:bg-zinc-400",
    border: "border-t-slate-400 dark:border-t-zinc-500",
    columnBg: "bg-slate-100/60 dark:bg-zinc-900/70",
    bar: "bg-slate-500 dark:bg-zinc-400",
  },
  blue: {
    badge:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
    dot: "bg-blue-500",
    border: "border-t-blue-500",
    columnBg: "bg-blue-50/40 dark:bg-blue-950/20",
    bar: "bg-blue-500",
  },
  indigo: {
    badge:
      "bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
    dot: "bg-indigo-500",
    border: "border-t-indigo-500",
    columnBg: "bg-indigo-50/40 dark:bg-indigo-950/20",
    bar: "bg-indigo-500",
  },
  violet: {
    badge:
      "bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-500/15 dark:text-violet-300 dark:border-violet-500/30",
    dot: "bg-violet-500",
    border: "border-t-violet-500",
    columnBg: "bg-violet-50/40 dark:bg-violet-950/20",
    bar: "bg-violet-500",
  },
  cyan: {
    badge:
      "bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30",
    dot: "bg-cyan-500",
    border: "border-t-cyan-500",
    columnBg: "bg-cyan-50/40 dark:bg-cyan-950/20",
    bar: "bg-cyan-500",
  },
  amber: {
    badge:
      "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    dot: "bg-amber-500",
    border: "border-t-amber-500",
    columnBg: "bg-amber-50/40 dark:bg-amber-950/20",
    bar: "bg-amber-500",
  },
  emerald: {
    badge:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
    dot: "bg-emerald-500",
    border: "border-t-emerald-500",
    columnBg: "bg-emerald-50/40 dark:bg-emerald-950/20",
    bar: "bg-emerald-500",
  },
  rose: {
    badge:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    dot: "bg-rose-500",
    border: "border-t-rose-500",
    columnBg: "bg-rose-50/40 dark:bg-rose-950/20",
    bar: "bg-rose-500",
  },
};

export const PRIORITY_STYLES: Record<Priority, { label: string; badge: string; dot: string }> = {
  high: {
    label: "High",
    badge:
      "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30",
    dot: "bg-rose-500",
  },
  medium: {
    label: "Medium",
    badge:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
    dot: "bg-amber-500",
  },
  low: {
    label: "Low",
    badge:
      "bg-slate-100 text-slate-600 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700",
    dot: "bg-slate-400 dark:bg-zinc-500",
  },
};

export interface CountdownInfo {
  label: string;
  shortLabel: string;
  urgency: "overdue" | "urgent" | "soon" | "normal" | "none";
  daysDiff: number | null;
  formattedDate: string;
}

export function getCountdown(isoDate: string | null | undefined): CountdownInfo {
  if (!isoDate) {
    return {
      label: "No deadline",
      shortLabel: "—",
      urgency: "none",
      daysDiff: null,
      formattedDate: "",
    };
  }

  const parsed = new Date(`${isoDate.slice(0, 10)}T23:59:59`);
  if (Number.isNaN(parsed.getTime())) {
    return {
      label: isoDate,
      shortLabel: isoDate,
      urgency: "normal",
      daysDiff: null,
      formattedDate: isoDate,
    };
  }

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDay = new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
  const daysDiff = Math.round(
    (targetDay.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
  );

  const formattedDate = targetDay.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: targetDay.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });

  if (daysDiff < 0) {
    const past = Math.abs(daysDiff);
    return {
      label: past === 1 ? "Overdue by 1 day" : `Overdue by ${past} days`,
      shortLabel: `-${past}d`,
      urgency: "overdue",
      daysDiff,
      formattedDate,
    };
  }
  if (daysDiff === 0) {
    return {
      label: "Due today",
      shortLabel: "Today",
      urgency: "urgent",
      daysDiff: 0,
      formattedDate,
    };
  }
  if (daysDiff === 1) {
    return {
      label: "Due tomorrow",
      shortLabel: "1d left",
      urgency: "urgent",
      daysDiff: 1,
      formattedDate,
    };
  }
  if (daysDiff <= 3) {
    return {
      label: `Due in ${daysDiff} days`,
      shortLabel: `${daysDiff}d left`,
      urgency: "urgent",
      daysDiff,
      formattedDate,
    };
  }
  if (daysDiff <= 10) {
    return {
      label: `Due in ${daysDiff} days`,
      shortLabel: `${daysDiff}d left`,
      urgency: "soon",
      daysDiff,
      formattedDate,
    };
  }
  return {
    label: `In ${daysDiff} days`,
    shortLabel: `${daysDiff}d`,
    urgency: "normal",
    daysDiff,
    formattedDate,
  };
}

export interface WaitingInfo {
  label: string;
  shortLabel: string;
  daysWaiting: number;
  formattedApplied: string;
}

export function getWaitingInfo(
  appliedAt: string | null | undefined,
  fallbackIso?: string
): WaitingInfo {
  const raw = (appliedAt || fallbackIso || "").slice(0, 10);
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return {
      label: "Waiting",
      shortLabel: "—",
      daysWaiting: 0,
      formattedApplied: "",
    };
  }

  const [y, m, d] = raw.split("-").map(Number);
  const appliedDay = new Date(y, m - 1, d);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysWaiting = Math.max(
    0,
    Math.round((todayStart.getTime() - appliedDay.getTime()) / (1000 * 60 * 60 * 24))
  );

  const formattedApplied = appliedDay.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: appliedDay.getFullYear() !== now.getFullYear() ? "numeric" : undefined,
  });

  if (daysWaiting === 0) {
    return {
      label: "Applied today",
      shortLabel: "Today",
      daysWaiting: 0,
      formattedApplied,
    };
  }
  if (daysWaiting === 1) {
    return {
      label: "Waiting 1 day",
      shortLabel: "1d waiting",
      daysWaiting: 1,
      formattedApplied,
    };
  }
  return {
    label: `Waiting ${daysWaiting} days`,
    shortLabel: `${daysWaiting}d waiting`,
    daysWaiting,
    formattedApplied,
  };
}

export function isEntryArchived(entry: TrackerEntry, statuses?: StatusColumn[]): boolean {
  if (entry.is_archived) return true;
  if (!statuses) return false;
  const col = statuses.find((s) => s.type === entry.type && s.name === entry.status);
  return Boolean(col?.auto_archive);
}

export interface StaleInfo {
  isStale: boolean;
  daysSinceActivity: number;
  label: string;
}

export function getStaleInfo(
  entry: TrackerEntry,
  staleJobDays = 14,
  staleHackathonDays = 10
): StaleInfo {
  if (entry.is_archived) {
    return { isStale: false, daysSinceActivity: 0, label: "" };
  }

  const isWaitingJob = entry.type === "job" && entry.status === "Applied";
  const isWaitingHackathon =
    entry.type === "hackathon" &&
    (entry.status === "Pitch Submitted" || entry.status === "Applied");

  if (!isWaitingJob && !isWaitingHackathon) {
    return { isStale: false, daysSinceActivity: 0, label: "" };
  }

  const threshold = isWaitingJob ? staleJobDays : staleHackathonDays;
  const referenceIso = (
    entry.last_followed_up_at ||
    entry.applied_at ||
    entry.updated_at ||
    entry.created_at
  ).slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(referenceIso)) {
    return { isStale: false, daysSinceActivity: 0, label: "" };
  }

  const [y, m, d] = referenceIso.split("-").map(Number);
  const refDay = new Date(y, m - 1, d);
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const daysSinceActivity = Math.max(
    0,
    Math.round((todayStart.getTime() - refDay.getTime()) / (1000 * 60 * 60 * 24))
  );

  if (daysSinceActivity >= threshold) {
    return {
      isStale: true,
      daysSinceActivity,
      label: `Follow-up due (${daysSinceActivity}d)`,
    };
  }
  return { isStale: false, daysSinceActivity, label: "" };
}

function normalizeUrlForCompare(raw: string): string {
  try {
    const u = new URL(raw.trim());
    return `${u.hostname.replace(/^www\./i, "").toLowerCase()}${u.pathname.replace(/\/+$/, "").toLowerCase()}`;
  } catch {
    return raw.trim().toLowerCase().replace(/\/+$/, "");
  }
}

export function findDuplicateEntry(
  entries: TrackerEntry[],
  candidate: { url?: string; title?: string; organization?: string; type?: EntryType }
): TrackerEntry | null {
  const normUrl = candidate.url?.trim() ? normalizeUrlForCompare(candidate.url) : "";
  if (normUrl) {
    const urlMatch = entries.find(
      (e) => e.url.trim() && normalizeUrlForCompare(e.url) === normUrl
    );
    if (urlMatch) return urlMatch;
  }

  const normTitle = (candidate.title ?? "").trim().toLowerCase();
  const normOrg = (candidate.organization ?? "").trim().toLowerCase();
  if (!normTitle || normTitle.length < 4) return null;

  return (
    entries.find((e) => {
      if (candidate.type && e.type !== candidate.type) return false;
      const eTitle = e.title.trim().toLowerCase();
      const eOrg = e.organization.trim().toLowerCase();
      if (eTitle === normTitle && (!normOrg || !eOrg || eOrg === normOrg)) {
        return true;
      }
      if (
        normOrg &&
        eOrg === normOrg &&
        (eTitle.includes(normTitle) || normTitle.includes(eTitle))
      ) {
        return true;
      }
      return false;
    }) ?? null
  );
}

export function countdownBadgeClass(urgency: CountdownInfo["urgency"]): string {
  switch (urgency) {
    case "overdue":
      return "bg-rose-100 text-rose-800 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/35";
    case "urgent":
      return "bg-amber-100 text-amber-900 border-amber-300 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/35";
    case "soon":
      return "bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30";
    case "normal":
      return "bg-slate-100 text-slate-700 border-slate-200 dark:bg-zinc-800 dark:text-zinc-300 dark:border-zinc-700";
    default:
      return "bg-transparent text-slate-400 border-transparent dark:text-zinc-500";
  }
}

export function exportEntriesToJson(entries: TrackerEntry[]) {
  const blob = new Blob([JSON.stringify(entries, null, 2)], { type: "application/json" });
  triggerDownload(blob, `trackforge-export-${new Date().toISOString().slice(0, 10)}.json`);
}

export function exportEntriesToCsv(entries: TrackerEntry[]) {
  const headers = [
    "Type",
    "Title",
    "Organization",
    "Status",
    "Archived",
    "Priority",
    "Platform",
    "Deadline",
    "Applied At",
    "Location",
    "Mode",
    "Compensation / Prize",
    "Role / Themes",
    "Team Members",
    "Outcome",
    "Pitch Deck URL",
    "Submission URL",
    "URL",
    "Tags",
    "Notes",
  ];
  const escapeCsv = (val: string) => `"${val.replace(/"/g, '""')}"`;
  const rows = entries.map((e) =>
    [
      e.type,
      e.title,
      e.organization,
      e.status,
      e.is_archived ? "Yes" : "No",
      e.priority,
      e.platform,
      e.deadline ?? "",
      e.applied_at ?? "",
      e.location,
      e.mode,
      e.compensation,
      e.role_or_theme,
      e.team_members,
      e.outcome,
      e.pitch_url,
      e.submission_url,
      e.url,
      e.tags.join("; "),
      e.notes,
    ]
      .map(escapeCsv)
      .join(",")
  );

  const csv = [headers.join(","), ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, `trackforge-export-${new Date().toISOString().slice(0, 10)}.csv`);
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
