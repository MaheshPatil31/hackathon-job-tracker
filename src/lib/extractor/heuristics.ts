import type { EntryType } from "@/lib/types";

export interface PlatformInfo {
  name: string;
  likelyType: EntryType | null;
}

const PLATFORM_RULES: Array<{ test: RegExp; name: string; likelyType: EntryType | null }> = [
  { test: /(^|\.)devpost\.com$/i, name: "Devpost", likelyType: "hackathon" },
  { test: /(^|\.)devfolio\.co$/i, name: "Devfolio", likelyType: "hackathon" },
  { test: /(^|\.)dorahacks\.io$/i, name: "DoraHacks", likelyType: "hackathon" },
  { test: /(^|\.)mlh\.io$/i, name: "MLH", likelyType: "hackathon" },
  { test: /(^|\.)hack2skill\.com$/i, name: "Hack2skill", likelyType: "hackathon" },
  { test: /(^|\.)ethglobal\.com$/i, name: "ETHGlobal", likelyType: "hackathon" },
  { test: /(^|\.)kaggle\.com$/i, name: "Kaggle", likelyType: "hackathon" },
  { test: /(^|\.)taikai\.network$/i, name: "TAIKAI", likelyType: "hackathon" },
  { test: /(^|\.)hackerearth\.com$/i, name: "HackerEarth", likelyType: "hackathon" },
  { test: /(^|\.)unstop\.com$/i, name: "Unstop", likelyType: null },
  { test: /(^|\.)lu\.ma$|(^|\.)luma\.com$/i, name: "Luma", likelyType: "hackathon" },
  { test: /(^|\.)greenhouse\.io$/i, name: "Greenhouse", likelyType: "job" },
  { test: /(^|\.)lever\.co$/i, name: "Lever", likelyType: "job" },
  { test: /(^|\.)ashbyhq\.com$/i, name: "Ashby", likelyType: "job" },
  { test: /(^|\.)linkedin\.com$/i, name: "LinkedIn", likelyType: "job" },
  { test: /(^|\.)myworkdayjobs\.com$|(^|\.)workday\.com$/i, name: "Workday", likelyType: "job" },
  { test: /(^|\.)wellfound\.com$|(^|\.)angel\.co$/i, name: "Wellfound", likelyType: "job" },
  { test: /(^|\.)internshala\.com$/i, name: "Internshala", likelyType: "job" },
  { test: /(^|\.)workatastartup\.com$|(^|\.)ycombinator\.com$/i, name: "Y Combinator", likelyType: "job" },
  { test: /(^|\.)smartrecruiters\.com$/i, name: "SmartRecruiters", likelyType: "job" },
  { test: /(^|\.)indeed\.com$/i, name: "Indeed", likelyType: "job" },
  { test: /(^|\.)naukri\.com$/i, name: "Naukri", likelyType: "job" },
  { test: /(^|\.)glassdoor\.com$/i, name: "Glassdoor", likelyType: "job" },
  { test: /(^|\.)bamboohr\.com$/i, name: "BambooHR", likelyType: "job" },
  { test: /(^|\.)icims\.com$/i, name: "iCIMS", likelyType: "job" },
  { test: /(^|\.)jobs\.apple\.com$/i, name: "Apple Careers", likelyType: "job" },
  { test: /(^|\.)careers\.google\.com$/i, name: "Google Careers", likelyType: "job" },
  { test: /(^|\.)amazon\.jobs$/i, name: "Amazon Jobs", likelyType: "job" },
];

export function normalizeAndValidateUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error("Please paste a URL to extract.");
  }
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    throw new Error("That does not look like a valid URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Only http:// and https:// links are supported.");
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host.startsWith("10.") ||
    host.startsWith("192.168.") ||
    /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
    host === "169.254.169.254" ||
    host.endsWith(".local")
  ) {
    throw new Error("Local or private network URLs cannot be fetched.");
  }

  return parsed;
}

