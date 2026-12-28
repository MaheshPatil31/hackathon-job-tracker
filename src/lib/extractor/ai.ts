import type { AISettings, EntryType, ExtractedPayload } from "@/lib/types";
import { cleanWhitespace, tryParseIsoDate } from "./heuristics";

interface AIEnrichmentShape {
  type?: EntryType;
  title?: string;
  organization?: string;
  deadline?: string | null;
  event_start?: string | null;
  event_end?: string | null;
  location?: string;
  mode?: string;
  compensation?: string;
  role_or_theme?: string;
  team_size?: string;
  eligibility?: string;
  tags?: string[];
  description?: string;
  requirements?: string[];
}

function buildPrompt(pageText: string, partial: ExtractedPayload): string {
  return `You extract structured details about a hackathon or a job/internship posting from webpage text.
Return ONLY valid JSON matching this schema (no markdown fences, no commentary):
{
  "type": "hackathon" | "job",
  "title": "concise title of hackathon or job role",
  "organization": "company or hackathon host/organizer",
  "deadline": "YYYY-MM-DD or null (application/submission/registration deadline)",
  "event_start": "YYYY-MM-DD or null (hackathon start date or job start date)",
  "event_end": "YYYY-MM-DD or null (hackathon end date)",
  "location": "city/country or Online/Remote",
  "mode": "Remote" | "Hybrid" | "In-Person" | "",
  "compensation": "prize pool for hackathon OR salary/stipend range for job",
  "role_or_theme": "employment type & seniority for job OR hackathon themes/tracks",
  "team_size": "team size rule for hackathon OR team/department name for job",
  "eligibility": "who can apply / experience requirement",
  "tags": ["up to 8 concise tech stack, domain, or theme tags"],
  "description": "2-4 sentence clean summary of the opportunity",
  "requirements": ["up to 6 concise key requirements, qualifications, or judging criteria"]
}

URL: ${partial.url || "(pasted text)"}
Platform: ${partial.platform || "Unknown"}
Preliminary scraped values (improve or fill blanks, keep accurate values):
${JSON.stringify({
  type: partial.type,
  title: partial.title,
  organization: partial.organization,
  deadline: partial.deadline,
  location: partial.location,
  compensation: partial.compensation,
})}

Page text:
${pageText.slice(0, 12000)}`;
}

function parseJsonResponse(raw: string): AIEnrichmentShape | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as AIEnrichmentShape;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as AIEnrichmentShape;
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callGemini(apiKey: string, model: string, prompt: string): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
        responseMimeType: "application/json",
      },
    }),
  });
  if (!res.ok) {
    throw new Error(`Gemini API returned ${res.status}`);
  }
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
}

async function callOpenAI(apiKey: string, model: string, prompt: string): Promise<string> {
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.1,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "You extract structured hackathon and job posting metadata into strict JSON.",
        },
        { role: "user", content: prompt },
      ],
    }),
  });
  if (!res.ok) {
    throw new Error(`OpenAI API returned ${res.status}`);
  }
  const data = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

export async function enrichWithAI(
  partial: ExtractedPayload,
  pageText: string,
  settings: AISettings
): Promise<ExtractedPayload> {
  if (settings.provider === "none" || !settings.apiKey || pageText.trim().length < 60) {
    return partial;
  }

  try {
    const prompt = buildPrompt(pageText, partial);
    const raw =
      settings.provider === "gemini"
        ? await callGemini(settings.apiKey, settings.model || "gemini-2.5-flash", prompt)
        : await callOpenAI(settings.apiKey, settings.model || "gpt-4o-mini", prompt);

    const ai = parseJsonResponse(raw);
    if (!ai) return partial;

    const mergedTags = Array.from(
      new Set([
        ...(Array.isArray(ai.tags) ? ai.tags.map((t) => cleanWhitespace(String(t))).filter(Boolean) : []),
        ...partial.tags,
      ])
    ).slice(0, 10);

    const mergedReqs =
      Array.isArray(ai.requirements) && ai.requirements.length > 0
        ? ai.requirements.map((r) => cleanWhitespace(String(r))).filter(Boolean).slice(0, 8)
        : partial.requirements;

    return {
      ...partial,
      type: ai.type === "hackathon" || ai.type === "job" ? ai.type : partial.type,
      confidence: Math.max(partial.confidence, 0.92),
      title: ai.title ? cleanWhitespace(ai.title) : partial.title,
      organization: ai.organization ? cleanWhitespace(ai.organization) : partial.organization,
      deadline: tryParseIsoDate(ai.deadline) ?? partial.deadline,
      event_start: tryParseIsoDate(ai.event_start) ?? partial.event_start,
      event_end: tryParseIsoDate(ai.event_end) ?? partial.event_end,
      location: ai.location ? cleanWhitespace(ai.location) : partial.location,
      mode: ai.mode ? cleanWhitespace(ai.mode) : partial.mode,
      compensation: ai.compensation ? cleanWhitespace(ai.compensation) : partial.compensation,
      role_or_theme: ai.role_or_theme ? cleanWhitespace(ai.role_or_theme) : partial.role_or_theme,
      team_size: ai.team_size ? cleanWhitespace(ai.team_size) : partial.team_size,
      eligibility: ai.eligibility ? cleanWhitespace(ai.eligibility) : partial.eligibility,
      tags: mergedTags,
      description: ai.description ? cleanWhitespace(ai.description).slice(0, 900) : partial.description,
      requirements: mergedReqs,
      extraction_source: partial.extraction_source === "text" ? "text+ai" : "scraper+ai",
    };
  } catch (err) {
    console.warn("AI enrichment fallback to scraper:", err);
    return {
      ...partial,
      raw_metadata: {
        ...partial.raw_metadata,
        ai_error: err instanceof Error ? err.message : "AI enrichment failed",
      },
    };
  }
}
