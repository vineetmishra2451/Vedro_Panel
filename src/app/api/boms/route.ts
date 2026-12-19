import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { startPerf, withPerfHeaders } from "@/lib/perf";
import { recordAuditLog } from "@/lib/audit";

const DEFAULT_COMPANY_ID = "vedro-company-main";

export async function GET(req: Request) {
  const perf = startPerf("GET_BOMS", req);
  try {
    const { searchParams } = new URL(req.url);
    const finishedProductId = searchParams.get("finishedProductId");

    const boms = await perf.step("fetch_boms", () =>
      prisma.billOfMaterials.findMany({
        where: {
          companyId: DEFAULT_COMPANY_ID,
          ...(finishedProductId ? { finishedProductId } : {}),
        },
        include: {
          finishedProduct: {
            select: { id: true, sku: true, name: true, unit: true, sellingPricePaise: true, costPricePaise: true },
          },
          lines: {
            include: {
              componentProduct: {
                select: { id: true, sku: true, name: true, unit: true, itemType: true, costPricePaise: true },
              },
            },
          },
        },
        orderBy: { name: "asc" },
      })
    );

    // Compute estimated component cost for each BOM
    const enrichedBoms = boms.map((bom) => {
      let estimatedUnitCostPaise = 0;
      for (const line of bom.lines) {
        estimatedUnitCostPaise += Math.round(line.quantity * line.componentProduct.costPricePaise);
      }
      return {
        ...bom,
        estimatedUnitCostPaise,
      };
    });

    return withPerfHeaders(NextResponse.json({ boms: enrichedBoms }), perf, 200);
  } catch (error: any) {
    console.error("Error fetching BOMs:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to fetch BOMs" }, { status: 500 }),
      perf,
      500
    );
  }
}

export async function POST(req: Request) {
  const perf = startPerf("POST_BOM", req);
  try {
    const session = await auth();
    const body = await req.json();
    const { finishedProductId, name, notes, lines } = body;

    if (!finishedProductId) {
      return withPerfHeaders(
        NextResponse.json({ error: "finishedProductId is required" }, { status: 400 }),
        perf,
        400
      );
    }

    if (!name) {
      return withPerfHeaders(
        NextResponse.json({ error: "BOM name is required" }, { status: 400 }),
        perf,
        400
      );
    }

    if (!lines || !Array.isArray(lines) || lines.length === 0) {
      return withPerfHeaders(
        NextResponse.json({ error: "At least one component line is required" }, { status: 400 }),
        perf,
        400
      );
    }

    // Check versioning
    const existing = await prisma.billOfMaterials.findFirst({
      where: { companyId: DEFAULT_COMPANY_ID, finishedProductId },
      orderBy: { version: "desc" },
    });
    const nextVersion = existing ? existing.version + 1 : 1;

    // Create BOM and lines
    const newBom = await prisma.billOfMaterials.create({
      data: {
        companyId: DEFAULT_COMPANY_ID,
        finishedProductId,
        name,
        version: nextVersion,
        notes: notes || null,
        isActive: true,
        lines: {
          create: lines.map((l: any) => ({
            componentProductId: l.componentProductId,
            quantity: parseFloat(l.quantity) || 1,
            unit: l.unit || "PCS",
            isBulkMaterial: Boolean(l.isBulkMaterial),
            scrapPercentage: parseFloat(l.scrapPercentage) || 0,
            notes: l.notes || null,
          })),
        },
      },
      include: {
        finishedProduct: true,
        lines: { include: { componentProduct: true } },
      },
    });

    await recordAuditLog({
      session,
      req,
      module: "BOMS",
      action: "CREATE",
      entity: "BillOfMaterials",
      entityId: newBom.id,
      summary: `Created BOM "${newBom.name}" v${newBom.version} for ${newBom.finishedProduct.sku} (${newBom.lines.length} components)`,
      after: {
        id: newBom.id,
        name: newBom.name,
        version: newBom.version,
        finishedSku: newBom.finishedProduct.sku,
        components: newBom.lines.map((l) => ({
          sku: l.componentProduct.sku,
          quantity: l.quantity,
          unit: l.unit,
          isBulkMaterial: l.isBulkMaterial,
        })),
      },
    });

    return withPerfHeaders(
      NextResponse.json({ success: true, bom: newBom }, { status: 201 }),
      perf,
      201
    );
  } catch (error: any) {
    console.error("Error creating BOM:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to create BOM" }, { status: 400 }),
      perf,
      400
    );
  }
}
