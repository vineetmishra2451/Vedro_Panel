import { prisma } from "@/lib/prisma";
import { MovementType, MovementStatus, PackingBatchStatus, LineType, TransactionStatus } from "@prisma/client";

const DEFAULT_COMPANY_ID = "vedro-company-main";

export interface BomComponentRequirement {
  componentProductId: string;
  componentSku: string;
  componentName: string;
  itemType: string;
  quantityPerUnit: number;
  unit: string;
  isBulkMaterial: boolean;
  totalRequired: number;
  availableStock: number;
  isSufficient: boolean;
  shortage: number;
  unitCostPaise: number;
  totalCostPaise: number;
}

export interface PackingFeasibilityCheck {
  finishedSku: string;
  finishedProductName: string;
  requestedQuantity: number;
  isFeasible: boolean;
  components: BomComponentRequirement[];
  totalEstimatedCostPaise: number;
  unitEstimatedCostPaise: number;
  shortages: BomComponentRequirement[];
}

/**
 * Computes available stock for any product (Bulk, Packaging, or Finished Good)
 * at database level using indexed PostgreSQL grouping.
 */
export async function getProductStock(productId: string, locationId?: string): Promise<number> {
  const sums = await prisma.inventoryMovement.groupBy({
    by: ["type"],
    where: {
      companyId: DEFAULT_COMPANY_ID,
      productId,
      status: MovementStatus.APPROVED,
      ...(locationId ? { locationId } : {}),
    },
    _sum: { quantity: true },
  });

  let stock = 0;
  for (const s of sums) {
    const qty = s._sum.quantity || 0;
    if (
      s.type === MovementType.PURCHASE ||
      s.type === MovementType.OPENING ||
      s.type === MovementType.RETURN ||
      s.type === MovementType.PACKING_OUTPUT
    ) {
      stock += qty;
    } else if (
      s.type === MovementType.SALE ||
      s.type === MovementType.WASTAGE ||
      s.type === MovementType.PACKING_CONSUMPTION
    ) {
      stock -= qty;
    } else if (s.type === MovementType.REVERSAL) {
      // Reversal can be positive or negative depending on original context, handled by signed quantity
      stock += qty;
    }
  }

  return Math.max(0, stock);
}

/**
 * Checks BOM requirements and stock feasibility for packing a given finished SKU and quantity.
 */
export async function checkPackingFeasibility(
  finishedProductId: string,
  targetQuantity: number,
  locationId?: string
): Promise<PackingFeasibilityCheck> {
  const finishedProduct = await prisma.product.findUnique({
    where: { id: finishedProductId },
    include: {
      boms: {
        where: { isActive: true },
        include: {
          lines: {
            include: { componentProduct: true },
          },
        },
        take: 1,
      },
    },
  });

  if (!finishedProduct) {
    throw new Error(`Product with ID ${finishedProductId} not found`);
  }

  const activeBom = finishedProduct.boms[0];
  if (!activeBom || activeBom.lines.length === 0) {
    throw new Error(`No active Bill of Materials (BOM) found for ${finishedProduct.name} (${finishedProduct.sku})`);
  }

  const components: BomComponentRequirement[] = [];
  const shortages: BomComponentRequirement[] = [];
  let totalEstimatedCostPaise = 0;

  for (const line of activeBom.lines) {
    const comp = line.componentProduct;
    const requiredTotal = line.quantity * targetQuantity;
    const available = await getProductStock(comp.id, locationId);
    const isSufficient = available >= requiredTotal;
    const shortage = isSufficient ? 0 : requiredTotal - available;
    const lineCost = Math.round(comp.costPricePaise * requiredTotal);

    totalEstimatedCostPaise += lineCost;

    const req: BomComponentRequirement = {
      componentProductId: comp.id,
      componentSku: comp.sku,
      componentName: comp.name,
      itemType: comp.itemType,
      quantityPerUnit: line.quantity,
      unit: line.unit,
      isBulkMaterial: line.isBulkMaterial,
      totalRequired: requiredTotal,
      availableStock: available,
      isSufficient,
      shortage,
      unitCostPaise: comp.costPricePaise,
      totalCostPaise: lineCost,
    };

    components.push(req);
    if (!isSufficient) {
      shortages.push(req);
    }
  }

  const unitEstimatedCostPaise = targetQuantity > 0 ? Math.round(totalEstimatedCostPaise / targetQuantity) : 0;

  return {
    finishedSku: finishedProduct.sku,
    finishedProductName: finishedProduct.name,
    requestedQuantity: targetQuantity,
    isFeasible: shortages.length === 0,
    components,
    totalEstimatedCostPaise,
    unitEstimatedCostPaise,
    shortages,
  };
}

