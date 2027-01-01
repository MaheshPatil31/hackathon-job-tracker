import * as cheerio from "cheerio";
import type { ExtractedPayload } from "@/lib/types";
import {
  classifyEntryType,
  cleanWhitespace,
  detectPlatform,
  extractBulletHighlights,
  extractCompensationFromText,
  extractDatesFromText,
  extractModeAndLocation,
  extractSlugFallback,
  extractTagsFromText,
  extractTeamSize,
  toTitleCase,
  tryParseIsoDate,
} from "./heuristics";

const DEFAULT_HEADERS: Record<string, string> = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9",
  "Cache-Control": "no-cache",
  "Upgrade-Insecure-Requests": "1",
};

const RETRYABLE_SCRAPE_STATUSES = new Set([408, 429, 500, 502, 503, 504, 999]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  url: string,
  headers: Record<string, string> = DEFAULT_HEADERS,
  timeoutMs = 14000,
  maxAttempts = 3
): Promise<Response> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        headers,
        redirect: "follow",
        signal: controller.signal,
      });

      const isTransientAuthwall =
        url.toLowerCase().includes("linkedin.com") &&
        (res.url.toLowerCase().includes("authwall") || res.status === 429 || res.status === 999);

      if (
        (res.ok && !isTransientAuthwall) ||
        attempt === maxAttempts ||
        (!RETRYABLE_SCRAPE_STATUSES.has(res.status) && !isTransientAuthwall)
      ) {
        return res;
      }

      const retryAfterSec = Number(res.headers.get("retry-after"));
      const delayMs =
        !Number.isNaN(retryAfterSec) && retryAfterSec > 0
          ? Math.min(3000, Math.round(retryAfterSec * 1000))
          : (attempt === 1 ? 700 : 1500) + Math.floor(Math.random() * 250);
      await sleep(delayMs);
    } catch (err) {
      lastError = err;
      if (attempt === maxAttempts) {
        throw err;
      }
      await sleep((attempt === 1 ? 700 : 1500) + Math.floor(Math.random() * 250));
    } finally {
      clearTimeout(timer);
    }
  }

  throw lastError ?? new Error("Network error");
}

function htmlToPlainText(html: string): { text: string; bullets: string[] } {
  const $ = cheerio.load(html);
  $("script, style, noscript, svg, iframe, template").remove();

  const fullText = cleanWhitespace($("body").text() || $.text());

  // Remove chrome/navigation/footer noise when meaningful page body remains
  const $clean = cheerio.load($.html());
  $clean("nav, footer, [role='navigation'], [aria-hidden='true']").remove();
  const cleanText = cleanWhitespace($clean("body").text() || $clean.text());
  const text = cleanText.length >= 200 ? cleanText : fullText;

  const bullets: string[] = [];
  const mainBullets = $clean("main li, article li");
  const bulletNodes = mainBullets.length > 0 ? mainBullets : $clean("li");
  bulletNodes.each((_, el) => {
    const t = cleanWhitespace($clean(el).text());
    if (t.length >= 18 && t.length <= 220) bullets.push(t);
  });

  return { text, bullets: extractBulletHighlights(bullets) };
}

export interface ScrapeResult {
  payload: ExtractedPayload;
  pageText: string;
}

