import { NextResponse } from "next/server";
import { z } from "zod";
import { extractOpportunityFromText, extractOpportunityFromUrl } from "@/lib/extractor";
import { EntryTypeSchema } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ExtractRequestSchema = z.object({
  url: z.string().trim().optional(),
  rawText: z.string().trim().optional(),
  forceType: EntryTypeSchema.optional(),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = ExtractRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid extraction request" }, { status: 400 });
    }

    const { url, rawText, forceType } = parsed.data;

    if (rawText && rawText.length >= 20) {
      const extracted = await extractOpportunityFromText(rawText, { url, forceType });
      return NextResponse.json({ extracted });
    }

    if (url) {
      const extracted = await extractOpportunityFromUrl(url, { forceType });
      return NextResponse.json({ extracted });
    }

    return NextResponse.json(
      { error: "Provide a link (url) or pasted text (rawText) to extract." },
      { status: 400 }
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to extract details";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
