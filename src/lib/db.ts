import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type {
  AISettings,
  DueReminderItem,
  EntryType,
  ExtractionSource,
  Priority,
  ReminderSettings,
  StatusColor,
  StatusColumn,
  StatusHistoryEvent,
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
  auto_archive: number;
}> = [
  // Hackathons (8-stage multi-round funnel)
  { type: "hackathon", name: "Interested", color: "slate", position: 0, is_terminal: 0, auto_archive: 0 },
  { type: "hackathon", name: "Applied", color: "blue", position: 1, is_terminal: 0, auto_archive: 0 },
  { type: "hackathon", name: "Pitch Submitted", color: "indigo", position: 2, is_terminal: 0, auto_archive: 0 },
  { type: "hackathon", name: "Selected", color: "cyan", position: 3, is_terminal: 0, auto_archive: 0 },
  { type: "hackathon", name: "In Hackathon", color: "violet", position: 4, is_terminal: 0, auto_archive: 0 },
  { type: "hackathon", name: "Won", color: "emerald", position: 5, is_terminal: 1, auto_archive: 0 },
  { type: "hackathon", name: "Not Selected", color: "rose", position: 6, is_terminal: 1, auto_archive: 1 },
  { type: "hackathon", name: "Lost", color: "rose", position: 7, is_terminal: 1, auto_archive: 1 },
  // Jobs
  { type: "job", name: "Saved", color: "slate", position: 0, is_terminal: 0, auto_archive: 0 },
  { type: "job", name: "Applied", color: "blue", position: 1, is_terminal: 0, auto_archive: 0 },
  { type: "job", name: "Assessment / OA", color: "cyan", position: 2, is_terminal: 0, auto_archive: 0 },
  { type: "job", name: "Interview", color: "amber", position: 3, is_terminal: 0, auto_archive: 0 },
  { type: "job", name: "Offer Letter", color: "emerald", position: 4, is_terminal: 1, auto_archive: 0 },
  { type: "job", name: "Rejected", color: "rose", position: 5, is_terminal: 1, auto_archive: 1 },
  { type: "job", name: "Ghosted", color: "slate", position: 6, is_terminal: 1, auto_archive: 1 },
];

function ensureColumn(db: DatabaseSync, table: string, column: string, definition: string) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