/**
 * Generates an incrementing daily batch number e.g. "PB-20261029-001"
 */
export async function generateBatchNumber(): Promise<string> {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const prefix = `PB-${dateStr}-`;

  const count = await prisma.packingBatch.count({
    where: {
      companyId: DEFAULT_COMPANY_ID,
      batchNumber: { startsWith: prefix },
    },
  });

  const nextSeq = String(count + 1).padStart(3, "0");
  return `${prefix}${nextSeq}`;
}

export interface CreatePackingBatchPayload {
  packingDate?: string;
  productFamily: string; // "Mustard Oil", "A2 Ghee", "Organic Jaggery"
  locationId: string;
  operatorName?: string;
  supplierBatchRef?: string;
  expiryDate?: string;
  notes?: string;
  laborCostRupees?: number;
  otherCostRupees?: number;
  inputs: {
    bulkProductId: string;
    sourceLotNumber?: string;
    plannedQuantity: number;
    actualQuantity: number;
    unit: string;
    unitCostRupees?: number;
  }[];
  outputs: {
    finishedProductId: string;
    plannedQuantity: number;
    acceptedQuantity: number;
    rejectedQuantity?: number;
    unit?: string;
    bulkQtyConsumed: number; // Volume/Weight of bulk material used for this line
    lotNumber?: string;
    expiryDate?: string;
  }[];
  packagingConsumptions?: {
    packagingProductId: string;
    expectedQuantity: number;
    actualQuantity: number;
    wastedQuantity?: number;
    unit?: string;
  }[];
  postImmediately?: boolean;
}

/**
 * Creates and optionally posts a packing batch with full cost allocation,
 * inventory consumption & output, and double-entry ledger integration.
 */
