import { z } from "zod";

export const EntryTypeSchema = z.enum(["hackathon", "job"]);
export type EntryType = z.infer<typeof EntryTypeSchema>;

export const PrioritySchema = z.enum(["low", "medium", "high"]);
export type Priority = z.infer<typeof PrioritySchema>;

export const ExtractionSourceSchema = z.enum(["scraper", "scraper+ai", "text", "text+ai", "manual"]);
export type ExtractionSource = z.infer<typeof ExtractionSourceSchema>;

export const StatusColorSchema = z.enum([
  "slate",
  "blue",
  "indigo",
  "violet",
  "amber",
  "emerald",
  "rose",
  "cyan",
]);
export type StatusColor = z.infer<typeof StatusColorSchema>;

export interface TrackerEntry {
  id: string;
  type: EntryType;
  title: string;
  organization: string;
  url: string;
  platform: string;
  status: string;
  priority: Priority;
  applied_at: string | null;
  deadline: string | null;
  event_start: string | null;
  event_end: string | null;
  location: string;
  mode: string;
  compensation: string;
  role_or_theme: string;
  team_size: string;
  eligibility: string;
  tags: string[];
  description: string;
  requirements: string[];
  notes: string;
  submission_url: string;
  logo_url: string;
  extraction_source: ExtractionSource;
  raw_metadata: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface StatusColumn {
  id: string;
  type: EntryType;
  name: string;
  color: StatusColor;
  position: number;
  is_terminal: boolean;
}

export interface AISettings {
  provider: "none" | "gemini" | "openai";
  apiKey: string;
  model: string;
  hasEnvGemini?: boolean;
  hasEnvOpenAI?: boolean;
}

export interface ExtractedPayload {
  type: EntryType;
  confidence: number;
  title: string;
  organization: string;
  url: string;
  platform: string;
  deadline: string | null;
  event_start: string | null;
  event_end: string | null;
  location: string;
  mode: string;
  compensation: string;
  role_or_theme: string;
  team_size: string;
  eligibility: string;
  tags: string[];
  description: string;
  requirements: string[];
  logo_url: string;
  extraction_source: ExtractionSource;
  warning?: string;
  raw_metadata: Record<string, unknown>;
}

export const CreateEntrySchema = z.object({
  type: EntryTypeSchema,
  title: z.string().trim().min(1, "Title is required"),
  organization: z.string().trim().optional().default(""),
  url: z.string().trim().optional().default(""),
  platform: z.string().trim().optional().default(""),
  status: z.string().trim().min(1, "Status is required"),
  priority: PrioritySchema.optional().default("medium"),
  applied_at: z.string().trim().nullable().optional().default(null),
  deadline: z.string().trim().nullable().optional().default(null),
  event_start: z.string().trim().nullable().optional().default(null),
  event_end: z.string().trim().nullable().optional().default(null),
  location: z.string().trim().optional().default(""),
  mode: z.string().trim().optional().default(""),
  compensation: z.string().trim().optional().default(""),
  role_or_theme: z.string().trim().optional().default(""),
  team_size: z.string().trim().optional().default(""),
  eligibility: z.string().trim().optional().default(""),
  tags: z.array(z.string().trim().min(1)).optional().default([]),
  description: z.string().trim().optional().default(""),
  requirements: z.array(z.string().trim().min(1)).optional().default([]),
  notes: z.string().trim().optional().default(""),
  submission_url: z.string().trim().optional().default(""),
  logo_url: z.string().trim().optional().default(""),
  extraction_source: ExtractionSourceSchema.optional().default("manual"),
  raw_metadata: z.record(z.string(), z.unknown()).optional().default({}),
});

export const UpdateEntrySchema = z.object({
  type: EntryTypeSchema.optional(),
  title: z.string().trim().min(1, "Title is required").optional(),
  organization: z.string().trim().optional(),
  url: z.string().trim().optional(),
  platform: z.string().trim().optional(),
  status: z.string().trim().min(1, "Status is required").optional(),
  priority: PrioritySchema.optional(),
  applied_at: z.string().trim().nullable().optional(),
  deadline: z.string().trim().nullable().optional(),
  event_start: z.string().trim().nullable().optional(),
  event_end: z.string().trim().nullable().optional(),
  location: z.string().trim().optional(),
  mode: z.string().trim().optional(),
  compensation: z.string().trim().optional(),
  role_or_theme: z.string().trim().optional(),
  team_size: z.string().trim().optional(),
  eligibility: z.string().trim().optional(),
  tags: z.array(z.string().trim().min(1)).optional(),
  description: z.string().trim().optional(),
  requirements: z.array(z.string().trim().min(1)).optional(),
  notes: z.string().trim().optional(),
  submission_url: z.string().trim().optional(),
  logo_url: z.string().trim().optional(),
  extraction_source: ExtractionSourceSchema.optional(),
  raw_metadata: z.record(z.string(), z.unknown()).optional(),
});

export const CreateStatusSchema = z.object({
  type: EntryTypeSchema,
  name: z.string().trim().min(1, "Status name is required").max(40),
  color: StatusColorSchema.optional().default("slate"),
  is_terminal: z.boolean().optional().default(false),
});

export const UpdateStatusSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  color: StatusColorSchema.optional(),
  position: z.number().int().min(0).optional(),
  is_terminal: z.boolean().optional(),
});