function migrateV2Pipelines(db: DatabaseSync) {
  const flag = db
    .prepare("SELECT value FROM settings WHERE key = 'migration_v2_pipelines'")
    .get() as { value: string } | undefined;
  if (flag?.value === "1") return;

  db.exec("BEGIN");
  try {
    // 1. Migrate legacy hackathon entry statuses safely (never delete rows)
    const hackathonRenames: Array<[string, string]> = [
      ["Registered", "Applied"],
      ["Building", "In Hackathon"],
      ["Submitted", "Pitch Submitted"],
      ["Finalist / Won", "Won"],
    ];
    for (const [oldName, newName] of hackathonRenames) {
      db.prepare("UPDATE entries SET status = ? WHERE type = 'hackathon' AND status = ?").run(
        newName,
        oldName
      );
      const hasNew = db
        .prepare("SELECT id FROM statuses WHERE type = 'hackathon' AND name = ?")
        .get(newName);
      if (hasNew) {
        db.prepare("DELETE FROM statuses WHERE type = 'hackathon' AND name = ?").run(oldName);
      } else {
        db.prepare("UPDATE statuses SET name = ? WHERE type = 'hackathon' AND name = ?").run(
          newName,
          oldName
        );
      }
    }

    // Mark previously archived hackathons as is_archived = 1 and remove legacy 'Archived' column
    db.prepare(
      "UPDATE entries SET is_archived = 1 WHERE type = 'hackathon' AND status = 'Archived'"
    ).run();
    db.prepare("DELETE FROM statuses WHERE type = 'hackathon' AND name = 'Archived'").run();

    // 2. Migrate legacy job statuses ('Offer' -> 'Offer Letter', auto-archive 'Rejected')
    db.prepare("UPDATE entries SET status = 'Offer Letter' WHERE type = 'job' AND status = 'Offer'").run();
    const hasOfferLetter = db
      .prepare("SELECT id FROM statuses WHERE type = 'job' AND name = 'Offer Letter'")
      .get();
    if (hasOfferLetter) {
      db.prepare("DELETE FROM statuses WHERE type = 'job' AND name = 'Offer'").run();
    } else {
      db.prepare(
        "UPDATE statuses SET name = 'Offer Letter' WHERE type = 'job' AND name = 'Offer'"
      ).run();
    }
    db.prepare(
      "UPDATE entries SET is_archived = 1 WHERE type = 'job' AND status = 'Rejected'"
    ).run();

    // 3. Upsert all v2 default statuses with updated ordering, colors, terminal & auto_archive flags
    const upsertStatus = db.prepare(`
      INSERT INTO statuses (id, type, name, color, position, is_terminal, auto_archive)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(type, name) DO UPDATE SET
        color = excluded.color,
        position = excluded.position,
        is_terminal = excluded.is_terminal,
        auto_archive = excluded.auto_archive
    `);
    for (const s of DEFAULT_STATUSES) {
      upsertStatus.run(
        crypto.randomUUID(),
        s.type,
        s.name,
        s.color,
        s.position,
        s.is_terminal,
        s.auto_archive
      );
    }

    // Push any user-created custom statuses after the defaults so positions stay unique/ordered
    for (const entryType of ["hackathon", "job"] as EntryType[]) {
      const defaultsForType = DEFAULT_STATUSES.filter((s) => s.type === entryType);
      const defaultNames = new Set(defaultsForType.map((s) => s.name));
      let nextPos = defaultsForType.length;
      const existing = db
        .prepare("SELECT id, name FROM statuses WHERE type = ? ORDER BY position ASC")
        .all(entryType) as Array<{ id: string; name: string }>;
      for (const row of existing) {
        if (!defaultNames.has(row.name)) {
          db.prepare("UPDATE statuses SET position = ? WHERE id = ?").run(nextPos++, row.id);
        }
      }
    }

    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('migration_v2_pipelines', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

function migrateV3Activity(db: DatabaseSync) {
  const flag = db
    .prepare("SELECT value FROM settings WHERE key = 'migration_v3_activity'")
    .get() as { value: string } | undefined;
  if (flag?.value === "1") return;

  db.exec("BEGIN");
  try {
    // 1. Add 'Ghosted' auto-archive stage for Jobs if missing
    const hasGhosted = db
      .prepare("SELECT id FROM statuses WHERE type = 'job' AND name = 'Ghosted'")
      .get();
    if (!hasGhosted) {
      const maxPosRow = db
        .prepare("SELECT MAX(position) as maxPos FROM statuses WHERE type = 'job'")
        .get() as { maxPos: number | null } | undefined;
      const pos = maxPosRow?.maxPos != null ? Number(maxPosRow.maxPos) + 1 : 6;
      db.prepare(
        "INSERT OR IGNORE INTO statuses (id, type, name, color, position, is_terminal, auto_archive) VALUES (?, 'job', 'Ghosted', 'slate', ?, 1, 1)"
      ).run(crypto.randomUUID(), pos);
    }

    // 2. Backfill initial status_history for existing entries that don't have one yet
    const rows = db
      .prepare("SELECT id, status, applied_at, created_at, status_history FROM entries")
      .all() as Array<{
      id: string;
      status: string;
      applied_at: string | null;
      created_at: string;
      status_history: string;
    }>;

    const updateHist = db.prepare("UPDATE entries SET status_history = ? WHERE id = ?");
    for (const r of rows) {
      const parsed = safeJsonParse<StatusHistoryEvent[]>(r.status_history, []);
      if (parsed.length === 0) {
        const initialAt = r.applied_at ? `${r.applied_at}T12:00:00.000Z` : r.created_at;
        updateHist.run(JSON.stringify([{ status: r.status, at: initialAt }]), r.id);
      }
    }

    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('migration_v3_activity', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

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
      pitch_url TEXT NOT NULL DEFAULT '',
      team_members TEXT NOT NULL DEFAULT '',
      outcome TEXT NOT NULL DEFAULT '',
      is_archived INTEGER NOT NULL DEFAULT 0,
      status_history TEXT NOT NULL DEFAULT '[]',
      last_followed_up_at TEXT,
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
      auto_archive INTEGER NOT NULL DEFAULT 0,
      UNIQUE(type, name)
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  // Idempotent column migrations for existing databases
  ensureColumn(db, "entries", "is_archived", "INTEGER NOT NULL DEFAULT 0");
  ensureColumn(db, "entries", "pitch_url", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "entries", "team_members", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "entries", "outcome", "TEXT NOT NULL DEFAULT ''");
  ensureColumn(db, "entries", "status_history", "TEXT NOT NULL DEFAULT '[]'");
  ensureColumn(db, "entries", "last_followed_up_at", "TEXT");
  ensureColumn(db, "statuses", "auto_archive", "INTEGER NOT NULL DEFAULT 0");
  db.exec("CREATE INDEX IF NOT EXISTS idx_entries_archived ON entries(is_archived)");

  const countRow = db.prepare("SELECT COUNT(*) as count FROM statuses").get() as { count: number } | undefined;
  if (!countRow || Number(countRow.count) === 0) {
    const insert = db.prepare(
      "INSERT OR IGNORE INTO statuses (id, type, name, color, position, is_terminal, auto_archive) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    for (const s of DEFAULT_STATUSES) {
      insert.run(
        crypto.randomUUID(),
        s.type,
        s.name,
        s.color,
        s.position,
        s.is_terminal,
        s.auto_archive
      );
    }
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('migration_v2_pipelines', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('migration_v3_activity', '1') ON CONFLICT(key) DO UPDATE SET value = '1'"
    ).run();
  } else {
    migrateV2Pipelines(db);
    migrateV3Activity(db);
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
    pitch_url: String(row.pitch_url ?? ""),
    team_members: String(row.team_members ?? ""),
    outcome: String(row.outcome ?? ""),
    is_archived: Boolean(row.is_archived),
    status_history: safeJsonParse<StatusHistoryEvent[]>(row.status_history, []),
    last_followed_up_at: row.last_followed_up_at ? String(row.last_followed_up_at) : null,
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
  input: Omit<TrackerEntry, "id" | "created_at" | "updated_at" | "status_history"> & {
    status_history?: StatusHistoryEvent[];
  }
): TrackerEntry {
  const db = getDb();
  const id = crypto.randomUUID();
  const now = new Date().toISOString();

  const statusRow = db
    .prepare("SELECT auto_archive FROM statuses WHERE type = ? AND name = ?")
    .get(input.type, input.status) as { auto_archive: number } | undefined;
  const shouldArchive = Boolean(input.is_archived || statusRow?.auto_archive);
  const initialHistory: StatusHistoryEvent[] =
    input.status_history && input.status_history.length > 0
      ? input.status_history
      : [{ status: input.status, at: now }];

  db.prepare(`
    INSERT INTO entries (
      id, type, title, organization, url, platform, status, priority,
      applied_at, deadline, event_start, event_end, location, mode,
      compensation, role_or_theme, team_size, eligibility, tags,
      description, requirements, notes, submission_url, pitch_url,
      team_members, outcome, is_archived, status_history, last_followed_up_at,
      logo_url, extraction_source, raw_metadata, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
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
    input.pitch_url ?? "",
    input.team_members ?? "",
    input.outcome ?? "",
    shouldArchive ? 1 : 0,
    JSON.stringify(initialHistory),
    input.last_followed_up_at ?? null,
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

  const db = getDb();
  const now = new Date().toISOString();
  const nextType = cleanPatch.type ?? existing.type;
  const nextStatus = cleanPatch.status ?? existing.status;

  let nextArchived = existing.is_archived;
  if (cleanPatch.is_archived !== undefined) {
    nextArchived = Boolean(cleanPatch.is_archived);
  } else if (cleanPatch.status !== undefined && cleanPatch.status !== existing.status) {
    const oldStatusRow = db
      .prepare("SELECT auto_archive FROM statuses WHERE type = ? AND name = ?")
      .get(existing.type, existing.status) as { auto_archive: number } | undefined;
    const newStatusRow = db
      .prepare("SELECT auto_archive FROM statuses WHERE type = ? AND name = ?")
      .get(nextType, nextStatus) as { auto_archive: number } | undefined;

    if (newStatusRow?.auto_archive) {
      nextArchived = true;
    } else if (oldStatusRow?.auto_archive && !newStatusRow?.auto_archive) {
      nextArchived = false;
    }
  }

  // Append automatic stage transition / follow-up history events
  const nextHistory: StatusHistoryEvent[] = Array.isArray(existing.status_history)
    ? [...existing.status_history]
    : [];
  if (cleanPatch.status !== undefined && cleanPatch.status !== existing.status) {
    nextHistory.push({ status: nextStatus, at: now });
  } else if (
    cleanPatch.last_followed_up_at !== undefined &&
    cleanPatch.last_followed_up_at &&
    cleanPatch.last_followed_up_at !== existing.last_followed_up_at
  ) {
    nextHistory.push({ status: nextStatus, at: now, note: "Follow-up logged" });
  }

  const patchKeys = Object.keys(cleanPatch);
  const isArchiveOnlyToggle =
    patchKeys.length === 1 && patchKeys[0] === "is_archived" && nextArchived;

  const merged: TrackerEntry = {
    ...existing,
    ...cleanPatch,
    is_archived: nextArchived,
    status_history: nextHistory,
    updated_at: isArchiveOnlyToggle ? existing.updated_at : now,
  };

  db.prepare(`
    UPDATE entries SET
      type = ?, title = ?, organization = ?, url = ?, platform = ?, status = ?, priority = ?,
      applied_at = ?, deadline = ?, event_start = ?, event_end = ?, location = ?, mode = ?,
      compensation = ?, role_or_theme = ?, team_size = ?, eligibility = ?, tags = ?,
      description = ?, requirements = ?, notes = ?, submission_url = ?, pitch_url = ?,
      team_members = ?, outcome = ?, is_archived = ?, status_history = ?, last_followed_up_at = ?,
      logo_url = ?, extraction_source = ?, raw_metadata = ?, updated_at = ?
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
    merged.pitch_url,
    merged.team_members,
    merged.outcome,
    merged.is_archived ? 1 : 0,
    JSON.stringify(merged.status_history),
    merged.last_followed_up_at,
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
    auto_archive: Boolean(row.auto_archive),
  }));
}

export function createStatus(input: {
  type: EntryType;
  name: string;
  color: StatusColor;
  is_terminal?: boolean;
  auto_archive?: boolean;
}): StatusColumn {
  const db = getDb();
  const maxPosRow = db
    .prepare("SELECT MAX(position) as maxPos FROM statuses WHERE type = ?")
    .get(input.type) as { maxPos: number | null } | undefined;
  const position = maxPosRow?.maxPos != null ? Number(maxPosRow.maxPos) + 1 : 0;
  const id = crypto.randomUUID();
  const autoArchive = Boolean(input.auto_archive);
  const isTerminal = Boolean(input.is_terminal || autoArchive);

  db.prepare(
    "INSERT INTO statuses (id, type, name, color, position, is_terminal, auto_archive) VALUES (?, ?, ?, ?, ?, ?, ?)"
  ).run(id, input.type, input.name, input.color, position, isTerminal ? 1 : 0, autoArchive ? 1 : 0);

  return {
    id,
    type: input.type,
    name: input.name,
    color: input.color,
    position,
    is_terminal: isTerminal,
    auto_archive: autoArchive,
  };
}

export function updateStatus(
  id: string,
  patch: Partial<{
    name: string;
    color: StatusColor;
    position: number;
    is_terminal: boolean;
    auto_archive: boolean;
  }>
): StatusColumn | null {
  const db = getDb();
  const existing = db.prepare("SELECT * FROM statuses WHERE id = ?").get(id);
  if (!existing) return null;

  const oldName = String(existing.name);
  const type = existing.type as EntryType;
  const newName = patch.name ?? oldName;
  const newColor = patch.color ?? (existing.color as StatusColor);
  const newPosition = patch.position ?? Number(existing.position);
  const newAutoArchive =
    patch.auto_archive !== undefined
      ? patch.auto_archive
        ? 1
        : 0
      : Number(existing.auto_archive ?? 0);
  const newTerminal =
    patch.is_terminal !== undefined
      ? patch.is_terminal || newAutoArchive === 1
        ? 1
        : 0
      : newAutoArchive === 1
      ? 1
      : Number(existing.is_terminal);

  db.prepare(
    "UPDATE statuses SET name = ?, color = ?, position = ?, is_terminal = ?, auto_archive = ? WHERE id = ?"
  ).run(newName, newColor, newPosition, newTerminal, newAutoArchive, id);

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
    auto_archive: Boolean(newAutoArchive),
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

export function getReminderSettings(): ReminderSettings {
  const db = getDb();
  const rows = db.prepare("SELECT key, value FROM settings").all();
  const map = new Map<string, string>();
  for (const r of rows) {
    map.set(String(r.key), String(r.value));
  }

  const enabled = map.has("reminders_enabled") ? map.get("reminders_enabled") !== "0" : true;
  const rawLead = Number(map.get("reminders_lead_hours") ?? "24");
  const leadHours: 24 | 48 | 72 = rawLead === 72 ? 72 : rawLead === 48 ? 48 : 24;
  const includeOverdue = map.has("reminders_include_overdue")
    ? map.get("reminders_include_overdue") !== "0"
    : true;
  const staleJobDays = Math.max(3, Math.min(90, Number(map.get("stale_job_days") ?? "14") || 14));
  const staleHackathonDays = Math.max(
    3,
    Math.min(60, Number(map.get("stale_hackathon_days") ?? "10") || 10)
  );

  return {
    enabled,
    leadHours,
    includeOverdue,
    staleJobDays,
    staleHackathonDays,
  };
}

export function saveReminderSettings(input: Partial<ReminderSettings>): ReminderSettings {
  const db = getDb();
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );

  if (input.enabled !== undefined) {
    upsert.run("reminders_enabled", input.enabled ? "1" : "0");
  }
  if (input.leadHours !== undefined) {
    upsert.run("reminders_lead_hours", String(input.leadHours));
  }
  if (input.includeOverdue !== undefined) {
    upsert.run("reminders_include_overdue", input.includeOverdue ? "1" : "0");
  }
  if (input.staleJobDays !== undefined) {
    upsert.run("stale_job_days", String(Math.max(3, Math.min(90, Math.round(input.staleJobDays)))));
  }
  if (input.staleHackathonDays !== undefined) {
    upsert.run(
      "stale_hackathon_days",
      String(Math.max(3, Math.min(60, Math.round(input.staleHackathonDays))))
    );
  }

  return getReminderSettings();
}

export function getDueReminders(): { settings: ReminderSettings; reminders: DueReminderItem[] } {
  const settings = getReminderSettings();
  const allEntries = listEntries();
  const allStatuses = listStatuses();
  const autoArchiveSet = new Set(
    allStatuses.filter((s) => s.auto_archive).map((s) => `${s.type}:${s.name}`)
  );

  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const maxDays = Math.ceil(settings.leadHours / 24);

  const reminders: DueReminderItem[] = [];

  for (const entry of allEntries) {
    if (entry.is_archived || autoArchiveSet.has(`${entry.type}:${entry.status}`)) continue;
    if (!entry.deadline || !/^\d{4}-\d{2}-\d{2}/.test(entry.deadline)) continue;

    const [y, m, d] = entry.deadline.slice(0, 10).split("-").map(Number);
    const targetDay = new Date(y, m - 1, d);
    const daysDiff = Math.round(
      (targetDay.getTime() - todayStart.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysDiff < 0 && !settings.includeOverdue) continue;
    if (daysDiff > maxDays) continue;

    let urgencyLabel = "";
    if (daysDiff < 0) {
      const past = Math.abs(daysDiff);
      urgencyLabel = past === 1 ? "Overdue by 1 day" : `Overdue by ${past} days`;
    } else if (daysDiff === 0) {
      urgencyLabel = "Due today";
    } else if (daysDiff === 1) {
      urgencyLabel = "Due tomorrow";
    } else {
      urgencyLabel = `Due in ${daysDiff} days`;
    }

    reminders.push({
      entryId: entry.id,
      type: entry.type,
      title: entry.title,
      organization: entry.organization,
      status: entry.status,
      deadline: entry.deadline.slice(0, 10),
      daysDiff,
      urgencyLabel,
    });
  }

  reminders.sort((a, b) => a.daysDiff - b.daysDiff);
  return { settings, reminders };
}