async function tryGreenhouseApi(url: URL): Promise<ScrapeResult | null> {
  // Matches boards.greenhouse.io/{board}/jobs/{id} or job-boards.greenhouse.io/{board}/jobs/{id}
  const match = url.pathname.match(/^\/([^/]+)\/jobs\/(\d+)/i);
  if (!match) return null;
  const [, board, jobId] = match;

  const apiUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(board)}/jobs/${encodeURIComponent(jobId)}`;
  const res = await fetchWithTimeout(apiUrl, { Accept: "application/json" });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    title?: string;
    company_name?: string;
    location?: { name?: string };
    content?: string;
    departments?: Array<{ name?: string }>;
    updated_at?: string;
    absolute_url?: string;
  };

  const { text, bullets } = htmlToPlainText(data.content ?? "");
  const { mode } = extractModeAndLocation(`${data.location?.name ?? ""} ${text}`);
  const compensation = extractCompensationFromText(text, "job");
  const { deadline } = extractDatesFromText(text, "job");

  return {
    pageText: `${data.title ?? ""}\n${data.company_name ?? board}\n${data.location?.name ?? ""}\n${text}`,
    payload: {
      type: "job",
      confidence: 0.98,
      title: cleanWhitespace(data.title ?? "") || extractSlugFallback(url).title,
      organization: cleanWhitespace(data.company_name ?? "") || toTitleCase(board),
      url: data.absolute_url || url.href,
      platform: "Greenhouse",
      deadline,
      event_start: null,
      event_end: null,
      location: cleanWhitespace(data.location?.name ?? ""),
      mode,
      compensation,
      role_or_theme: data.departments?.map((d) => d.name).filter(Boolean).join(", ") || "",
      team_size: data.departments?.[0]?.name || "",
      eligibility: "",
      tags: extractTagsFromText(`${data.title ?? ""} ${text}`),
      description: text.slice(0, 700),
      requirements: bullets,
      logo_url: "",
      extraction_source: "scraper",
      raw_metadata: { greenhouse_board: board, greenhouse_job_id: jobId },
    },
  };
}

async function tryLeverApi(url: URL): Promise<ScrapeResult | null> {
  // Matches jobs.lever.co/{company}/{postingId}
  const match = url.pathname.match(/^\/([^/]+)\/([a-f0-9-]{8,})/i);
  if (!match) return null;
  const [, company, postingId] = match;

  const apiUrl = `https://api.lever.co/v0/postings/${encodeURIComponent(company)}/${encodeURIComponent(postingId)}`;
  const res = await fetchWithTimeout(apiUrl, { Accept: "application/json" });
  if (!res.ok) return null;

  const data = (await res.json()) as {
    text?: string;
    categories?: {
      commitment?: string;
      department?: string;
      location?: string;
      team?: string;
      allLocations?: string[];
    };
    workplaceType?: string;
    descriptionPlain?: string;
    additionalPlain?: string;
    lists?: Array<{ text?: string; content?: string }>;
    salaryRange?: { min?: number; max?: number; currency?: string; interval?: string };
    hostedUrl?: string;
  };

  const listBullets: string[] = [];
  for (const list of data.lists ?? []) {
    if (list.content) {
      const parsed = htmlToPlainText(list.content);
      listBullets.push(...parsed.bullets);
    }
  }

  const fullText = [
    data.text ?? "",
    data.descriptionPlain ?? "",
    listBullets.join("\n"),
    data.additionalPlain ?? "",
  ]
    .filter(Boolean)
    .join("\n");

  let compensation = "";
  if (data.salaryRange?.min || data.salaryRange?.max) {
    const cur = data.salaryRange.currency ?? "USD";
    const min = data.salaryRange.min ? `${data.salaryRange.min.toLocaleString()}` : "";
    const max = data.salaryRange.max ? `${data.salaryRange.max.toLocaleString()}` : "";
    compensation = `${cur} ${min}${min && max ? " – " : ""}${max}${data.salaryRange.interval ? ` / ${data.salaryRange.interval}` : ""}`.trim();
  } else {
    compensation = extractCompensationFromText(fullText, "job");
  }

  const workplace = (data.workplaceType ?? "").toLowerCase();
  const mode =
    workplace === "remote"
      ? "Remote"
      : workplace === "hybrid"
        ? "Hybrid"
        : workplace === "onsite"
          ? "In-Person"
          : extractModeAndLocation(fullText).mode;

  return {
    pageText: fullText,
    payload: {
      type: "job",
      confidence: 0.98,
      title: cleanWhitespace(data.text ?? "") || extractSlugFallback(url).title,
      organization: toTitleCase(company),
      url: data.hostedUrl || url.href,
      platform: "Lever",
      deadline: extractDatesFromText(fullText, "job").deadline,
      event_start: null,
      event_end: null,
      location: cleanWhitespace(data.categories?.location ?? data.categories?.allLocations?.[0] ?? ""),
      mode,
      compensation,
      role_or_theme: [data.categories?.commitment, data.categories?.department].filter(Boolean).join(" · "),
      team_size: data.categories?.team ?? "",
      eligibility: "",
      tags: extractTagsFromText(fullText),
      description: cleanWhitespace(data.descriptionPlain ?? "").slice(0, 700),
      requirements: extractBulletHighlights(listBullets),
      logo_url: "",
      extraction_source: "scraper",
      raw_metadata: { lever_company: company, lever_id: postingId },
    },
  };
}

