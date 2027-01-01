import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getAISettings,
  getReminderSettings,
  saveAISettings,
  saveReminderSettings,
} from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SaveSettingsSchema = z.object({
  provider: z.enum(["none", "gemini", "openai"]).optional(),
  apiKey: z.string().optional(),
  model: z.string().optional(),
  reminders: z
    .object({
      enabled: z.boolean().optional(),
      leadHours: z.union([z.literal(24), z.literal(48), z.literal(72)]).optional(),
      includeOverdue: z.boolean().optional(),
      staleJobDays: z.number().int().min(3).max(90).optional(),
      staleHackathonDays: z.number().int().min(3).max(60).optional(),
    })
    .optional(),
});

export async function GET() {
  try {
    const settings = getAISettings(false);
    const reminders = getReminderSettings();
    return NextResponse.json({ settings, reminders });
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

    const settings =
      parsed.data.provider !== undefined
        ? saveAISettings({
            provider: parsed.data.provider,
            apiKey: parsed.data.apiKey,
            model: parsed.data.model,
          })
        : getAISettings(false);

    const reminders = parsed.data.reminders
      ? saveReminderSettings(parsed.data.reminders)
      : getReminderSettings();

    return NextResponse.json({ settings, reminders });
  } catch (err) {
    console.error("PUT /api/settings error:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}
