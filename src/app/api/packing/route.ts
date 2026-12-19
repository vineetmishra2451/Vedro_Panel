import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { createPackingBatch, CreatePackingBatchPayload } from "@/lib/packing-service";
import { startPerf, withPerfHeaders } from "@/lib/perf";
import { recordAuditLog } from "@/lib/audit";
import { PackingBatchStatus } from "@prisma/client";

const DEFAULT_COMPANY_ID = "vedro-company-main";

export async function GET(req: Request) {
  const perf = startPerf("GET_PACKING_BATCHES", req);
  try {
    const { searchParams } = new URL(req.url);
    const statusParam = searchParams.get("status") as PackingBatchStatus | null;
    const familyParam = searchParams.get("productFamily");
    const limitParam = parseInt(searchParams.get("limit") || "50");
    const limit = isNaN(limitParam) ? 50 : Math.min(Math.max(1, limitParam), 100);

    const whereClause: any = {
      companyId: DEFAULT_COMPANY_ID,
      ...(statusParam ? { status: statusParam } : {}),
      ...(familyParam ? { productFamily: { contains: familyParam, mode: "insensitive" } } : {}),
    };

    const [totalCount, batches] = await perf.step("db_queries", () =>
      Promise.all([
        prisma.packingBatch.count({ where: whereClause }),
        prisma.packingBatch.findMany({
          where: whereClause,
          include: {
            inputs: {
              include: {
                bulkProduct: { select: { sku: true, name: true, unit: true } },
              },
            },
            outputs: {
              include: {
                finishedProduct: { select: { sku: true, name: true, unit: true, sellingPricePaise: true } },
              },
            },
            packagingConsumptions: {
              include: {
                packagingProduct: { select: { sku: true, name: true, unit: true } },
              },
            },
            location: { select: { id: true, name: true } },
          },
          orderBy: { packingDate: "desc" },
          take: limit,
        }),
      ])
    );

    // Compute key summary metrics
    let totalUnitsPacked = 0;
    let totalBulkConsumed = 0;
    let totalBatchCostPaise = 0;
    let postedCount = 0;
    let draftCount = 0;

    for (const b of batches) {
      if (b.status === "POSTED") {
        postedCount++;
        totalBatchCostPaise += b.totalBatchCostPaise;
        for (const out of b.outputs) {
          totalUnitsPacked += out.acceptedQuantity;
        }
        for (const inp of b.inputs) {
          totalBulkConsumed += inp.actualQuantity;
        }
      } else if (b.status === "DRAFT") {
        draftCount++;
      }
    }

    const res = NextResponse.json({
      totalCount,
      batches,
      metrics: {
        totalBatches: totalCount,
        postedBatches: postedCount,
        draftBatches: draftCount,
        totalUnitsPacked,
        totalBulkConsumed,
        totalBatchCostPaise,
        avgCostPerUnitPaise: totalUnitsPacked > 0 ? Math.round(totalBatchCostPaise / totalUnitsPacked) : 0,
      },
    });

    return withPerfHeaders(res, perf, 200);
  } catch (error) {
    console.error("Error fetching packing batches:", error);
    return withPerfHeaders(
      NextResponse.json({ error: "Failed to fetch packing batches" }, { status: 500 }),
      perf,
      500
    );
  }
}

export async function POST(req: Request) {
  const perf = startPerf("POST_PACKING_BATCH", req);
  try {
    const session = await auth();
    const body: CreatePackingBatchPayload = await req.json();

    if (!body.productFamily) {
      return withPerfHeaders(
        NextResponse.json({ error: "Product family is required (e.g. 'Mustard Oil', 'A2 Ghee')" }, { status: 400 }),
        perf,
        400
      );
    }

    if (!body.locationId) {
      return withPerfHeaders(
        NextResponse.json({ error: "Storage/production location is required" }, { status: 400 }),
        perf,
        400
      );
    }

    if (!body.inputs || body.inputs.length === 0) {
      return withPerfHeaders(
        NextResponse.json({ error: "At least one bulk material input is required" }, { status: 400 }),
        perf,
        400
      );
    }

    if (!body.outputs || body.outputs.length === 0) {
      return withPerfHeaders(
        NextResponse.json({ error: "At least one finished product output is required" }, { status: 400 }),
        perf,
        400
      );
    }

    const createdBy = session?.user?.name || "Operations Manager";
    const batch = await perf.step("create_batch", () =>
      createPackingBatch(body, createdBy)
    );

    await recordAuditLog({
      session,
      req,
      module: "PACKING",
      action: body.postImmediately ? "POST" : "CREATE",
      entity: "PackingBatch",
      entityId: batch.id,
      summary: `${body.postImmediately ? "Created & posted" : "Created draft"} Packing Batch ${batch.batchNumber} (${batch.productFamily}) — Total cost ₹${(batch.totalBatchCostPaise / 100).toLocaleString("en-IN")}`,
      after: {
        id: batch.id,
        batchNumber: batch.batchNumber,
        status: batch.status,
        productFamily: batch.productFamily,
        totalBatchCostPaise: batch.totalBatchCostPaise,
        bulkMaterialCostPaise: batch.bulkMaterialCostPaise,
        packagingCostPaise: batch.packagingCostPaise,
        laborCostPaise: batch.laborCostPaise,
      },
    });

    const res = NextResponse.json({
      success: true,
      batch,
      message: `Packing batch ${batch.batchNumber} ${body.postImmediately ? "created & posted successfully!" : "saved as draft."}`,
    }, { status: 201 });

    return withPerfHeaders(res, perf, 201);
  } catch (error: any) {
    console.error("Error creating packing batch:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to create packing batch" }, { status: 400 }),
      perf,
      400
    );
  }
}