async function tryUnstopApi(url: URL): Promise<ScrapeResult | null> {
  // Unstop URLs usually end with -{numericId}
  const idMatch = url.pathname.match(/-(\d{5,})(?:\/|$)/);
  if (!idMatch) return null;
  const compId = idMatch[1];

  const apiUrl = `https://unstop.com/api/public/competition/${compId}`;
  const res = await fetchWithTimeout(apiUrl, {
    Accept: "application/json",
    "User-Agent": DEFAULT_HEADERS["User-Agent"],
  });
  if (!res.ok) return null;

  const json = (await res.json()) as {
    data?: {
      competition?: {
        title?: string;
        type?: string;
        subtype?: string;
        organisation?: { name?: string; logoUrl2?: string };
        regnRequirements?: {
          end_regn_dt?: string;
          min_team_size?: number;
          max_team_size?: number;
          eligibility?: string;
        };
        start_date?: string;
        end_date?: string;
        region?: string;
        city?: string;
        details?: string;
        prizes?: Array<{ cash?: number; currency?: string; others?: string }>;
        rounds?: Array<{
          title?: string;
          start_date?: string;
          end_date?: string;
          description?: string;
        }>;
        jobDetail?: {
          locations?: string[];
          min_salary?: number;
          max_salary?: number;
          currency?: string;
          type?: string;
        };
        filters?: Array<{ name?: string }>;
      };
    };
  };

  const c = json?.data?.competition;
  if (!c?.title) return null;

  const isJob =
    url.pathname.includes("/jobs") ||
    url.pathname.includes("/internships") ||
    /job|intern/i.test(`${c.type ?? ""} ${c.subtype ?? ""}`);

  const { text, bullets } = htmlToPlainText(c.details ?? "");
  const totalPrizeCash = (c.prizes ?? []).reduce((sum, p) => sum + (Number(p.cash) || 0), 0);
  let compensation = "";
  if (isJob && (c.jobDetail?.min_salary || c.jobDetail?.max_salary)) {
    const cur = c.jobDetail.currency ?? "INR";
    compensation = `${cur} ${c.jobDetail.min_salary?.toLocaleString() ?? ""}${c.jobDetail.max_salary ? ` – ${c.jobDetail.max_salary.toLocaleString()}` : ""}`.trim();
  } else if (totalPrizeCash > 0) {
    const cur = c.prizes?.[0]?.currency ?? "INR";
    compensation = `${cur} ${totalPrizeCash.toLocaleString()} in prizes`;
  } else {
    compensation = extractCompensationFromText(text, isJob ? "job" : "hackathon");
  }

  const teamMin = c.regnRequirements?.min_team_size;
  const teamMax = c.regnRequirements?.max_team_size;
  const teamSize =
    teamMin && teamMax
      ? teamMin === teamMax
        ? `${teamMin} member${teamMin > 1 ? "s" : ""}`
        : `${teamMin}–${teamMax} members`
      : extractTeamSize(text);

  const location =
    c.jobDetail?.locations?.filter(Boolean).join(", ") ||
    c.city ||
    (c.region === "online" ? "Online" : "");

  const mode = c.region === "online" ? "Remote" : extractModeAndLocation(`${location} ${text}`).mode;
  const tags = extractTagsFromText(
    `${c.title} ${text}`,
    (c.filters ?? []).map((f) => f.name).filter((x): x is string => Boolean(x))
  );

  // Extract multi-round hackathon timeline (e.g. Pitch/PPT Round -> Shortlist -> Finale)
  const roundHighlights: string[] = [];
  let pitchRoundDeadline: string | null = null;
  if (!isJob && Array.isArray(c.rounds)) {
    for (const r of c.rounds) {
      const rTitle = cleanWhitespace(r.title ?? "");
      const rStart = tryParseIsoDate(r.start_date);
      const rEnd = tryParseIsoDate(r.end_date);
      if (rTitle) {
        const datePart = rStart && rEnd && rStart !== rEnd
          ? `${rStart} → ${rEnd}`
          : rEnd || rStart || "";
        roundHighlights.push(datePart ? `${rTitle}: ${datePart}` : rTitle);
      }
      if (!pitchRoundDeadline && rEnd && /pitch|ppt|idea|submission|round\s*1/i.test(rTitle)) {
        pitchRoundDeadline = rEnd;
      }
    }
  }

  const mergedRequirements = extractBulletHighlights([...roundHighlights, ...bullets]);
  const hackathonDeadline =
    tryParseIsoDate(c.regnRequirements?.end_regn_dt) ??
    pitchRoundDeadline ??
    tryParseIsoDate(c.end_date);

  return {
    pageText: `${c.title}\n${c.organisation?.name ?? ""}\n${roundHighlights.join("\n")}\n${text}`,
    payload: {
      type: isJob ? "job" : "hackathon",
      confidence: 0.96,
      title: cleanWhitespace(c.title),
      organization: cleanWhitespace(c.organisation?.name ?? ""),
      url: url.href,
      platform: "Unstop",
      // For jobs, don't treat generic listing end dates as OA/Interview deadlines
      deadline: isJob ? extractDatesFromText(text, "job").deadline : hackathonDeadline,
      event_start: isJob ? null : tryParseIsoDate(c.start_date),
      event_end: isJob ? null : tryParseIsoDate(c.end_date),
      location,
      mode,
      compensation,
      role_or_theme: cleanWhitespace(c.jobDetail?.type || c.subtype || c.type || ""),
      team_size: teamSize,
      eligibility: cleanWhitespace(c.regnRequirements?.eligibility ?? ""),
      tags,
      description: text.slice(0, 700),
      requirements: mergedRequirements,
      logo_url: c.organisation?.logoUrl2 ?? "",
      extraction_source: "scraper",
      raw_metadata: { unstop_id: compId, rounds_count: roundHighlights.length },
    },
  };
}

