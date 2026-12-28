import { NextResponse } from "next/server";
import { createEntry, listEntries } from "@/lib/db";
import { CreateEntrySchema, EntryTypeSchema } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("type");
    const status = searchParams.get("status") ?? undefined;
    const search = searchParams.get("search") ?? undefined;

    const parsedType = rawType ? EntryTypeSchema.safeParse(rawType) : null;
    if (rawType && (!parsedType || !parsedType.success)) {
      return NextResponse.json({ error: "Invalid type filter" }, { status: 400 });
    }

    const entries = listEntries({
      type: parsedType?.success ? parsedType.data : undefined,
      status,
      search,
    });

    return NextResponse.json({ entries });
  } catch (err) {
    console.error("GET /api/entries error:", err);
    return NextResponse.json({ error: "Failed to load entries" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateEntrySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const entry = createEntry({
      ...data,
      applied_at: data.applied_at ?? new Date().toISOString().slice(0, 10),
    });

    return NextResponse.json({ entry }, { status: 201 });
  } catch (err) {
    console.error("POST /api/entries error:", err);
    return NextResponse.json({ error: "Failed to create entry" }, { status: 500 });
  }
}
