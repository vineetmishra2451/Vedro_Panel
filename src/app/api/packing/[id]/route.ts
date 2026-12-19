import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { postPackingBatch } from "@/lib/packing-service";
import { startPerf, withPerfHeaders } from "@/lib/perf";
import { recordAuditLog } from "@/lib/audit";
import { PackingBatchStatus } from "@prisma/client";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const perf = startPerf("GET_PACKING_BATCH_BY_ID", req);
  try {
    const { id } = await params;
    const batch = await prisma.packingBatch.findUnique({
      where: { id },
      include: {
        inputs: {
          include: {
            bulkProduct: { select: { id: true, sku: true, name: true, unit: true, costPricePaise: true } },
          },
        },
        outputs: {
          include: {
            finishedProduct: { select: { id: true, sku: true, name: true, unit: true, sellingPricePaise: true, costPricePaise: true } },
          },
        },
        packagingConsumptions: {
          include: {
            packagingProduct: { select: { id: true, sku: true, name: true, unit: true, costPricePaise: true } },
          },
        },
        location: true,
        movements: {
          include: {
            product: { select: { sku: true, name: true, unit: true } },
          },
        },
        transaction: {
          include: {
            lines: {
              include: {
                account: { select: { code: true, name: true, type: true } },
              },
            },
          },
        },
      },
    });

    if (!batch) {
      return withPerfHeaders(
        NextResponse.json({ error: "Packing batch not found" }, { status: 404 }),
        perf,
        404
      );
    }

    return withPerfHeaders(NextResponse.json({ batch }), perf, 200);
  } catch (error: any) {
    console.error("Error fetching packing batch:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to fetch packing batch" }, { status: 500 }),
      perf,
      500
    );
  }
}

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const perf = startPerf("PUT_PACKING_BATCH", req);
  try {
    const session = await auth();
    const { id } = await params;
    const body = await req.json();

    // Check if user requested to POST the draft batch
    if (body.action === "POST") {
      const postedBy = session?.user?.name || "Operations Manager";
      const postedBatch = await postPackingBatch(id, postedBy);
      await recordAuditLog({
        session,
        req,
        module: "PACKING",
        action: "POST",
        entity: "PackingBatch",
        entityId: postedBatch.id,
        summary: `Posted Packing Batch ${postedBatch.batchNumber} (${postedBatch.productFamily}) to inventory & accounting`,
        before: { status: "DRAFT" },
        after: {
          id: postedBatch.id,
          batchNumber: postedBatch.batchNumber,
          status: postedBatch.status,
          totalBatchCostPaise: postedBatch.totalBatchCostPaise,
        },
      });
      return withPerfHeaders(
        NextResponse.json({
          success: true,
          batch: postedBatch,
          message: `Packing batch ${postedBatch.batchNumber} has been successfully posted to inventory & accounting!`,
        }),
        perf,
        200
      );
    }

    // Otherwise, handle draft updates
    const existing = await prisma.packingBatch.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        batchNumber: true,
        productFamily: true,
        operatorName: true,
        notes: true,
        supplierBatchRef: true,
        expiryDate: true,
      },
    });

    if (!existing) {
      return withPerfHeaders(
        NextResponse.json({ error: "Packing batch not found" }, { status: 404 }),
        perf,
        404
      );
    }

    if (existing.status !== PackingBatchStatus.DRAFT) {
      return withPerfHeaders(
        NextResponse.json({ error: `Cannot edit batch with status ${existing.status}. Only DRAFT batches can be edited.` }, { status: 400 }),
        perf,
        400
      );
    }

    const updated = await prisma.packingBatch.update({
      where: { id },
      data: {
        productFamily: body.productFamily || undefined,
        operatorName: body.operatorName !== undefined ? body.operatorName : undefined,
        notes: body.notes !== undefined ? body.notes : undefined,
        supplierBatchRef: body.supplierBatchRef !== undefined ? body.supplierBatchRef : undefined,
        expiryDate: body.expiryDate ? new Date(body.expiryDate) : undefined,
      },
    });

    await recordAuditLog({
      session,
      req,
      module: "PACKING",
      action: "UPDATE",
      entity: "PackingBatch",
      entityId: updated.id,
      summary: `Updated Draft Packing Batch ${existing.batchNumber}`,
      before: existing,
      after: {
        id: updated.id,
        batchNumber: updated.batchNumber,
        productFamily: updated.productFamily,
        operatorName: updated.operatorName,
        notes: updated.notes,
        supplierBatchRef: updated.supplierBatchRef,
        expiryDate: updated.expiryDate,
      },
    });

    return withPerfHeaders(NextResponse.json({ success: true, batch: updated }), perf, 200);
  } catch (error: any) {
    console.error("Error updating packing batch:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to update packing batch" }, { status: 400 }),
      perf,
      400
    );
  }
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const perf = startPerf("DELETE_PACKING_BATCH", req);
  try {
    const session = await auth();
    const { id } = await params;
    const existing = await prisma.packingBatch.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        batchNumber: true,
        productFamily: true,
        totalBatchCostPaise: true,
      },
    });

    if (!existing) {
      return withPerfHeaders(
        NextResponse.json({ error: "Packing batch not found" }, { status: 404 }),
        perf,
        404
      );
    }

    if (existing.status !== PackingBatchStatus.DRAFT) {
      return withPerfHeaders(
        NextResponse.json({ error: `Cannot delete batch with status ${existing.status}. Posted batches must be reversed.` }, { status: 400 }),
        perf,
        400
      );
    }

    // Delete draft batch and its child inputs/outputs
    await prisma.packingBatch.delete({ where: { id } });

    await recordAuditLog({
      session,
      req,
      module: "PACKING",
      action: "DELETE",
      entity: "PackingBatch",
      entityId: existing.id,
      summary: `Deleted Draft Packing Batch ${existing.batchNumber} (${existing.productFamily})`,
      before: existing,
      after: null,
    });

    return withPerfHeaders(
      NextResponse.json({ success: true, message: `Draft batch ${existing.batchNumber} deleted.` }),
      perf,
      200
    );
  } catch (error: any) {
    console.error("Error deleting packing batch:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to delete packing batch" }, { status: 500 }),
      perf,
      500
    );
  }
}