interface JsonLdExtracted {
  ldType?: string;
  title?: string;
  organization?: string;
  description?: string;
  deadline?: string | null;
  event_start?: string | null;
  event_end?: string | null;
  location?: string;
  mode?: string;
  compensation?: string;
  role_or_theme?: string;
  eligibility?: string;
  logo_url?: string;
  skills?: string[];
  extraText?: string;
}

function parseJsonLd($: cheerio.CheerioAPI): JsonLdExtracted {
  const out: JsonLdExtracted = {};
  const nodes: Record<string, unknown>[] = [];

  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (item && typeof item === "object") nodes.push(item as Record<string, unknown>);
        }
      } else if (parsed && typeof parsed === "object") {
        const obj = parsed as Record<string, unknown>;
        if (Array.isArray(obj["@graph"])) {
          for (const g of obj["@graph"]) {
            if (g && typeof g === "object") nodes.push(g as Record<string, unknown>);
          }
        }
        nodes.push(obj);
      }
    } catch {
      // ignore malformed JSON-LD
    }
  });

  const target =
    nodes.find((n) => String(n["@type"] ?? "").toLowerCase().includes("jobposting")) ||
    nodes.find((n) => /event|hackathon/i.test(String(n["@type"] ?? "")));

  if (!target) return out;

  out.ldType = String(target["@type"] ?? "");
  if (typeof target.title === "string") out.title = cleanWhitespace(target.title);
  else if (typeof target.name === "string") out.title = cleanWhitespace(target.name);

  const org = (target.hiringOrganization ?? target.organizer) as Record<string, unknown> | string | undefined;
  if (typeof org === "string") out.organization = cleanWhitespace(org);
  else if (org && typeof org === "object") {
    if (typeof org.name === "string") out.organization = cleanWhitespace(org.name);
    if (typeof org.logo === "string") out.logo_url = org.logo;
  }

  if (typeof target.description === "string") {
    const { text } = htmlToPlainText(target.description);
    out.description = text.slice(0, 700);
  }

  if (typeof target.validThrough === "string") out.deadline = tryParseIsoDate(target.validThrough);
  if (typeof target.startDate === "string") out.event_start = tryParseIsoDate(target.startDate);
  if (typeof target.endDate === "string") out.event_end = tryParseIsoDate(target.endDate);
  if (!out.deadline && out.event_end) out.deadline = out.event_end;

  if (String(target.jobLocationType ?? "").toUpperCase().includes("TELECOMMUTE")) {
    out.mode = "Remote";
  }
  const attendance = String(target.eventAttendanceMode ?? "").toLowerCase();
  if (attendance.includes("online")) out.mode = "Remote";
  else if (attendance.includes("mixed")) out.mode = "Hybrid";
  else if (attendance.includes("offline")) out.mode = "In-Person";

  const locRaw = target.jobLocation ?? target.location;
  const locObj = Array.isArray(locRaw) ? locRaw[0] : locRaw;
  if (typeof locObj === "string") {
    out.location = cleanWhitespace(locObj);
  } else if (locObj && typeof locObj === "object") {
    const locRec = locObj as Record<string, unknown>;
    const addr = locRec.address as Record<string, unknown> | string | undefined;
    if (typeof addr === "string") out.location = cleanWhitespace(addr);
    else if (addr && typeof addr === "object") {
      out.location = [addr.addressLocality, addr.addressRegion, addr.addressCountry]
        .filter((v): v is string => typeof v === "string" && v.trim().length > 0)
        .join(", ");
    } else if (typeof locRec.name === "string") {
      out.location = cleanWhitespace(locRec.name);
    }
  }

  const salary = target.baseSalary as Record<string, unknown> | undefined;
  if (salary && typeof salary === "object") {
    const val = salary.value as Record<string, unknown> | number | undefined;
    const cur = typeof salary.currency === "string" ? salary.currency : "";
    if (val && typeof val === "object") {
      const min = val.minValue ?? val.value;
      const max = val.maxValue;
      const unit = typeof val.unitText === "string" ? ` / ${val.unitText.toLowerCase()}` : "";
      if (min || max) {
        out.compensation = `${cur} ${min ?? ""}${min && max ? " – " : ""}${max ?? ""}${unit}`.trim();
      }
    } else if (typeof val === "number") {
      out.compensation = `${cur} ${val.toLocaleString()}`.trim();
    }
  }

  if (typeof target.employmentType === "string") {
    out.role_or_theme = toTitleCase(target.employmentType);
  } else if (Array.isArray(target.employmentType)) {
    out.role_or_theme = target.employmentType.map((s) => toTitleCase(String(s))).join(", ");
  }

  if (typeof target.skills === "string") {
    out.skills = target.skills.split(/[,;]/).map((s) => cleanWhitespace(s)).filter(Boolean);
  }

  const extraParts: string[] = [];
  const pushField = (label: string, val: unknown) => {
    if (typeof val === "string" && val.trim()) {
      const { text } = htmlToPlainText(val);
      if (text) extraParts.push(`${label}: ${text}`);
    } else if (Array.isArray(val)) {
      const items = val
        .map((v) => (typeof v === "string" ? cleanWhitespace(v) : ""))
        .filter(Boolean);
      if (items.length) extraParts.push(`${label}: ${items.join("; ")}`);
    } else if (val && typeof val === "object") {
      const rec = val as Record<string, unknown>;
      if (typeof rec.monthsOfExperience === "number") {
        extraParts.push(`${label}: ${rec.monthsOfExperience} months experience`);
      } else if (typeof rec.name === "string") {
        extraParts.push(`${label}: ${cleanWhitespace(rec.name)}`);
      }
    }
  };

  pushField("Title", target.title ?? target.name);
  pushField("Organization", out.organization);
  pushField("Location", out.location);
  pushField("Compensation", out.compensation);
  pushField("Employment Type", out.role_or_theme);
  pushField("Valid Through", target.validThrough);
  pushField("Start Date", target.startDate);
  pushField("End Date", target.endDate);
  pushField("Qualifications", target.qualifications);
  pushField("Experience Requirements", target.experienceRequirements);
  pushField("Responsibilities", target.responsibilities);
  pushField("Skills", target.skills);
  pushField("Description", target.description);

  if (extraParts.length > 0) {
    out.extraText = extraParts.join("\n").slice(0, 6000);
  }

  return out;
}

