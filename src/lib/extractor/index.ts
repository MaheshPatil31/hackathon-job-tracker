import { getAISettings } from "@/lib/db";
import type { EntryType, ExtractedPayload } from "@/lib/types";
import { enrichWithAI } from "./ai";
import {
  classifyEntryType,
  cleanWhitespace,
  detectPlatform,
  extractBulletHighlights,
  extractCompensationFromText,
  extractDatesFromText,
  extractHackathonPersonalFields,
  extractModeAndLocation,
  extractOrganizerFromText,
  extractSlugFallback,
  extractTagsFromText,
  extractTeamSize,
  inferSuggestedStatus,
  normalizeAndValidateUrl,
} from "./heuristics";
import { scrapeUrl } from "./platforms";

export async function extractOpportunityFromUrl(
  rawUrl: string,
  options?: { forceType?: EntryType }
): Promise<ExtractedPayload> {
  const url = normalizeAndValidateUrl(rawUrl);
  const { payload, pageText } = await scrapeUrl(url);

  const settings = getAISettings(true);
  const enriched = await enrichWithAI(payload, pageText, settings);

  if (options?.forceType) {
    return { ...enriched, type: options.forceType };
  }
  return enriched;
}

export async function extractOpportunityFromText(
  rawText: string,
  options?: { url?: string; forceType?: EntryType }
): Promise<ExtractedPayload> {
  const text = rawText.trim();
  if (text.length < 20) {
    throw new Error("Please paste a bit more text from the posting so details can be extracted.");
  }

  let parsedUrl: URL | null = null;
  let platformName = "Pasted Text";
  let platformLikelyType: EntryType | null = null;
  let slugFallback = { title: "", organization: "" };

  if (options?.url?.trim()) {
    try {
      parsedUrl = normalizeAndValidateUrl(options.url);
      const p = detectPlatform(parsedUrl);
      platformName = p.name;
      platformLikelyType = p.likelyType;
      slugFallback = extractSlugFallback(parsedUrl);
    } catch {
      // ignore invalid optional url
    }
  }

  const lines = text
    .split(/\r?\n/)
    .map((l) => cleanWhitespace(l))
    .filter(Boolean);

  const firstTitleLine =
    lines.find((l) => l.length >= 4 && l.length <= 100) ?? slugFallback.title ?? "Untitled Opportunity";
  const secondLine =
    lines.find((l, i) => i > 0 && l.length >= 2 && l.length <= 60 && l !== firstTitleLine) ??
    slugFallback.organization;

  const classified = classifyEntryType({
    url: parsedUrl,
    platformLikelyType,
    title: firstTitleLine,
    text,
  });

  const resolvedType = options?.forceType ?? classified.type;
  const dates = extractDatesFromText(text, resolvedType);
  const loc = extractModeAndLocation(text);
  const compensation = extractCompensationFromText(text, resolvedType);
  const teamSize = extractTeamSize(text);
  const tags = extractTagsFromText(text);
  const bullets = extractBulletHighlights(lines.filter((l) => /^[•\-*▪–]/.test(l) || l.length > 35));
  const personal =
    resolvedType === "hackathon"
      ? extractHackathonPersonalFields(text)
      : { pitch_url: "", submission_url: "", team_members: "", outcome: "" };
  const suggestedStatus = inferSuggestedStatus(text, resolvedType, true);

  const organizerFromText = extractOrganizerFromText(text);
  const basePayload: ExtractedPayload = {
    type: resolvedType,
    confidence: classified.confidence,
    title: firstTitleLine,
    organization: organizerFromText || secondLine || slugFallback.organization || "",
    url: parsedUrl?.href ?? (options?.url?.trim() || ""),
    platform: platformName,
    deadline: dates.deadline,
    event_start: dates.event_start,
    event_end: dates.event_end,
    location: loc.location,
    mode: loc.mode,
    compensation,
    role_or_theme: "",
    team_size: teamSize,
    eligibility: "",
    tags,
    description: cleanWhitespace(text).slice(0, 650),
    requirements: bullets.slice(0, 6),
    logo_url: "",
    pitch_url: personal.pitch_url,
    submission_url: personal.submission_url,
    team_members: personal.team_members,
    outcome: personal.outcome,
    suggested_status: suggestedStatus,
    extraction_source: "text",
    raw_metadata: { extracted_from_pasted_text: true },
  };

  const settings = getAISettings(true);
  const enriched = await enrichWithAI(basePayload, text, settings);
  if (options?.forceType) {
    return { ...enriched, type: options.forceType };
  }
  return enriched;
}
