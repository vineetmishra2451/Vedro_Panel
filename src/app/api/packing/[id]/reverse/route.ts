import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { reversePackingBatch } from "@/lib/packing-service";
import { startPerf, withPerfHeaders } from "@/lib/perf";
import { recordAuditLog } from "@/lib/audit";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const perf = startPerf("REVERSE_PACKING_BATCH", req);
  try {
    const session = await auth();
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    const reason = (body.reason || "Operational correction").trim();

    const reversedBy = session?.user?.name || "Operations Manager";
    const reversedBatch = await reversePackingBatch(id, reversedBy, reason);

    await recordAuditLog({
      session,
      req,
      module: "PACKING",
      action: "REVERSE",
      entity: "PackingBatch",
      entityId: reversedBatch.id,
      summary: `Reversed Posted Packing Batch ${reversedBatch.batchNumber} — Reason: ${reason}`,
      before: { status: "POSTED", batchNumber: reversedBatch.batchNumber },
      after: {
        id: reversedBatch.id,
        batchNumber: reversedBatch.batchNumber,
        status: reversedBatch.status,
        reversalReason: reason,
      },
    });

    const res = NextResponse.json({
      success: true,
      batch: reversedBatch,
      message: `Packing batch ${reversedBatch.batchNumber} has been safely reversed with compensating movements and balancing journal entries.`,
    });

    return withPerfHeaders(res, perf, 200);
  } catch (error: any) {
    console.error("Error reversing packing batch:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to reverse packing batch" }, { status: 400 }),
      perf,
      400
    );
  }
}