function parseDevpostDom($: cheerio.CheerioAPI): Partial<ExtractedPayload> {
  const title = cleanWhitespace($("h1").first().text());
  const organizer = cleanWhitespace($(".host-label, .organizer-name, [data-role='host']").first().text());
  const prizeText = cleanWhitespace($(".prize-amount, .prizes-total, #prizes").first().text());
  const themes: string[] = [];
  $(".theme-label, .tag, .label.theme").each((_, el) => {
    const t = cleanWhitespace($(el).text());
    if (t && t.length <= 36) themes.push(t);
  });
  const deadlineText = cleanWhitespace($(".deadline, .submission-period, time").first().text());
  const dates = extractDatesFromText(deadlineText);
  const locationText = cleanWhitespace($(".location, .info-with-icon").first().text());

  return {
    title: title || undefined,
    organization: organizer.replace(/^Hosted by\s*/i, "") || undefined,
    compensation: prizeText ? extractCompensationFromText(prizeText, "hackathon") || prizeText.slice(0, 60) : undefined,
    role_or_theme: themes.slice(0, 4).join(", ") || undefined,
    tags: themes.slice(0, 8),
    deadline: dates.deadline,
    event_start: dates.event_start,
    event_end: dates.event_end,
    location: locationText.slice(0, 60) || undefined,
  };
}