export function detectPlatform(url: URL): PlatformInfo {
  const host = url.hostname.toLowerCase();
  const pathname = url.pathname.toLowerCase();

  for (const rule of PLATFORM_RULES) {
    if (rule.test.test(host)) {
      if (rule.name === "Unstop") {
        if (pathname.includes("/jobs") || pathname.includes("/internships")) {
          return { name: "Unstop", likelyType: "job" };
        }
        if (pathname.includes("/hackathon") || pathname.includes("/competition")) {
          return { name: "Unstop", likelyType: "hackathon" };
        }
      }
      return { name: rule.name, likelyType: rule.likelyType };
    }
  }

  if (pathname.includes("/careers") || pathname.includes("/jobs") || host.startsWith("careers.") || host.startsWith("jobs.")) {
    return { name: toTitleCase(host.replace(/^(www\.|careers\.|jobs\.)/, "").split(".")[0] || "Company Site"), likelyType: "job" };
  }
  if (pathname.includes("hackathon") || host.includes("hack")) {
    return { name: toTitleCase(host.replace(/^www\./, "").split(".")[0] || "Website"), likelyType: "hackathon" };
  }

  const cleanDomain = host.replace(/^www\./, "").split(".")[0] || "Website";
  return { name: toTitleCase(cleanDomain), likelyType: null };
}

export function classifyEntryType(input: {
  url?: URL | null;
  platformLikelyType?: EntryType | null;
  jsonLdType?: string | null;
  title?: string;
  text?: string;
}): { type: EntryType; confidence: number } {
  let hackScore = 0;
  let jobScore = 0;

  if (input.platformLikelyType === "hackathon") hackScore += 6;
  if (input.platformLikelyType === "job") jobScore += 6;

  const ld = (input.jsonLdType ?? "").toLowerCase();
  if (ld.includes("jobposting")) jobScore += 8;
  if (ld.includes("event") || ld.includes("hackathon")) hackScore += 5;

  const urlStr = input.url?.href.toLowerCase() ?? "";
  if (/hackathon|devpost|devfolio|dorahacks|bounty|challenge|ideathon|buildathon/.test(urlStr)) {
    hackScore += 5;
  }
  if (/\/jobs\/|\/job\/|\/careers\/|\/internships\/|\/positions\/|\/role\/|\/apply/.test(urlStr)) {
    jobScore += 4;
  }

  const combined = `${input.title ?? ""} ${(input.text ?? "").slice(0, 5000)}`.toLowerCase();

  const hackSignals: Array<[RegExp, number]> = [
    [/\bhackathon\b|\bbuildathon\b|\bideathon\b|\bmakeathon\b/g, 4],
    [/\bprize pool\b|\bin prizes\b|\bgrand prize\b|\bbounties\b|\btracks?\b/g, 3],
    [/\bjudging criteria\b|\bdevpost\b|\bdevfolio\b|\bsubmission deadline\b/g, 3],
    [/\bteam size\b|\bregister now\b|\bhackers?\b|\bprototype\b/g, 2],
    [/\bsponsors?\b|\bmentors?\b|\bdemo day\b/g, 1],
  ];

  const jobSignals: Array<[RegExp, number]> = [
    [/\bapply for this job\b|\bjob description\b|\bhiring\b|\bequal opportunity employer\b/g, 4],
    [/\bfull[- ]time\b|\bpart[- ]time\b|\binternship\b|\bbase salary\b|\bcompensation\b/g, 3],
    [/\bqualifications\b|\bresponsibilities\b|\byears? of experience\b|\bbenefits\b/g, 3],
    [/\bsoftware engineer\b|\bfrontend\b|\bbackend\b|\bproduct manager\b|\bdata scientist\b|\bdeveloper\b/g, 2],
    [/\brecruiter\b|\bresume\b|\bcover letter\b|\binterview process\b/g, 2],
  ];

  for (const [re, weight] of hackSignals) {
    const matches = combined.match(re);
    if (matches) hackScore += Math.min(matches.length, 3) * weight;
  }
  for (const [re, weight] of jobSignals) {
    const matches = combined.match(re);
    if (matches) jobScore += Math.min(matches.length, 3) * weight;
  }

  const total = hackScore + jobScore;
  if (total === 0) {
    return { type: "job", confidence: 0.5 };
  }

  const type: EntryType = hackScore > jobScore ? "hackathon" : "job";
  const winner = Math.max(hackScore, jobScore);
  const confidence = Math.min(0.99, Math.max(0.52, Number((winner / total).toFixed(2))));
  return { type, confidence };
}