export async function createPackingBatch(
  payload: CreatePackingBatchPayload,
  createdBy = "Operations Manager"
) {
  const batchNumber = await generateBatchNumber();
  const packingDate = new Date(payload.packingDate || Date.now());
  const expiryDate = payload.expiryDate ? new Date(payload.expiryDate) : null;

  const laborCostPaise = Math.round((payload.laborCostRupees || 0) * 100);
  const otherCostPaise = Math.round((payload.otherCostRupees || 0) * 100);

  // 1. Resolve Bulk Inputs and calculate bulk material costs
  let bulkMaterialCostPaise = 0;
  const resolvedInputs = [];

  for (const input of payload.inputs) {
    const product = await prisma.product.findUnique({
      where: { id: input.bulkProductId },
      select: { id: true, costPricePaise: true, sku: true, name: true },
    });

    if (!product) {
      throw new Error(`Bulk material ${input.bulkProductId} not found`);
    }

    const unitCostPaise = input.unitCostRupees !== undefined && !isNaN(input.unitCostRupees)
      ? Math.round(input.unitCostRupees * 100)
      : product.costPricePaise;

    const lineCostPaise = Math.round(input.actualQuantity * unitCostPaise);
    bulkMaterialCostPaise += lineCostPaise;

    resolvedInputs.push({
      bulkProductId: product.id,
      sourceLotNumber: input.sourceLotNumber || null,
      plannedQuantity: input.plannedQuantity,
      actualQuantity: input.actualQuantity,
      unit: input.unit,
      unitCostPaise,
      totalCostPaise: lineCostPaise,
    });
  }

  // 2. Resolve Packaging Materials Consumption and costs
  let packagingCostPaise = 0;
  const resolvedPackaging = [];

  if (payload.packagingConsumptions && payload.packagingConsumptions.length > 0) {
    for (const pkg of payload.packagingConsumptions) {
      const product = await prisma.product.findUnique({
        where: { id: pkg.packagingProductId },
        select: { id: true, costPricePaise: true, sku: true, name: true },
      });

      if (!product) {
        throw new Error(`Packaging material ${pkg.packagingProductId} not found`);
      }

      const totalConsumed = pkg.actualQuantity + (pkg.wastedQuantity || 0);
      const lineCostPaise = Math.round(totalConsumed * product.costPricePaise);
      packagingCostPaise += lineCostPaise;

      resolvedPackaging.push({
        packagingProductId: product.id,
        expectedQuantity: pkg.expectedQuantity,
        actualQuantity: pkg.actualQuantity,
        wastedQuantity: pkg.wastedQuantity || 0,
        unit: pkg.unit || "PCS",
        unitCostPaise: product.costPricePaise,
        totalCostPaise: lineCostPaise,
      });
    }
  }

  const totalBatchCostPaise = bulkMaterialCostPaise + packagingCostPaise + laborCostPaise + otherCostPaise;

  // 3. Resolve Outputs & Cost Allocation across Finished Goods
  // Allocation Driver: Total Bulk Volume/Weight consumed for each line
  const totalBulkConsumedForOutputs = payload.outputs.reduce((sum, o) => sum + (o.bulkQtyConsumed || 0), 0) || 1;
  const resolvedOutputs = [];

  for (const out of payload.outputs) {
    const finishedProduct = await prisma.product.findUnique({
      where: { id: out.finishedProductId },
      select: { id: true, sku: true, name: true },
    });

    if (!finishedProduct) {
      throw new Error(`Finished SKU ${out.finishedProductId} not found`);
    }

    // Allocate total batch cost proportionally to this output line
    const shareOfBatch = out.bulkQtyConsumed / totalBulkConsumedForOutputs;
    const allocatedLineCostPaise = Math.round(totalBatchCostPaise * shareOfBatch);
    const unitCostPaise = out.acceptedQuantity > 0 ? Math.round(allocatedLineCostPaise / out.acceptedQuantity) : 0;

    resolvedOutputs.push({
      finishedProductId: finishedProduct.id,
      plannedQuantity: out.plannedQuantity,
      acceptedQuantity: out.acceptedQuantity,
      rejectedQuantity: out.rejectedQuantity || 0,
      unit: out.unit || "PCS",
      bulkQtyConsumed: out.bulkQtyConsumed,
      unitCostPaise,
      totalCostPaise: allocatedLineCostPaise,
      lotNumber: out.lotNumber || `LOT-${batchNumber}-${finishedProduct.sku}`,
      expiryDate: out.expiryDate ? new Date(out.expiryDate) : expiryDate,
    });
  }

  // 4. Create Batch in Database
  const batch = await prisma.packingBatch.create({
    data: {
      companyId: DEFAULT_COMPANY_ID,
      batchNumber,
      status: PackingBatchStatus.DRAFT,
      packingDate,
      productFamily: payload.productFamily,
      locationId: payload.locationId,
      operatorName: payload.operatorName || null,
      supplierBatchRef: payload.supplierBatchRef || null,
      expiryDate,
      notes: payload.notes || null,
      bulkMaterialCostPaise,
      packagingCostPaise,
      laborCostPaise,
      otherCostPaise,
      totalBatchCostPaise,
      createdBy,
      inputs: { create: resolvedInputs },
      outputs: { create: resolvedOutputs },
      packagingConsumptions: { create: resolvedPackaging },
    },
    include: {
      inputs: { include: { bulkProduct: true } },
      outputs: { include: { finishedProduct: true } },
      packagingConsumptions: { include: { packagingProduct: true } },
      location: true,
    },
  });

  // 5. Post immediately if requested
  if (payload.postImmediately) {
    return await postPackingBatch(batch.id, createdBy);
  }

  return batch;
}

/**
 * Posts a draft packing batch atomically:
 * - Checks physical stock availability for bulk and packaging materials
 * - Deducts bulk and packaging inventory movements (PACKING_CONSUMPTION)
 * - Adds finished goods inventory movements (PACKING_OUTPUT)
 * - Updates finished goods unit cost prices
 * - Commits double-entry ledger transaction (Debits Finished Goods, Credits Raw Materials & Packaging)
 */