function parseNextData($: cheerio.CheerioAPI): Record<string, unknown> | null {
  const raw = $("#__NEXT_DATA__").contents().text().trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

const NEXT_DATA_SKIP_KEYS = new Set([
  "buildId",
  "assetPrefix",
  "runtimeConfig",
  "__N_SSG",
  "__N_SSP",
  "isFallback",
  "gssp",
  "gsp",
  "scriptLoader",
  "dehydratedState",
  "cookies",
  "headers",
  "csrfToken",
  "token",
  "nonce",
  "image",
  "images",
  "favicon",
  "icon",
  "svg",
  "styles",
  "className",
]);

function extractNextDataText(nextData: Record<string, unknown> | null): string {
  if (!nextData) return "";
  const props = nextData.props as Record<string, unknown> | undefined;
  const root = props?.pageProps ?? props ?? nextData;

  const chunks: string[] = [];
  const seen = new Set<string>();
  let totalLen = 0;
  const MAX_LEN = 5500;

  const visit = (node: unknown, keyHint: string, depth: number) => {
    if (totalLen >= MAX_LEN || depth > 7 || node == null) return;

    if (typeof node === "string") {
      const trimmed = cleanWhitespace(node);
      if (
        trimmed.length < 3 ||
        trimmed.length > 1500 ||
        /^https?:\/\//i.test(trimmed) ||
        /^data:/i.test(trimmed) ||
        /^[0-9a-f-]{24,}$/i.test(trimmed) ||
        /^[A-Za-z0-9+/=]{60,}$/.test(trimmed)
      ) {
        return;
      }
      const lower = trimmed.toLowerCase();
      if (seen.has(lower)) return;
      seen.add(lower);
      const line = keyHint ? `${keyHint}: ${trimmed}` : trimmed;
      chunks.push(line);
      totalLen += line.length + 1;
      return;
    }

    if (typeof node === "number" && keyHint && /prize|salary|stipend|team|member|min|max|amount|count/i.test(keyHint)) {
      const line = `${keyHint}: ${node}`;
      if (!seen.has(line.toLowerCase())) {
        seen.add(line.toLowerCase());
        chunks.push(line);
        totalLen += line.length + 1;
      }
      return;
    }

    if (Array.isArray(node)) {
      for (const item of node.slice(0, 40)) {
        visit(item, keyHint, depth + 1);
        if (totalLen >= MAX_LEN) break;
      }
      return;
    }

    if (typeof node === "object") {
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (NEXT_DATA_SKIP_KEYS.has(k) || k.startsWith("_")) continue;
        visit(v, k, depth + 1);
        if (totalLen >= MAX_LEN) break;
      }
    }
  };

  visit(root, "", 0);
  return chunks.join("\n").slice(0, MAX_LEN);
}

