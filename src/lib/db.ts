import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  AISettings,
  EntryType,
  ExtractionSource,
  Priority,
  StatusColor,
  StatusColumn,
  TrackerEntry,
} from "./types";

const DATA_DIR =
  process.env.TRACKFORGE_DATA_DIR ||
  (process.platform === "win32" && process.env.APPDATA
    ? path.join(process.env.APPDATA, "TrackForge")
    : path.join(process.cwd(), "data"));
const DB_PATH = path.join(DATA_DIR, "tracker.db");

export function getDbPath(): string {
  return DB_PATH;
}

declare global {
  var __trackforgeDb: DatabaseSync | undefined;
}

const DEFAULT_STATUSES: Array<{
  type: EntryType;
  name: string;
  color: StatusColor;
  position: number;
  is_terminal: number;
}> = [
  // Hackathons
  { type: "hackathon", name: "Interested", color: "slate", position: 0, is_terminal: 0 },
  { type: "hackathon", name: "Registered", color: "blue", position: 1, is_terminal: 0 },
  { type: "hackathon", name: "Building", color: "violet", position: 2, is_terminal: 0 },
  { type: "hackathon", name: "Submitted", color: "amber", position: 3, is_terminal: 0 },
  { type: "hackathon", name: "Finalist / Won", color: "emerald", position: 4, is_terminal: 1 },
  { type: "hackathon", name: "Archived", color: "rose", position: 5, is_terminal: 1 },
  // Jobs
  { type: "job", name: "Saved", color: "slate", position: 0, is_terminal: 0 },
  { type: "job", name: "Applied", color: "blue", position: 1, is_terminal: 0 },
  { type: "job", name: "Assessment / OA", color: "cyan", position: 2, is_terminal: 0 },
  { type: "job", name: "Interview", color: "amber", position: 3, is_terminal: 0 },
  { type: "job", name: "Offer", color: "emerald", position: 4, is_terminal: 1 },
  { type: "job", name: "Rejected", color: "rose", position: 5, is_terminal: 1 },
];

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('hackathon', 'job')),
      title TEXT NOT NULL,
      organization TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      platform TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
      applied_at TEXT,
      deadline TEXT,
      event_start TEXT,
      event_end TEXT,
      location TEXT NOT NULL DEFAULT '',
      mode TEXT NOT NULL DEFAULT '',
      compensation TEXT NOT NULL DEFAULT '',
      role_or_theme TEXT NOT NULL DEFAULT '',
      team_size TEXT NOT NULL DEFAULT '',
      eligibility TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '[]',
      description TEXT NOT NULL DEFAULT '',
      requirements TEXT NOT NULL DEFAULT '[]',
      notes TEXT NOT NULL DEFAULT '',
      submission_url TEXT NOT NULL DEFAULT '',
      logo_url TEXT NOT NULL DEFAULT '',
      extraction_source TEXT NOT NULL DEFAULT 'manual',
      raw_metadata TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_entries_type ON entries(type);
    CREATE INDEX IF NOT EXISTS idx_entries_status ON entries(status);
    CREATE INDEX IF NOT EXISTS idx_entries_deadline ON entries(deadline);

    CREATE TABLE IF NOT EXISTS statuses (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL CHECK (type IN ('hackathon', 'job')),
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT 'slate',
      position INTEGER NOT NULL DEFAULT 0,
      is_terminal INTEGER NOT NULL DEFAULT 0,
      UNIQUE(type, name)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const countRow = db.prepare("SELECT COUNT(*) as count FROM statuses").get() as { count: number } | undefined;
  if (!countRow || Number(countRow.count) === 0) {
    const insert = db.prepare(
      "INSERT OR IGNORE INTO statuses (id, type, name, color, position, is_terminal) VALUES (?, ?, ?, ?, ?, ?)"
    );
    for (const s of DEFAULT_STATUSES) {
      insert.run(crypto.randomUUID(), s.type, s.name, s.color, s.position, s.is_terminal);
    }
  }
}

export function getDb(): DatabaseSync {
  if (!globalThis.__trackforgeDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const db = new DatabaseSync(DB_PATH);
    initSchema(db);
    globalThis.__trackforgeDb = db;
  }
  return globalThis.__trackforgeDb;
}

function safeJsonParse<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string" || !value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function mapEntryRow(row: Record<string, unknown>): TrackerEntry {
  return {
    id: String(row.id),
    type: row.type as EntryType,
    title: String(row.title ?? ""),
    organization: String(row.organization ?? ""),
    url: String(row.url ?? ""),
    platform: String(row.platform ?? ""),
    status: String(row.status ?? ""),
    priority: (row.priority as Priority) ?? "medium",
    applied_at: row.applied_at ? String(row.applied_at) : null,
    deadline: row.deadline ? String(row.deadline) : null,
    event_start: row.event_start ? String(row.event_start) : null,
    event_end: row.event_end ? String(row.event_end) : null,
    location: String(row.location ?? ""),
    mode: String(row.mode ?? ""),
    compensation: String(row.compensation ?? ""),
    role_or_theme: String(row.role_or_theme ?? ""),
    team_size: String(row.team_size ?? ""),
    eligibility: String(row.eligibility ?? ""),
    tags: safeJsonParse<string[]>(row.tags, []),
    description: String(row.description ?? ""),
    requirements: safeJsonParse<string[]>(row.requirements, []),
    notes: String(row.notes ?? ""),
    submission_url: String(row.submission_url ?? ""),
    logo_url: String(row.logo_url ?? ""),
    extraction_source: (row.extraction_source as ExtractionSource) ?? "manual",
    raw_metadata: safeJsonParse<Record<string, unknown>>(row.raw_metadata, {}),
    created_at: String(row.created_at ?? ""),
    updated_at: String(row.updated_at ?? ""),
  };
}