export async function postPackingBatch(batchId: string, postedBy: string) {
  const batch = await prisma.packingBatch.findUnique({
    where: { id: batchId },
    include: {
      inputs: { include: { bulkProduct: true } },
      outputs: { include: { finishedProduct: true } },
      packagingConsumptions: { include: { packagingProduct: true } },
      location: true,
    },
  });

  if (!batch) {
    throw new Error(`Packing batch ${batchId} not found`);
  }

  if (batch.status === PackingBatchStatus.POSTED) {
    throw new Error(`Batch ${batch.batchNumber} has already been posted`);
  }

  if (batch.status === PackingBatchStatus.CANCELLED || batch.status === PackingBatchStatus.REVERSED) {
    throw new Error(`Cannot post batch ${batch.batchNumber} with status ${batch.status}`);
  }

  // 1. Stock Sufficiency Check for Bulk Materials
  for (const input of batch.inputs) {
    const available = await getProductStock(input.bulkProductId, batch.locationId);
    if (available < input.actualQuantity) {
      throw new Error(
        `Insufficient Bulk Material: Required ${input.actualQuantity} ${input.unit} of "${input.bulkProduct.name}" (${input.bulkProduct.sku}), but only ${available} ${input.unit} available in inventory.`
      );
    }
  }

  // 2. Stock Sufficiency Check for Packaging Materials
  for (const pkg of batch.packagingConsumptions) {
    const totalRequired = pkg.actualQuantity + pkg.wastedQuantity;
    const available = await getProductStock(pkg.packagingProductId, batch.locationId);
    if (available < totalRequired) {
      throw new Error(
        `Insufficient Packaging Material: Required ${totalRequired} ${pkg.unit} of "${pkg.packagingProduct.name}" (${pkg.packagingProduct.sku}), but only ${available} ${pkg.unit} available.`
      );
    }
  }

  // 3. Prepare Ledger Accounts for Double-Entry Accounting
  // 1200: Raw Materials & Ingredients Stock (Asset)
  // 1210: Packaging Materials Stock (Asset)
  // 1220: Finished Goods Inventory (Asset)
  // 5450 / 5600: Direct Packing Labor & Attributable Charges
  const accountsToEnsure = [
    { code: "1200", name: "Raw Materials & Ingredients Stock", type: "ASSET" },
    { code: "1210", name: "Packaging Materials Stock", type: "ASSET" },
    { code: "1220", name: "Finished Goods Inventory", type: "ASSET" },
    { code: "5450", name: "Direct Packing & Labelling Labor", type: "EXPENSE" },
    { code: "1000", name: "Bank Account (Current)", type: "ASSET" },
  ];

  const accountMap = new Map<string, string>();
  for (const accDef of accountsToEnsure) {
    const acc = await prisma.account.upsert({
      where: { companyId_code: { companyId: DEFAULT_COMPANY_ID, code: accDef.code } },
      update: {},
      create: {
        companyId: DEFAULT_COMPANY_ID,
        code: accDef.code,
        name: accDef.name,
        type: accDef.type,
        isActive: true,
      },
      select: { id: true, code: true },
    });
    accountMap.set(acc.code, acc.id);
  }

  const rawMaterialsAccId = accountMap.get("1200")!;
  const packagingAccId = accountMap.get("1210")!;
  const finishedGoodsAccId = accountMap.get("1220")!;
  const laborAccId = accountMap.get("5450")!;
  const bankAccId = accountMap.get("1000")!;

  const laborAndOtherPaise = batch.laborCostPaise + batch.otherCostPaise;
  const journalLines: { accountId: string; type: LineType; amountPaise: number; description?: string }[] = [];

  // Debit Finished Goods Inventory (Asset increase)
  if (batch.totalBatchCostPaise > 0) {
    journalLines.push({
      accountId: finishedGoodsAccId,
      type: LineType.DEBIT,
      amountPaise: batch.totalBatchCostPaise,
      description: `Finished goods output from Packing Batch ${batch.batchNumber}`,
    });
  }

  // Credit Raw Materials Stock (Asset decrease)
  if (batch.bulkMaterialCostPaise > 0) {
    journalLines.push({
      accountId: rawMaterialsAccId,
      type: LineType.CREDIT,
      amountPaise: batch.bulkMaterialCostPaise,
      description: `Bulk material consumed in Packing Batch ${batch.batchNumber}`,
    });
  }

  // Credit Packaging Stock (Asset decrease)
  if (batch.packagingCostPaise > 0) {
    journalLines.push({
      accountId: packagingAccId,
      type: LineType.CREDIT,
      amountPaise: batch.packagingCostPaise,
      description: `Packaging components consumed in Packing Batch ${batch.batchNumber}`,
    });
  }

  // Credit Cash/Bank or Labor Payable for packing charges
  if (laborAndOtherPaise > 0) {
    journalLines.push({
      accountId: bankAccId,
      type: LineType.CREDIT,
      amountPaise: laborAndOtherPaise,
      description: `Direct packing labor and attributable charges for ${batch.batchNumber}`,
    });
  }

  // 4. ATOMIC POST TRANSACTION
  return await prisma.$transaction(async (tx) => {
    // A. Create Double-Entry Accounting Ledger Entry
    let transactionId = null;
    if (journalLines.length >= 2) {
      const txn = await tx.transaction.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          date: batch.packingDate,
          reference: batch.batchNumber,
          description: `Repacking Production Batch ${batch.batchNumber} (${batch.productFamily})`,
          status: TransactionStatus.POSTED,
          createdBy: postedBy,
          postedBy,
          postedAt: new Date(),
          lines: { create: journalLines },
        },
        select: { id: true },
      });
      transactionId = txn.id;
    }

    // B. Record Consumption Movements for Bulk Materials
    for (const input of batch.inputs) {
      await tx.inventoryMovement.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          productId: input.bulkProductId,
          locationId: batch.locationId,
          type: MovementType.PACKING_CONSUMPTION,
          status: MovementStatus.APPROVED,
          quantity: Math.round(input.actualQuantity), // Integer tracking for base ledger
          costPricePaise: input.unitCostPaise,
          packingBatchId: batch.id,
          reference: batch.batchNumber,
          lotNumber: input.sourceLotNumber || undefined,
          reason: `Bulk consumed in Packing Batch ${batch.batchNumber}`,
          createdBy: postedBy,
        },
      });
    }

    // C. Record Consumption Movements for Packaging Components
    for (const pkg of batch.packagingConsumptions) {
      const totalUnits = pkg.actualQuantity + pkg.wastedQuantity;
      await tx.inventoryMovement.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          productId: pkg.packagingProductId,
          locationId: batch.locationId,
          type: MovementType.PACKING_CONSUMPTION,
          status: MovementStatus.APPROVED,
          quantity: totalUnits,
          costPricePaise: pkg.unitCostPaise,
          packingBatchId: batch.id,
          reference: batch.batchNumber,
          reason: `Packaging consumed in Packing Batch ${batch.batchNumber}${pkg.wastedQuantity > 0 ? ` (${pkg.wastedQuantity} wasted)` : ""}`,
          createdBy: postedBy,
        },
      });
    }

    // D. Record Finished Goods Output Movements & Update Product Cost Price
    for (const out of batch.outputs) {
      if (out.acceptedQuantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            productId: out.finishedProductId,
            locationId: batch.locationId,
            type: MovementType.PACKING_OUTPUT,
            status: MovementStatus.APPROVED,
            quantity: out.acceptedQuantity,
            costPricePaise: out.unitCostPaise,
            packingBatchId: batch.id,
            reference: batch.batchNumber,
            lotNumber: out.lotNumber || undefined,
            reason: `Packed output from Batch ${batch.batchNumber}`,
            createdBy: postedBy,
          },
        });

        // Update latest unit cost on finished product
        if (out.unitCostPaise > 0) {
          await tx.product.update({
            where: { id: out.finishedProductId },
            data: { costPricePaise: out.unitCostPaise },
          });
        }
      }

      // If any units were rejected/damaged during packing, record wastage
      if (out.rejectedQuantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            productId: out.finishedProductId,
            locationId: batch.locationId,
            type: MovementType.WASTAGE,
            status: MovementStatus.APPROVED,
            quantity: out.rejectedQuantity,
            costPricePaise: out.unitCostPaise,
            packingBatchId: batch.id,
            reference: batch.batchNumber,
            reason: `Damaged/Rejected units in Packing Batch ${batch.batchNumber}`,
            createdBy: postedBy,
          },
        });
      }
    }

    // E. Update Packing Batch to POSTED
    const updatedBatch = await tx.packingBatch.update({
      where: { id: batch.id },
      data: {
        status: PackingBatchStatus.POSTED,
        transactionId,
        postedBy,
        postedAt: new Date(),
      },
      include: {
        inputs: { include: { bulkProduct: true } },
        outputs: { include: { finishedProduct: true } },
        packagingConsumptions: { include: { packagingProduct: true } },
        location: true,
      },
    });

    return updatedBatch;
  });
}