export function cleanWhitespace(str: string): string {
  return str.replace(/\s+/g, " ").trim();
}

export function toTitleCase(str: string): string {
  return str
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function extractSlugFallback(url: URL): { title: string; organization: string } {
  const segments = url.pathname.split("/").filter(Boolean);
  const hostParts = url.hostname.replace(/^www\./i, "").split(".");
  let organization = "";
  let title = "";

  if (url.hostname.includes("devpost.com") && hostParts.length >= 3) {
    title = toTitleCase(hostParts[0]);
  } else if (url.hostname.includes("devfolio.co") && hostParts.length >= 3 && hostParts[0] !== "www") {
    title = toTitleCase(hostParts[0]);
  } else if (url.hostname.includes("greenhouse.io") || url.hostname.includes("lever.co") || url.hostname.includes("ashbyhq.com")) {
    if (segments[0]) organization = toTitleCase(segments[0]);
  } else if (url.hostname.includes("linkedin.com")) {
    const slug = segments.find((s) => s.includes("-at-"));
    if (slug) {
      const cleaned = slug.replace(/-\d+$/, "");
      const [rolePart, orgPart] = cleaned.split("-at-");
      if (rolePart) title = toTitleCase(rolePart);
      if (orgPart) organization = toTitleCase(orgPart);
    }
  } else {
    organization = toTitleCase(hostParts[0] || "");
  }

  if (!title && segments.length > 0) {
    const candidate = [...segments]
      .reverse()
      .find((s) => !/^\d+$/.test(s) && !["view", "jobs", "apply", "hackathons", "overview", "details"].includes(s.toLowerCase()));
    if (candidate) {
      title = toTitleCase(candidate.replace(/-\d+$/, ""));
    }
  }

  return {
    title: title || toTitleCase(hostParts[0] || "Untitled Opportunity"),
    organization,
  };
}

export function tryParseIsoDate(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = raw
    .trim()
    .replace(/(\d+)(st|nd|rd|th)\b/gi, "$1")
    .replace(/\b(IST|PST|PDT|EST|EDT|UTC|GMT|CET|BST)\b/gi, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return null;

  // Already YYYY-MM-DD (keep exact calendar date without timezone shift)
  const isoMatch = cleaned.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];

  const timestamp = Date.parse(cleaned);
  if (!Number.isNaN(timestamp)) {
    const d = new Date(timestamp);
    const year = d.getFullYear();
    if (year >= 2020 && year <= 2035) {
      const month = String(d.getMonth() + 1).padStart(2, "0");
      const day = String(d.getDate()).padStart(2, "0");
      return `${year}-${month}-${day}`;
    }
  }
  return null;
}

export function extractOrganizerFromText(text: string): string {
  const m = text.match(
    /(?:hosted\s+by|organized\s+by|organised\s+by|presented\s+by|company|employer|organization|organisation)\s*[:\-]?\s*([A-Za-z0-9][A-Za-z0-9 .,&'/-]{1,60}?)(?:\r?\n|\||•|$)/i
  );
  if (m?.[1]) {
    return cleanWhitespace(m[1]);
  }
  return "";
}

const MONTH_PATTERN =
  "(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)";

export function extractDatesFromText(
  text: string,
  type?: EntryType
): {
  deadline: string | null;
  event_start: string | null;
  event_end: string | null;
} {
  let deadline: string | null = null;
  let event_start: string | null = null;
  let event_end: string | null = null;

  const dateExpr = `(${MONTH_PATTERN}\\s+\\d{1,2}(?:st|nd|rd|th)?(?:,?\\s+\\d{4})|\\d{1,2}(?:st|nd|rd|th)?\\s+${MONTH_PATTERN}(?:,?\\s+\\d{4})|\\d{4}-\\d{2}-\\d{2})`;

  if (type === "job") {
    // For jobs, only extract a deadline if it's an explicit OA / assessment / interview date —
    // never treat generic job-listing expiry ("apply by" / "closes on") as an OA/interview date.
    const jobEventRe = new RegExp(
      `(?:online\\s+assessment|coding\\s+(?:test|challenge|assessment|round)|take[- ]home|assessment\\s+(?:due|deadline|expires|by)|oa\\s+(?:due|deadline|by|on)|interview\\s+(?:scheduled|date|on|slot))[^\\n.:;]{0,35}[:\\-\\s]+${dateExpr}`,
      "i"
    );
    const jm = text.match(jobEventRe);
    if (jm?.[1]) {
      deadline = tryParseIsoDate(jm[1]);
    }
    return { deadline, event_start: null, event_end: null };
  }

  // For hackathons, prioritize explicit pitch/PPT/idea/round-1/submission deadlines
  const pitchDeadlineRe = new RegExp(
    `(?:(?:pitch|ppt|deck|idea|prototype|round\\s*1)\\s+(?:submission\\s+)?(?:deadline|due|ends|closes)|submission\\s+deadline|registration\\s+(?:ends|closes|deadline)|apply\\s+by|deadline|due\\s+(?:date|by)|closes\\s+on|ends\\s+on|last\\s+date)[^\\n.:;]{0,35}[:\\-\\s]+${dateExpr}`,
    "i"
  );
  const dm = text.match(pitchDeadlineRe);
  if (dm?.[1]) {
    deadline = tryParseIsoDate(dm[1]);
  }

  // Date range e.g. "March 14 - 16, 2027" or "Mar 14, 2027 - Mar 16, 2027"
  const rangeSameMonth = new RegExp(
    `(${MONTH_PATTERN})\\s+(\\d{1,2})\\s*[–\\-to]+\\s*(\\d{1,2}),?\\s+(\\d{4})`,
    "i"
  );
  const rm1 = text.match(rangeSameMonth);
  if (rm1) {
    event_start = tryParseIsoDate(`${rm1[1]} ${rm1[2]}, ${rm1[4]}`);
    event_end = tryParseIsoDate(`${rm1[1]} ${rm1[3]}, ${rm1[4]}`);
  } else {
    const rangeFull = new RegExp(`${dateExpr}\\s*[–\\-to]+\\s*${dateExpr}`, "i");
    const rm2 = text.match(rangeFull);
    if (rm2?.[1] && rm2?.[2]) {
      event_start = tryParseIsoDate(rm2[1]);
      event_end = tryParseIsoDate(rm2[2]);
    }
  }

  if (!deadline && event_end) {
    deadline = event_end;
  }

  return { deadline, event_start, event_end };
}

export function extractHackathonPersonalFields(text: string): {
  pitch_url: string;
  submission_url: string;
  team_members: string;
  outcome: string;
} {
  let pitch_url = "";
  let submission_url = "";
  let team_members = "";
  let outcome = "";

  // Pitch deck / PPT URL (labeled or known slide hosts)
  const labeledPitch = text.match(
    /(?:pitch\s*(?:deck)?|ppt|slides?|presentation)\s*(?:link|url)?\s*[:\-]?\s*(https?:\/\/[^\s<>)"']+)/i
  );
  if (labeledPitch?.[1]) {
    pitch_url = labeledPitch[1].replace(/[.,;]+$/, "");
  } else {
    const hostPitch = text.match(
      /(https?:\/\/(?:docs\.google\.com\/presentation|www\.canva\.com\/design|pitch\.com\/v|www\.figma\.com\/slides|slides\.com)\/[^\s<>)"']+)/i
    );
    if (hostPitch?.[1]) {
      pitch_url = hostPitch[1].replace(/[.,;]+$/, "");
    }
  }

  // Submission / GitHub repo URL
  const labeledSub = text.match(
    /(?:github|repo(?:sitory)?|submission|project\s*link|demo\s*link)\s*(?:link|url)?\s*[:\-]?\s*(https?:\/\/[^\s<>)"']+)/i
  );
  if (labeledSub?.[1]) {
    submission_url = labeledSub[1].replace(/[.,;]+$/, "");
  } else {
    const ghRepo = text.match(/(https?:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+)/i);
    if (ghRepo?.[1]) {
      submission_url = ghRepo[1].replace(/[.,;]+$/, "");
    }
  }

  // Team name / members
  const teamMatch = text.match(
    /(?:team\s*(?:name|members?)|teammates?|built\s+with)\s*[:\-]\s*([^\r\n|]{2,110})/i
  );
  if (teamMatch?.[1]) {
    team_members = cleanWhitespace(teamMatch[1]).slice(0, 100);
  }

  // Outcome / placement (only explicit result statements)
  const outcomeMatch = text.match(
    /(?:result|outcome|placement|award|won)\s*[:\-]\s*([^\r\n|]{2,80})/i
  ) ?? text.match(
    /\b((?:1st|2nd|3rd|first|second|third)\s+place(?:\s+winner)?|grand\s+prize\s+winner|runner[- ]?up|top\s+\d+\s+finalist|honorable\s+mention|best\s+[a-z0-9/& ]{2,25}\s+(?:track|hack|prize))\b/i
  );
  if (outcomeMatch?.[1]) {
    outcome = cleanWhitespace(outcomeMatch[1]).slice(0, 80);
  }

  return { pitch_url, submission_url, team_members, outcome };
}

export function inferSuggestedStatus(
  text: string,
  type: EntryType,
  isPastedText: boolean
): string | undefined {
  // Only infer workflow status from pasted personal/email/portal text, never from public listing pages
  if (!isPastedText) return undefined;
  const lower = text.toLowerCase();

  if (type === "job") {
    if (
      /\b(pleased to offer|excited to offer|formal offer|offer letter|extend an offer|congratulations on your offer)\b/.test(
        lower
      )
    ) {
      return "Offer Letter";
    }
    if (
      /\b(will not be moving forward|not moving forward|decided not to proceed|regret to inform|pursuing other candidates|not selected for this role|position has been filled|application was not successful|unable to offer you)\b/.test(
        lower
      )
    ) {
      return "Rejected";
    }
    if (
      /\b(invite you to (?:an? )?interview|interview invitation|schedule your interview|technical interview|hiring manager (?:call|interview)|final round interview)\b/.test(
        lower
      )
    ) {
      return "Interview";
    }
    if (
      /\b(online assessment|coding assessment|take[- ]home (?:assignment|challenge)|complete (?:the|your) assessment|hackerrank|codesignal|codility|karat)\b/.test(
        lower
      )
    ) {
      return "Assessment / OA";
    }
    return undefined;
  }

  // Hackathons
  if (
    /\b(congratulations[,!]?\s+(?:you|your\s+team)\s+(?:have\s+)?won|won\s+(?:1st|2nd|3rd|first|second|third)\s+place|declared\s+(?:the\s+)?winner|grand\s+prize\s+winner|(?:result|outcome|placement|award)\s*[:\-]\s*(?:1st|2nd|3rd|first|second|third|winner|runner[- ]?up))\b/.test(
      lower
    )
  ) {
    return "Won";
  }
  if (
    /\b(not\s+shortlisted|not\s+selected\s+for|unfortunately\s+your\s+team\s+was\s+not|did\s+not\s+make\s+it\s+to\s+the\s+(?:next\s+round|finals)|could\s+not\s+shortlist)\b/.test(
      lower
    )
  ) {
    return "Not Selected";
  }
  if (/\b(did\s+not\s+win|didn'?t\s+win|better\s+luck\s+next\s+time)\b/.test(lower)) {
    return "Lost";
  }
  if (
    /\b((?:have|has)\s+been\s+shortlisted|you'?re\s+shortlisted|team\s+is\s+shortlisted|congratulations[!.,]?\s+(?:you|your\s+team)\s+(?:have|has)\s+been\s+selected|selected\s+for\s+(?:the\s+)?(?:offline|finale|final\s+round|hackathon|round\s*2)|qualified\s+for\s+the\s+final)\b/.test(
      lower
    )
  ) {
    return "Selected";
  }
  if (
    /\b(pitch\s+(?:deck\s+)?submitted|ppt\s+submitted|idea\s+submission\s+received|thank\s+you\s+for\s+submitting\s+your\s+(?:pitch|ppt|idea))\b/.test(
      lower
    )
  ) {
    return "Pitch Submitted";
  }
  return undefined;
}

export function extractCompensationFromText(text: string, type: EntryType): string {
  const patterns =
    type === "hackathon"
      ? [
          /(?:prize\s*pool|total\s*prizes?|prizes?\s*worth|up\s*to)\s*[:\-]?\s*([\$₹€£]\s?[\d,]+(?:\.\d+)?\s*[kKmM]?(?:\s*(?:USD|INR|EUR|GBP|in\s+prizes))?)/i,
          /([\$₹€£]\s?[\d,]+(?:\.\d+)?\s*[kKmM]?\s*(?:\+)?\s*(?:in\s+prizes|prize\s*pool|bounties))/i,
          /(?:INR|USD|EUR)\s*[\d,]+(?:\.\d+)?\s*[kKmM]?\s*(?:in\s+prizes|prize\s*pool)?/i,
        ]
      : [
          /([\$₹€£]\s?[\d,]+(?:\.\d+)?\s*[kKmM]?\s*[–\-to]+\s*[\$₹€£]?\s?[\d,]+(?:\.\d+)?\s*[kKmM]?(?:\s*(?:USD|INR|EUR|GBP|per\s+year|\/\s*yr|\/\s*year|\/\s*month|\/\s*mo|LPA))?)/i,
          /(\d+(?:\.\d+)?\s*[–\-]\s*\d+(?:\.\d+)?\s*LPA)/i,
          /(?:salary|compensation|stipend|pay)\s*[:\-]?\s*([\$₹€£]\s?[\d,]+(?:\.\d+)?\s*[kKmM]?(?:\s*\/\s*(?:yr|year|mo|month|hr|hour))?)/i,
        ];

  for (const re of patterns) {
    const m = text.match(re);
    if (m?.[1]) {
      return cleanWhitespace(m[1]).slice(0, 80);
    }
  }
  return "";
}

export function extractModeAndLocation(text: string): { mode: string; location: string } {
  const lower = text.toLowerCase();
  let mode = "";
  if (/\bhybrid\b/.test(lower)) mode = "Hybrid";
  else if (/\bremote\b|\bonline\b|\bvirtual\b|\bwork from home\b/.test(lower)) mode = "Remote";
  else if (/\bon[- ]site\b|\bin[- ]person\b|\boffline\b/.test(lower)) mode = "In-Person";

  let location = "";
  const locMatch = text.match(
    /(?:location|venue|based in|office)\s*[:\-]\s*([A-Za-z0-9 ,.&/-]{2,60}?)(?:\n|\||•|$)/i
  );
  if (locMatch?.[1]) {
    location = cleanWhitespace(locMatch[1]);
  }

  return { mode, location };
}

export function extractTeamSize(text: string): string {
  const m =
    text.match(/(?:team\s*size|teams?\s*of)\s*[:\-]?\s*(\d+\s*[–\-to]+\s*\d+\s*(?:members?|people|hackers?)?|\d+\s*(?:members?|people)|solo\s*(?:or|to)\s*\d+)/i) ||
    text.match(/(\d+\s*[–\-]\s*\d+\s*(?:members?|participants?|hackers?))/i);
  return m?.[1] ? cleanWhitespace(m[1]) : "";
}

const KNOWN_TAGS: Array<[string, RegExp]> = [
  ["AI / ML", /\b(ai|artificial intelligence|machine learning|llm|genai|deep learning)\b/i],
  ["Web3 / Blockchain", /\b(web3|blockchain|solidity|ethereum|solana|smart contract)\b/i],
  ["TypeScript", /\btypescript\b/i],
  ["JavaScript", /\bjavascript\b/i],
  ["React", /\breact(?:\.js)?\b/i],
  ["Next.js", /\bnext\.?js\b/i],
  ["Node.js", /\bnode\.?js\b/i],
  ["Python", /\bpython\b/i],
  ["Go", /\bgolang\b|\bgo\s+developer\b/i],
  ["Rust", /\brust\b/i],
  ["Java", /\bjava\b(?!script)/i],
  ["C++", /\bc\+\+\b/i],
  ["PyTorch", /\bpytorch\b/i],
  ["TensorFlow", /\btensorflow\b/i],
  ["SQL", /\b(postgres|postgresql|mysql|sqlite|sql)\b/i],
  ["GraphQL", /\bgraphql\b/i],
  ["Docker", /\bdocker\b/i],
  ["Kubernetes", /\bkubernetes\b|\bk8s\b/i],
  ["AWS", /\baws\b|\bamazon web services\b/i],
  ["GCP", /\bgcp\b|\bgoogle cloud\b/i],
  ["FinTech", /\bfintech\b/i],
  ["HealthTech", /\bhealthtech\b|\bhealthcare\b/i],
  ["DevTools", /\bdevtools\b|\bdeveloper tools\b/i],
  ["Mobile", /\b(react native|flutter|ios|swift|android|kotlin)\b/i],
  ["Cybersecurity", /\b(cybersecurity|security|infosec)\b/i],
  ["Open Source", /\bopen[- ]source\b/i],
  ["Full-Stack", /\bfull[- ]?stack\b/i],
  ["Frontend", /\bfront[- ]?end\b/i],
  ["Backend", /\bback[- ]?end\b/i],
  ["Internship", /\binternship\b|\bintern\b/i],
  ["New Grad", /\bnew grad\b|\bentry[- ]level\b|\bfresher\b/i],
];

export function extractTagsFromText(text: string, existing: string[] = []): string[] {
  const seen = new Set<string>(existing.map((t) => t.toLowerCase()));
  const result = [...existing];
  const sample = text.slice(0, 8000);

  for (const [label, re] of KNOWN_TAGS) {
    if (result.length >= 8) break;
    if (!seen.has(label.toLowerCase()) && re.test(sample)) {
      seen.add(label.toLowerCase());
      result.push(label);
    }
  }
  return result.slice(0, 10);
}

export function extractBulletHighlights(lines: string[]): string[] {
  const cleaned: string[] = [];
  const seen = new Set<string>();

  for (const raw of lines) {
    const line = cleanWhitespace(raw.replace(/^[•\-*▪–]+\s*/, ""));
    if (line.length < 18 || line.length > 220) continue;
    const key = line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    cleaned.push(line);
    if (cleaned.length >= 8) break;
  }
  return cleaned;
}
