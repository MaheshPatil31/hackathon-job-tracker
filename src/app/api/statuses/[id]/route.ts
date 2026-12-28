import { NextResponse } from "next/server";
import { deleteStatus, updateStatus } from "@/lib/db";
import { UpdateStatusSchema } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const parsed = UpdateStatusSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Validation failed", details: parsed.error.flatten() },
        { status: 400 }
      );
    }

    const status = updateStatus(id, parsed.data);
    if (!status) {
      return NextResponse.json({ error: "Status not found" }, { status: 404 });
    }
    return NextResponse.json({ status });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to update status";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const ok = deleteStatus(id);
    if (!ok) {
      return NextResponse.json({ error: "Status not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to delete status";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