export function listEntries(filters?: {
  type?: EntryType;
  status?: string;
  search?: string;
}): TrackerEntry[] {
  const db = getDb();
  const clauses: string[] = [];
  const params: (string | number | null)[] = [];

  if (filters?.type) {
    clauses.push("type = ?");
    params.push(filters.type);
  }
  if (filters?.status) {
    clauses.push("status = ?");
    params.push(filters.status);
  }
  if (filters?.search && filters.search.trim()) {
    const q = `%${filters.search.trim().toLowerCase()}%`;
    clauses.push(
      "(LOWER(title) LIKE ? OR LOWER(organization) LIKE ? OR LOWER(platform) LIKE ? OR LOWER(tags) LIKE ? OR LOWER(notes) LIKE ? OR LOWER(location) LIKE ?)"
    );
    params.push(q, q, q, q, q, q);
  }

  const where = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const rows = db
    .prepare(`SELECT * FROM entries ${where} ORDER BY updated_at DESC`)
    .all(...params);
  return rows.map(mapEntryRow);
}

export function getEntryById(id: string): TrackerEntry | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM entries WHERE id = ?").get(id);
  return row ? mapEntryRow(row) : null;
}

export function createEntry(
  input: Omit<TrackerEntry, "id" | "created_at" | "updated_at">
): TrackerEntry {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO entries (
      id, type, title, organization, url, platform, status, priority,
      applied_at, deadline, event_start, event_end, location, mode,
      compensation, role_or_theme, team_size, eligibility, tags,
      description, requirements, notes, submission_url, logo_url,
      extraction_source, raw_metadata, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?
    )
  `).run(
    id,
    input.type,
    input.title,
    input.organization,
    input.url,
    input.platform,
    input.status,
    input.priority,
    input.applied_at,
    input.deadline,
    input.event_start,
    input.event_end,
    input.location,
    input.mode,
    input.compensation,
    input.role_or_theme,
    input.team_size,
    input.eligibility,
    JSON.stringify(input.tags ?? []),
    input.description,
    JSON.stringify(input.requirements ?? []),
    input.notes,
    input.submission_url,
    input.logo_url,
    input.extraction_source,
    JSON.stringify(input.raw_metadata ?? {}),
    now,
    now
  );

  return getEntryById(id)!;
}

export function updateEntry(
  id: string,
  patch: Partial<Omit<TrackerEntry, "id" | "created_at" | "updated_at">>
): TrackerEntry | null {
  const existing = getEntryById(id);
  if (!existing) return null;

  const cleanPatch = Object.fromEntries(
    Object.entries(patch).filter(([, value]) => value !== undefined)
  ) as Partial<Omit<TrackerEntry, "id" | "created_at" | "updated_at">>;

  const merged: TrackerEntry = {
    ...existing,
    ...cleanPatch,
    updated_at: new Date().toISOString(),
  };

  const db = getDb();
  db.prepare(`
    UPDATE entries SET
      type = ?, title = ?, organization = ?, url = ?, platform = ?, status = ?, priority = ?,
      applied_at = ?, deadline = ?, event_start = ?, event_end = ?, location = ?, mode = ?,
      compensation = ?, role_or_theme = ?, team_size = ?, eligibility = ?, tags = ?,
      description = ?, requirements = ?, notes = ?, submission_url = ?, logo_url = ?,
      extraction_source = ?, raw_metadata = ?, updated_at = ?
    WHERE id = ?
  `).run(
    merged.type,
    merged.title,
    merged.organization,
    merged.url,
    merged.platform,
    merged.status,
    merged.priority,
    merged.applied_at,
    merged.deadline,
    merged.event_start,
    merged.event_end,
    merged.location,
    merged.mode,
    merged.compensation,
    merged.role_or_theme,
    merged.team_size,
    merged.eligibility,
    JSON.stringify(merged.tags ?? []),
    merged.description,
    JSON.stringify(merged.requirements ?? []),
    merged.notes,
    merged.submission_url,
    merged.logo_url,
    merged.extraction_source,
    JSON.stringify(merged.raw_metadata ?? {}),
    merged.updated_at,
    id
  );

  return getEntryById(id);
}

export function deleteEntry(id: string): boolean {
  const db = getDb();
  const res = db.prepare("DELETE FROM entries WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function listStatuses(type?: EntryType): StatusColumn[] {
  const db = getDb();
  const rows = type
    ? db.prepare("SELECT * FROM statuses WHERE type = ? ORDER BY position ASC").all(type)
    : db.prepare("SELECT * FROM statuses ORDER BY type ASC, position ASC").all();

  return rows.map((row) => ({
    id: String(row.id),
    type: row.type as EntryType,
    name: String(row.name),
    color: (row.color as StatusColor) ?? "slate",
    position: Number(row.position ?? 0),
    is_terminal: Boolean(row.is_terminal),
  }));
}

export function createStatus(input: {
  type: EntryType;
  name: string;
  color: StatusColor;
  is_terminal?: boolean;
}): StatusColumn {
  const db = getDb();
  const maxPosRow = db
    .prepare("SELECT MAX(position) as maxPos FROM statuses WHERE type = ?")
    .get(input.type) as { maxPos: number | null } | undefined;
  const position = maxPosRow?.maxPos != null ? Number(maxPosRow.maxPos) + 1 : 0;
  const id = crypto.randomUUID();

  db.prepare(
    "INSERT INTO statuses (id, type, name, color, position, is_terminal) VALUES (?, ?, ?, ?, ?, ?)"
  ).run(id, input.type, input.name, input.color, position, input.is_terminal ? 1 : 0);

  return {
    id,
    type: input.type,
    name: input.name,
    color: input.color,
    position,
    is_terminal: Boolean(input.is_terminal),
  };
}

export function updateStatus(
  id: string,
  patch: Partial<{ name: string; color: StatusColor; position: number; is_terminal: boolean }>
): StatusColumn | null {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM statuses WHERE id = ?").get(id);
  if (!existing) return null;

  const oldName = String(existing.name);
  const type = existing.type as EntryType;
  const newName = patch.name ?? oldName;
  const newColor = patch.color ?? (existing.color as StatusColor);
  const newPosition = patch.position ?? Number(existing.position);
  const newTerminal =
    patch.is_terminal !== undefined ? (patch.is_terminal ? 1 : 0) : Number(existing.is_terminal);

  db.prepare(
    "UPDATE statuses SET name = ?, color = ?, position = ?, is_terminal = ? WHERE id = ?"
  ).run(newName, newColor, newPosition, newTerminal, id);

  if (newName !== oldName) {
    db.prepare("UPDATE entries SET status = ? WHERE type = ? AND status = ?").run(
      newName,
      type,
      oldName
    );
  }

  return {
    id,
    type,
    name: newName,
    color: newColor,
    position: newPosition,
    is_terminal: Boolean(newTerminal),
  };
}

export function deleteStatus(id: string): boolean {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM statuses WHERE id = ?").get(id);
  if (!existing) return false;

  const type = existing.type as EntryType;
  const oldName = String(existing.name);
  const fallback = db
    .prepare("SELECT name FROM statuses WHERE type = ? AND id != ? ORDER BY position ASC LIMIT 1")
    .get(type, id) as { name: string } | undefined;

  if (!fallback) {
    throw new Error("Cannot delete the last status column.");
  }

  db.prepare("UPDATE entries SET status = ? WHERE type = ? AND status = ?").run(
    fallback.name,
    type,
    oldName
  );
  const res = db.prepare("DELETE FROM statuses WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function getAISettings(includeSecret = false): AISettings {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(String(r.key), String(r.value));
  }

  const hasEnvGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasEnvOpenAI = Boolean(process.env.OPENAI_API_KEY);

  let provider = (map.get("ai_provider") as AISettings["provider"]) ?? "none";
  let apiKey = map.get("ai_api_key") ?? "";
  let model = map.get("ai_model") ?? "";

  if (provider === "none" && !map.has("ai_provider")) {
    if (hasEnvGemini) {
      provider = "gemini";
      model = "gemini-2.5-flash";
    } else if (hasEnvOpenAI) {
      provider = "openai";
      model = "gpt-4o-mini";
    }
  }

  if (!apiKey) {
    if (provider === "gemini" && process.env.GEMINI_API_KEY) {
      apiKey = process.env.GEMINI_API_KEY;
    } else if (provider === "openai" && process.env.OPENAI_API_KEY) {
      apiKey = process.env.OPENAI_API_KEY;
    }
  }

  if (!model) {
    model = provider === "openai" ? "gpt-4o-mini" : "gemini-2.5-flash";
  }

  return {
    provider,
    apiKey: includeSecret ? apiKey : apiKey ? maskApiKey(apiKey) : "",
    model,
    hasEnvGemini,
    hasEnvOpenAI,
  };
}

function maskApiKey(key: string): string {
  if (key.length <= 8) return "••••••••";
  return `${key.slice(0, 4)}••••••••${key.slice(-4)}`;
}

export function saveAISettings(input: {
  provider: "none" | "gemini" | "openai";
  apiKey?: string;
  model?: string;
}): AISettings {
  const db = getDb();
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );

  upsert.run("ai_provider", input.provider);
  if (input.model !== undefined) {
    upsert.run("ai_model", input.model.trim());
  }
  if (input.apiKey !== undefined && !input.apiKey.includes("••••")) {
    upsert.run("ai_api_key", input.apiKey.trim());
  }

  return getAISettings(false);
}
