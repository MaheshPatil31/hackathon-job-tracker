import { NextResponse } from "next/server";
import { getDueReminders } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const data = getDueReminders();
    return NextResponse.json(data);
  } catch (err) {
    console.error("GET /api/reminders error:", err);
    return NextResponse.json({ error: "Failed to load reminders" }, { status: 500 });
  }
}