function stripTitleSuffix(rawTitle: string): { title: string; orgHint: string } {
  const cleaned = cleanWhitespace(rawTitle);
  // e.g. "Software Engineer at Stripe | LinkedIn" or "Frontend Engineer - Vercel"
  const withoutSite = cleaned.replace(/\s*[|\-–—]\s*(LinkedIn|Devpost|Devfolio|Unstop|Greenhouse|Lever|Indeed|Wellfound|DoraHacks|Glassdoor|Internshala|Ashby).*$/i, "").trim();

  const atMatch = withoutSite.match(/^(.+?)\s+at\s+(.+)$/i);
  if (atMatch) {
    return { title: cleanWhitespace(atMatch[1]), orgHint: cleanWhitespace(atMatch[2]) };
  }
  const dashParts = withoutSite.split(/\s+[|\-–—]\s+/);
  if (dashParts.length >= 2 && dashParts[1].length <= 45) {
    return { title: cleanWhitespace(dashParts[0]), orgHint: cleanWhitespace(dashParts[1]) };
  }
  return { title: withoutSite, orgHint: "" };
}

export async function scrapeUrl(url: URL): Promise<ScrapeResult> {
  const platform = detectPlatform(url);
  const host = url.hostname.toLowerCase();

  // 1. Specialized fast public APIs first
  try {
    if (host.includes("greenhouse.io")) {
      const gh = await tryGreenhouseApi(url);
      if (gh) return gh;
    }
    if (host.includes("lever.co")) {
      const lv = await tryLeverApi(url);
      if (lv) return lv;
    }
    if (host.includes("unstop.com")) {
      const un = await tryUnstopApi(url);
      if (un) return un;
    }
  } catch {
    // Fall through to HTML scraping if specialized API fails
  }

  // 2. Fetch HTML page
  let html = "";
  let fetchWarning = "";
  try {
    const res = await fetchWithTimeout(url.href);
    if (!res.ok) {
      fetchWarning = `The website returned HTTP ${res.status} (often due to bot protection or login walls). Extracted what we could from the URL—you can paste the page text below to auto-fill everything.`;
    } else {
      const contentType = res.headers.get("content-type") ?? "";
      if (!contentType.includes("text/html") && !contentType.includes("application/xhtml") && !contentType.includes("text/plain")) {
        fetchWarning = `Unsupported content type (${contentType}). Partial details extracted from the URL.`;
      } else {
        html = await res.text();
      }
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Network error";
    fetchWarning = `Could not reach the page directly (${msg}). Extracted partial details from the URL—paste the page text below to auto-fill everything.`;
  }

  const slugFallback = extractSlugFallback(url);

  if (!html) {
    const classified = classifyEntryType({
      url,
      platformLikelyType: platform.likelyType,
      title: slugFallback.title,
    });
    return {
      pageText: `${slugFallback.title} ${slugFallback.organization} ${url.href}`,
      payload: {
        type: classified.type,
        confidence: classified.confidence,
        title: slugFallback.title,
        organization: slugFallback.organization,
        url: url.href,
        platform: platform.name,
        deadline: null,
        event_start: null,
        event_end: null,
        location: "",
        mode: "",
        compensation: "",
        role_or_theme: "",
        team_size: "",
        eligibility: "",
        tags: [],
        description: "",
        requirements: [],
        logo_url: "",
        extraction_source: "scraper",
        warning: fetchWarning,
        raw_metadata: { blocked: true },
      },
    };
  }

  const $ = cheerio.load(html);
  const jsonLd = parseJsonLd($);
  const nextData = parseNextData($);
  const nextDataText = extractNextDataText(nextData);
  const devpost = host.includes("devpost.com") ? parseDevpostDom($) : {};

  const ogTitle = cleanWhitespace($('meta[property="og:title"]').attr("content") ?? "");
  const ogDesc = cleanWhitespace(
    $('meta[property="og:description"]').attr("content") ??
      $('meta[name="description"]').attr("content") ??
      ""
  );
  const ogSite = cleanWhitespace($('meta[property="og:site_name"]').attr("content") ?? "");
  const ogImage = $('meta[property="og:image"]').attr("content") ?? "";
  const pageTitleTag = cleanWhitespace($("title").first().text());
  const h1Text = cleanWhitespace($("h1").first().text());

  const { text: bodyText, bullets } = htmlToPlainText(html);
  const combinedSourceText = [ogDesc, jsonLd.extraText, nextDataText, bodyText]
    .filter(Boolean)
    .join("\n");

  const parsedTitleInfo = stripTitleSuffix(ogTitle || pageTitleTag || h1Text || slugFallback.title);
  const bestTitle =
    jsonLd.title ||
    devpost.title ||
    (h1Text && h1Text.length >= 4 && h1Text.length <= 110 ? h1Text : "") ||
    parsedTitleInfo.title ||
    slugFallback.title;

  const classified = classifyEntryType({
    url,
    platformLikelyType: platform.likelyType,
    jsonLdType: jsonLd.ldType,
    title: bestTitle,
    text: combinedSourceText,
  });

  const textDates = extractDatesFromText(combinedSourceText.slice(0, 14000), classified.type);
  const textLoc = extractModeAndLocation(combinedSourceText.slice(0, 10000));
  const textComp = extractCompensationFromText(combinedSourceText.slice(0, 14000), classified.type);
  const teamSize = extractTeamSize(combinedSourceText.slice(0, 12000));

  const organization =
    jsonLd.organization ||
    devpost.organization ||
    parsedTitleInfo.orgHint ||
    (ogSite && ogSite.toLowerCase() !== platform.name.toLowerCase() ? ogSite : "") ||
    slugFallback.organization;

  const tags = extractTagsFromText(`${bestTitle} ${combinedSourceText}`, [
    ...(jsonLd.skills ?? []),
    ...(devpost.tags ?? []),
  ]);

  let logoUrl = jsonLd.logo_url || ogImage || "";
  if (logoUrl && logoUrl.startsWith("/")) {
    logoUrl = `${url.origin}${logoUrl}`;
  }

  const description = jsonLd.description || ogDesc || bodyText.slice(0, 550);

  // Detect thin/JS-rendered shell pages that returned minimal useful text
  let thinWarning = fetchWarning || undefined;
  if (!thinWarning && bodyText.length < 180 && !jsonLd.title && nextDataText.length < 250) {
    thinWarning =
      "This page appears to load most details via JavaScript or login. If fields are missing, copy-paste the page text below for instant extraction.";
  }

  const structuredPageText = [
    bestTitle,
    organization,
    ogDesc,
    jsonLd.extraText,
    nextDataText,
    bodyText.slice(0, 14000),
  ]
    .filter(Boolean)
    .join("\n\n");

  return {
    pageText: structuredPageText,
    payload: {
      type: classified.type,
      confidence: classified.confidence,
      title: bestTitle,
      organization,
      url: url.href,
      platform: platform.name,
      // For jobs, ignore JSON-LD validThrough listing expiry dates; only keep explicit OA/interview dates
      deadline:
        classified.type === "job"
          ? textDates.deadline
          : (jsonLd.deadline ?? devpost.deadline ?? textDates.deadline),
      event_start:
        classified.type === "job"
          ? null
          : (jsonLd.event_start ?? devpost.event_start ?? textDates.event_start),
      event_end:
        classified.type === "job"
          ? null
          : (jsonLd.event_end ?? devpost.event_end ?? textDates.event_end),
      location: jsonLd.location || devpost.location || textLoc.location,
      mode: jsonLd.mode || textLoc.mode,
      compensation: jsonLd.compensation || devpost.compensation || textComp,
      role_or_theme: jsonLd.role_or_theme || devpost.role_or_theme || "",
      team_size: teamSize,
      eligibility: jsonLd.eligibility || "",
      tags,
      description: cleanWhitespace(description).slice(0, 750),
      requirements: bullets,
      logo_url: logoUrl,
      extraction_source: "scraper",
      warning: thinWarning,
      raw_metadata: {
        has_json_ld: Boolean(jsonLd.ldType),
        has_next_data: Boolean(nextData),
        og_site: ogSite || undefined,
      },
    },
  };
}
