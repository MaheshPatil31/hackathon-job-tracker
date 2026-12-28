import { NextResponse } from "next/server";
import { z } from "zod";
import { getAISettings, saveAISettings } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SaveSettingsSchema = z.object({
  provider: z.enum(["none", "gemini", "openai"]),
  apiKey: z.string().optional(),
  model: z.string().optional(),
});

export async function GET() {
  try {
    const settings = getAISettings(false);
    return NextResponse.json({ settings });
  } catch (err) {
    console.error("GET /api/settings error:", err);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const parsed = SaveSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid settings payload" }, { status: 400 });
    }
    const settings = saveAISettings(parsed.data);
    return NextResponse.json({ settings });
  } catch (err) {
    console.error("PUT /api/settings error:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
