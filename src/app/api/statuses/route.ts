import { NextResponse } from "next/server";
import { createStatus, listStatuses } from "@/lib/db";
import { CreateStatusSchema, EntryTypeSchema } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const rawType = searchParams.get("type");
    const parsedType = rawType ? EntryTypeSchema.safeParse(rawType) : null;

    const statuses = listStatuses(parsedType?.success ? parsedType.data : undefined);
    return NextResponse.json({ statuses });
  } catch (err) {
    console.error("GET /api/statuses error:", err);
    return NextResponse.json({ error: "Failed to load statuses" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = CreateStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const status = createStatus(parsed.data);
    return NextResponse.json({ status }, { status: 201 });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to create status";
    const statusCode = message.includes("UNIQUE") ? 409 : 500;
    return NextResponse.json(
      { error: statusCode === 409 ? "A status with this name already exists." : message },
      { status: statusCode }
    );
  }
}