/**
 * Reverses a posted packing batch using compensating movements and reversing ledger entries.
 * Never physically deletes historical movements.
 */
export async function reversePackingBatch(
  batchId: string,
  reversedBy: string,
  reversalReason: string
) {
  const batch = await prisma.packingBatch.findUnique({
    where: { id: batchId },
    include: {
      inputs: { include: { bulkProduct: true } },
      outputs: { include: { finishedProduct: true } },
      packagingConsumptions: { include: { packagingProduct: true } },
      movements: true,
      transaction: { include: { lines: true } },
    },
  });

  if (!batch) {
    throw new Error(`Packing batch ${batchId} not found`);
  }

  if (batch.status !== PackingBatchStatus.POSTED) {
    throw new Error(`Only POSTED batches can be reversed. Current status: ${batch.status}`);
  }

  // Verify that finished goods output has not already been sold beyond current stock
  for (const out of batch.outputs) {
    const available = await getProductStock(out.finishedProductId, batch.locationId);
    if (available < out.acceptedQuantity) {
      throw new Error(
        `Cannot reverse batch: ${out.acceptedQuantity} units were produced, but only ${available} units remain in inventory for "${out.finishedProduct.name}". Some units may have already been sold.`
      );
    }
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Reversing Ledger Entry
    if (batch.transaction && batch.transaction.lines.length >= 2) {
      const reversingLines = batch.transaction.lines.map((l) => ({
        accountId: l.accountId,
        type: l.type === LineType.DEBIT ? LineType.CREDIT : LineType.DEBIT,
        amountPaise: l.amountPaise,
        description: `Reversal: ${l.description || "Packing Batch reversal"}`,
      }));

      await tx.transaction.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          date: new Date(),
          reference: `REV-${batch.batchNumber}`,
          description: `Compensating Reversal for Packing Batch ${batch.batchNumber} (${reversalReason})`,
          status: TransactionStatus.POSTED,
          reversalOfId: batch.transaction.id,
          createdBy: reversedBy,
          postedBy: reversedBy,
          postedAt: new Date(),
          lines: { create: reversingLines },
        },
      });
    }

    // 2. Compensating movements: Restore consumed bulk materials
    for (const input of batch.inputs) {
      await tx.inventoryMovement.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          productId: input.bulkProductId,
          locationId: batch.locationId,
          type: MovementType.REVERSAL,
          status: MovementStatus.APPROVED,
          quantity: Math.round(input.actualQuantity), // Positive restores stock
          costPricePaise: input.unitCostPaise,
          packingBatchId: batch.id,
          reference: `REV-${batch.batchNumber}`,
          reason: `Compensating reversal: Restored bulk material (${reversalReason})`,
          createdBy: reversedBy,
        },
      });
    }

    // 3. Compensating movements: Restore consumed packaging components
    for (const pkg of batch.packagingConsumptions) {
      const totalUnits = pkg.actualQuantity + pkg.wastedQuantity;
      await tx.inventoryMovement.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          productId: pkg.packagingProductId,
          locationId: batch.locationId,
          type: MovementType.REVERSAL,
          status: MovementStatus.APPROVED,
          quantity: totalUnits, // Positive restores packaging stock
          costPricePaise: pkg.unitCostPaise,
          packingBatchId: batch.id,
          reference: `REV-${batch.batchNumber}`,
          reason: `Compensating reversal: Restored packaging components (${reversalReason})`,
          createdBy: reversedBy,
        },
      });
    }

    // 4. Compensating movements: Deduct finished goods output
    for (const out of batch.outputs) {
      if (out.acceptedQuantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            productId: out.finishedProductId,
            locationId: batch.locationId,
            type: MovementType.REVERSAL,
            status: MovementStatus.APPROVED,
            quantity: -out.acceptedQuantity, // Negative reduces finished stock
            costPricePaise: out.unitCostPaise,
            packingBatchId: batch.id,
            reference: `REV-${batch.batchNumber}`,
            reason: `Compensating reversal: Deducted finished goods (${reversalReason})`,
            createdBy: reversedBy,
          },
        });
      }
    }

    // 5. Update Batch Status
    const reversedBatch = await tx.packingBatch.update({
      where: { id: batch.id },
      data: {
        status: PackingBatchStatus.REVERSED,
        reversedAt: new Date(),
        reversedBy,
        reversalReason,
      },
      include: {
        inputs: { include: { bulkProduct: true } },
        outputs: { include: { finishedProduct: true } },
        packagingConsumptions: { include: { packagingProduct: true } },
      },
    });

    return reversedBatch;
  });
}
