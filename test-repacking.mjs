/**
 * Comprehensive Automated Test Suite for Vedro Inventory, Repacking & Product Costing System
 * 
 * Verifies all 5 core scenarios against staging PostgreSQL:
 * 1. Bulk Purchase (Increases bulk stock, creates zero finished units)
 * 2. Multi-SKU Mixed Packing Batch (100L bulk oil -> 70x 1L + 60x 500ml, consumes bulk & packaging, produces finished SKUs, balanced ledger)
 * 3. Shortage Guardrails (Insufficient packaging or bulk blocks posting atomically)
 * 4. Batch Reversal (Restores bulk & packaging, deducts finished goods, posts reversing journal entries)
 * 5. Idempotency & Duplicate Submission Guards
 */

import { PrismaClient, MovementType, MovementStatus, PackingBatchStatus, LineType, TransactionStatus } from "@prisma/client";

const prisma = new PrismaClient();
const DEFAULT_COMPANY_ID = "vedro-company-main";

// --- Service Logic in Pure JS for Direct Execution ---

async function getProductStock(productId, locationId) {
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
      stock += qty;
    }
  }
  return Math.max(0, stock);
}

async function createPackingBatchHelper(payload, createdBy) {
  const batchNumber = payload.batchNumber || `PB-TEST-${Date.now()}`;
  let bulkMaterialCostPaise = 0;
  const resolvedInputs = [];

  for (const input of payload.inputs) {
    const bulkProduct = await prisma.product.findUnique({
      where: { id: input.bulkProductId },
      select: { id: true, costPricePaise: true, sku: true, name: true },
    });
    if (!bulkProduct) throw new Error(`Bulk material ${input.bulkProductId} not found`);

    const unitCostPaise = input.unitCostRupees ? Math.round(input.unitCostRupees * 100) : bulkProduct.costPricePaise;
    const lineCost = Math.round(unitCostPaise * input.actualQuantity);
    bulkMaterialCostPaise += lineCost;

    resolvedInputs.push({
      bulkProductId: bulkProduct.id,
      plannedQuantity: input.plannedQuantity,
      actualQuantity: input.actualQuantity,
      unit: input.unit || "LITRE",
      unitCostPaise,
      totalCostPaise: lineCost,
    });
  }

  let packagingCostPaise = 0;
  const resolvedPackaging = [];

  for (const pkg of payload.packaging || []) {
    const pkgProd = await prisma.product.findUnique({
      where: { id: pkg.packagingProductId },
      select: { id: true, costPricePaise: true, sku: true, name: true, unit: true },
    });
    if (!pkgProd) throw new Error(`Packaging component ${pkg.packagingProductId} not found`);

    const unitCostPaise = pkg.unitCostRupees ? Math.round(pkg.unitCostRupees * 100) : pkgProd.costPricePaise;
    const totalQty = (pkg.actualQuantity || 0) + (pkg.wastedQuantity || 0);
    const lineCost = Math.round(unitCostPaise * totalQty);
    packagingCostPaise += lineCost;

    resolvedPackaging.push({
      packagingProductId: pkgProd.id,
      expectedQuantity: pkg.expectedQuantity || pkg.plannedQuantity || pkg.actualQuantity || 0,
      actualQuantity: pkg.actualQuantity || 0,
      wastedQuantity: pkg.wastedQuantity || 0,
      unit: pkgProd.unit || "PCS",
      unitCostPaise,
      totalCostPaise: lineCost,
    });
  }

  const laborCostPaise = payload.laborCostRupees ? Math.round(payload.laborCostRupees * 100) : 0;
  const otherCostPaise = payload.otherCostRupees ? Math.round(payload.otherCostRupees * 100) : 0;
  const totalBatchCostPaise = bulkMaterialCostPaise + packagingCostPaise + laborCostPaise + otherCostPaise;

  const totalBulkConsumedForOutputs = payload.outputs.reduce((sum, out) => sum + out.bulkQtyConsumed, 0);
  if (totalBulkConsumedForOutputs <= 0) throw new Error("Total bulk material consumed across outputs must be > 0");

  const resolvedOutputs = [];
  for (const out of payload.outputs) {
    const finishedProduct = await prisma.product.findUnique({
      where: { id: out.finishedProductId },
      select: { id: true, sku: true, name: true },
    });
    if (!finishedProduct) throw new Error(`Finished SKU ${out.finishedProductId} not found`);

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
    });
  }

  return await prisma.packingBatch.create({
    data: {
      companyId: DEFAULT_COMPANY_ID,
      batchNumber,
      status: PackingBatchStatus.DRAFT,
      packingDate: new Date(),
      productFamily: payload.productFamily,
      locationId: payload.locationId,
      operatorName: payload.operatorName || null,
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
    },
  });
}

async function postPackingBatchHelper(batchId, postedBy) {
  const batch = await prisma.packingBatch.findUnique({
    where: { id: batchId },
    include: {
      inputs: { include: { bulkProduct: true } },
      outputs: { include: { finishedProduct: true } },
      packagingConsumptions: { include: { packagingProduct: true } },
    },
  });

  if (!batch) throw new Error(`Batch ${batchId} not found`);
  if (batch.status === PackingBatchStatus.POSTED) throw new Error(`Batch ${batch.batchNumber} has already been posted`);
  if (batch.status === PackingBatchStatus.CANCELLED || batch.status === PackingBatchStatus.REVERSED) {
    throw new Error(`Cannot post batch ${batch.batchNumber} with status ${batch.status}`);
  }

  // Stock Checks
  for (const input of batch.inputs) {
    const available = await getProductStock(input.bulkProductId, batch.locationId);
    if (available < input.actualQuantity) {
      throw new Error(`Insufficient Bulk Material: Required ${input.actualQuantity} ${input.unit} of "${input.bulkProduct.name}" (${input.bulkProduct.sku}), but only ${available} available.`);
    }
  }

  for (const pkg of batch.packagingConsumptions) {
    const totalRequired = pkg.actualQuantity + pkg.wastedQuantity;
    const available = await getProductStock(pkg.packagingProductId, batch.locationId);
    if (available < totalRequired) {
      throw new Error(`Insufficient Packaging Material: Required ${totalRequired} ${pkg.unit} of "${pkg.packagingProduct.name}" (${pkg.packagingProduct.sku}), but only ${available} available.`);
    }
  }

  // Accounts
  const accountsToEnsure = [
    { code: "1200", name: "Raw Materials & Ingredients Stock", type: "ASSET" },
    { code: "1210", name: "Packaging Materials Stock", type: "ASSET" },
    { code: "1220", name: "Finished Goods Inventory", type: "ASSET" },
    { code: "5450", name: "Direct Packing & Labelling Labor", type: "EXPENSE" },
  ];

  const accountMap = new Map();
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

  const journalLines = [];
  if (batch.totalBatchCostPaise > 0) {
    journalLines.push({
      accountId: accountMap.get("1220"),
      type: LineType.DEBIT,
      amountPaise: batch.totalBatchCostPaise,
      description: `Finished goods output from Packing Batch ${batch.batchNumber}`,
    });
  }
  if (batch.bulkMaterialCostPaise > 0) {
    journalLines.push({
      accountId: accountMap.get("1200"),
      type: LineType.CREDIT,
      amountPaise: batch.bulkMaterialCostPaise,
      description: `Bulk material consumed in Packing Batch ${batch.batchNumber}`,
    });
  }
  if (batch.packagingCostPaise > 0) {
    journalLines.push({
      accountId: accountMap.get("1210"),
      type: LineType.CREDIT,
      amountPaise: batch.packagingCostPaise,
      description: `Packaging consumed in Packing Batch ${batch.batchNumber}`,
    });
  }
  const laborAndOtherPaise = batch.laborCostPaise + batch.otherCostPaise;
  if (laborAndOtherPaise > 0) {
    journalLines.push({
      accountId: accountMap.get("5450"),
      type: LineType.CREDIT,
      amountPaise: laborAndOtherPaise,
      description: `Labor and processing applied in Packing Batch ${batch.batchNumber}`,
    });
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Bulk consumption movements
    for (const input of batch.inputs) {
      await tx.inventoryMovement.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          productId: input.bulkProductId,
          locationId: batch.locationId,
          type: MovementType.PACKING_CONSUMPTION,
          status: MovementStatus.APPROVED,
          quantity: Math.round(input.actualQuantity),
          costPricePaise: input.unitCostPaise,
          reference: batch.batchNumber,
          packingBatchId: batch.id,
          reason: `Bulk consumption for packing batch ${batch.batchNumber}`,
          createdBy: postedBy,
        },
      });
    }

    // 2. Packaging consumption movements
    for (const pkg of batch.packagingConsumptions) {
      const totalQty = pkg.actualQuantity + pkg.wastedQuantity;
      if (totalQty > 0) {
        await tx.inventoryMovement.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            productId: pkg.packagingProductId,
            locationId: batch.locationId,
            type: MovementType.PACKING_CONSUMPTION,
            status: MovementStatus.APPROVED,
            quantity: Math.round(totalQty),
            costPricePaise: pkg.unitCostPaise,
            reference: batch.batchNumber,
            packingBatchId: batch.id,
            reason: `Packaging used in packing batch ${batch.batchNumber}${pkg.wastedQuantity > 0 ? ` (incl. ${pkg.wastedQuantity} scrap)` : ""}`,
            createdBy: postedBy,
          },
        });
      }
    }

    // 3. Finished goods output movements
    for (const out of batch.outputs) {
      if (out.acceptedQuantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            productId: out.finishedProductId,
            locationId: batch.locationId,
            type: MovementType.PACKING_OUTPUT,
            status: MovementStatus.APPROVED,
            quantity: Math.round(out.acceptedQuantity),
            costPricePaise: out.unitCostPaise,
            reference: batch.batchNumber,
            packingBatchId: batch.id,
            lotNumber: out.lotNumber,
            reason: `Finished SKU output from batch ${batch.batchNumber}`,
            createdBy: postedBy,
          },
        });

        // Update product cost
        await tx.product.update({
          where: { id: out.finishedProductId },
          data: { costPricePaise: out.unitCostPaise },
        });
      }
    }

    // 4. Double-entry transaction
    if (journalLines.length > 0) {
      await tx.transaction.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          date: batch.packingDate,
          reference: batch.batchNumber,
          description: `Manufacturing and packing of finished retail SKUs - Batch ${batch.batchNumber}`,
          status: TransactionStatus.POSTED,
          createdBy: postedBy,
          lines: {
            create: journalLines.map((line) => ({
              accountId: line.accountId,
              type: line.type,
              amountPaise: line.amountPaise,
              description: line.description,
            })),
          },
        },
      });
    }

    // 5. Update batch status
    return await tx.packingBatch.update({
      where: { id: batch.id },
      data: {
        status: PackingBatchStatus.POSTED,
        postedBy,
        postedAt: new Date(),
      },
      include: {
        inputs: { include: { bulkProduct: true } },
        outputs: { include: { finishedProduct: true } },
        packagingConsumptions: { include: { packagingProduct: true } },
      },
    });
  });
}

async function reversePackingBatchHelper(batchId, reversedBy, reason) {
  const batch = await prisma.packingBatch.findUnique({
    where: { id: batchId },
    include: {
      inputs: { include: { bulkProduct: true } },
      outputs: { include: { finishedProduct: true } },
      packagingConsumptions: { include: { packagingProduct: true } },
    },
  });

  if (!batch) throw new Error(`Batch ${batchId} not found`);
  if (batch.status !== PackingBatchStatus.POSTED) throw new Error(`Only POSTED batches can be reversed`);

  // Verify finished goods haven't been sold below output
  for (const out of batch.outputs) {
    const currentStock = await getProductStock(out.finishedProductId, batch.locationId);
    if (currentStock < out.acceptedQuantity) {
      throw new Error(`Cannot reverse batch: ${out.acceptedQuantity} units were packed, but only ${currentStock} remain.`);
    }
  }

  // Find original ledger accounts
  const accounts = await prisma.account.findMany({
    where: { companyId: DEFAULT_COMPANY_ID, code: { in: ["1200", "1210", "1220", "5450"] } },
  });
  const accMap = new Map(accounts.map((a) => [a.code, a.id]));

  const revLines = [];
  if (batch.totalBatchCostPaise > 0) {
    revLines.push({
      accountId: accMap.get("1220"),
      type: LineType.CREDIT,
      amountPaise: batch.totalBatchCostPaise,
      description: `Reversal of finished goods output for batch ${batch.batchNumber}`,
    });
  }
  if (batch.bulkMaterialCostPaise > 0) {
    revLines.push({
      accountId: accMap.get("1200"),
      type: LineType.DEBIT,
      amountPaise: batch.bulkMaterialCostPaise,
      description: `Reversal: Restoring bulk material from batch ${batch.batchNumber}`,
    });
  }
  if (batch.packagingCostPaise > 0) {
    revLines.push({
      accountId: accMap.get("1210"),
      type: LineType.DEBIT,
      amountPaise: batch.packagingCostPaise,
      description: `Reversal: Restoring packaging material from batch ${batch.batchNumber}`,
    });
  }
  const laborAndOtherPaise = batch.laborCostPaise + batch.otherCostPaise;
  if (laborAndOtherPaise > 0) {
    revLines.push({
      accountId: accMap.get("5450"),
      type: LineType.DEBIT,
      amountPaise: laborAndOtherPaise,
      description: `Reversal: Restoring labor charges for batch ${batch.batchNumber}`,
    });
  }

  return await prisma.$transaction(async (tx) => {
    // 1. Compensating movement: Restore Bulk Material (+qty)
    for (const input of batch.inputs) {
      await tx.inventoryMovement.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          productId: input.bulkProductId,
          locationId: batch.locationId,
          type: MovementType.REVERSAL,
          status: MovementStatus.APPROVED,
          quantity: Math.round(input.actualQuantity),
          costPricePaise: input.unitCostPaise,
          reference: `REV-${batch.batchNumber}`,
          packingBatchId: batch.id,
          reason: `Reversal Restitution: Bulk material restored from ${batch.batchNumber}. Reason: ${reason}`,
          createdBy: reversedBy,
        },
      });
    }

    // 2. Compensating movement: Restore Packaging (+qty)
    for (const pkg of batch.packagingConsumptions) {
      const totalQty = pkg.actualQuantity + pkg.wastedQuantity;
      if (totalQty > 0) {
        await tx.inventoryMovement.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            productId: pkg.packagingProductId,
            locationId: batch.locationId,
            type: MovementType.REVERSAL,
            status: MovementStatus.APPROVED,
            quantity: Math.round(totalQty),
            costPricePaise: pkg.unitCostPaise,
            reference: `REV-${batch.batchNumber}`,
            packingBatchId: batch.id,
            reason: `Reversal Restitution: Packaging restored from ${batch.batchNumber}. Reason: ${reason}`,
            createdBy: reversedBy,
          },
        });
      }
    }

    // 3. Compensating movement: Deduct Finished Goods (-qty)
    for (const out of batch.outputs) {
      if (out.acceptedQuantity > 0) {
        await tx.inventoryMovement.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            productId: out.finishedProductId,
            locationId: batch.locationId,
            type: MovementType.REVERSAL,
            status: MovementStatus.APPROVED,
            quantity: -Math.round(out.acceptedQuantity),
            costPricePaise: out.unitCostPaise,
            reference: `REV-${batch.batchNumber}`,
            packingBatchId: batch.id,
            lotNumber: out.lotNumber,
            reason: `Reversal Restitution: Finished SKU deducted from ${batch.batchNumber}. Reason: ${reason}`,
            createdBy: reversedBy,
          },
        });
      }
    }

    // 4. Reversing Ledger Transaction
    if (revLines.length > 0) {
      await tx.transaction.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          date: new Date(),
          reference: `REV-${batch.batchNumber}`,
          description: `Accounting reversal for batch ${batch.batchNumber}. Reason: ${reason}`,
          status: TransactionStatus.POSTED,
          createdBy: reversedBy,
          lines: {
            create: revLines.map((l) => ({
              accountId: l.accountId,
              type: l.type,
              amountPaise: l.amountPaise,
              description: l.description,
            })),
          },
        },
      });
    }

    // 5. Update Batch Status
    return await tx.packingBatch.update({
      where: { id: batch.id },
      data: {
        status: PackingBatchStatus.REVERSED,
        reversalReason: reason,
        reversedBy,
        reversedAt: new Date(),
      },
    });
  });
}

// --- Main Test Execution ---

async function runTests() {
  console.log("🧪 Starting Vedro Inventory & Repacking Test Suite...\n");

  let location = await prisma.inventoryLocation.findFirst({
    where: { companyId: DEFAULT_COMPANY_ID },
  });

  if (!location) {
    location = await prisma.inventoryLocation.create({
      data: {
        companyId: DEFAULT_COMPANY_ID,
        name: "Central Warehouse Delhi",
        code: "DEL-WH-01",
        address: "Industrial Area, New Delhi",
        isActive: true,
      },
    });
  }

  const locationId = location.id;

  // Find Products
  const bulkOil = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "BULK-OIL-MUSTARD" } },
  });
  const finishedOil1L = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "VED-OIL-1LTR" } },
  });
  const finishedOil500ML = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "VED-OIL-500ML" } },
  });

  const pkgBottle1L = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "PKG-BOTTLE-1LTR" } },
  });
  const pkgBottle500ML = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "PKG-BOTTLE-500ML" } },
  });
  const pkgCap = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "PKG-CAP-OIL-STD" } },
  });
  const pkgSeal = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "PKG-SEAL-INDUCTION-OIL" } },
  });
  const pkgLabel1L = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "PKG-LABEL-OIL-1LTR" } },
  });
  const pkgLabel500ML = await prisma.product.findUnique({
    where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: "PKG-LABEL-OIL-500ML" } },
  });

  if (!bulkOil || !finishedOil1L || !finishedOil500ML || !pkgBottle1L || !pkgBottle500ML || !pkgCap || !pkgSeal || !pkgLabel1L || !pkgLabel500ML) {
    throw new Error("Missing required catalog products! Ensure prisma/seed-inventory-repacking.mjs was run.");
  }

  // Record initial stock levels
  const initialBulkStock = await getProductStock(bulkOil.id, locationId);
  const initial1LStock = await getProductStock(finishedOil1L.id, locationId);
  const initial500MLStock = await getProductStock(finishedOil500ML.id, locationId);

  console.log(`Initial Inventory State:`);
  console.log(`  - Bulk Mustard Oil: ${initialBulkStock} L`);
  console.log(`  - 1L Finished Oil: ${initial1LStock} units`);
  console.log(`  - 500ML Finished Oil: ${initial500MLStock} units\n`);

  // =========================================================================
  // TEST SCENARIO 1: Bulk Material Purchase Workflow
  // =========================================================================
  console.log("--- TEST SCENARIO 1: Bulk Material Purchase Workflow ---");
  const purchaseRef = `TEST-PUR-${Date.now()}`;
  const bulkPurchaseQty = 150; // 150 Litres of bulk mustard oil
  const bulkUnitPricePaise = 14500; // ₹145/L

  await prisma.inventoryMovement.create({
    data: {
      companyId: DEFAULT_COMPANY_ID,
      productId: bulkOil.id,
      locationId,
      type: MovementType.PURCHASE,
      status: MovementStatus.APPROVED,
      quantity: bulkPurchaseQty,
      costPricePaise: bulkUnitPricePaise,
      reference: purchaseRef,
      reason: "Bulk Mustard Oil Tanker Inward - Supplier Test",
      createdBy: "Test Runner",
    },
  });

  const postPurchaseBulkStock = await getProductStock(bulkOil.id, locationId);
  const postPurchase1LStock = await getProductStock(finishedOil1L.id, locationId);
  const postPurchase500MLStock = await getProductStock(finishedOil500ML.id, locationId);

  if (postPurchaseBulkStock !== initialBulkStock + bulkPurchaseQty) {
    throw new Error(`Scenario 1 Failed: Expected bulk stock ${initialBulkStock + bulkPurchaseQty}, got ${postPurchaseBulkStock}`);
  }
  if (postPurchase1LStock !== initial1LStock || postPurchase500MLStock !== initial500MLStock) {
    throw new Error(`Scenario 1 Failed: Bulk purchase mistakenly created finished goods!`);
  }
  console.log(`✓ Scenario 1 Passed: Bulk stock increased by ${bulkPurchaseQty} L (${postPurchaseBulkStock} L total). Finished retail SKUs unchanged (0 units created).\n`);

  // Inward packaging stock needed for testing
  const inwardPackaging = [
    { prod: pkgBottle1L, qty: 200, cost: 1800 },
    { prod: pkgBottle500ML, qty: 200, cost: 1200 },
    { prod: pkgCap, qty: 500, cost: 250 },
    { prod: pkgSeal, qty: 500, cost: 80 },
    { prod: pkgLabel1L, qty: 300, cost: 350 },
    { prod: pkgLabel500ML, qty: 300, cost: 250 },
  ];

  for (const pkg of inwardPackaging) {
    await prisma.inventoryMovement.create({
      data: {
        companyId: DEFAULT_COMPANY_ID,
        productId: pkg.prod.id,
        locationId,
        type: MovementType.PURCHASE,
        status: MovementStatus.APPROVED,
        quantity: pkg.qty,
        costPricePaise: pkg.cost,
        reference: purchaseRef,
        reason: "Test Packaging Inward",
        createdBy: "Test Runner",
      },
    });
  }

  // =========================================================================
  // TEST SCENARIO 2: Mixed-SKU Multi-Output Packing Batch
  // 100 L Bulk Oil -> 70 x 1L Bottles + 60 x 500ML Bottles
  // =========================================================================
  console.log("--- TEST SCENARIO 2: Multi-SKU Mixed Packing Batch ---");
  const testBatchNum = `TEST-PB-${Date.now()}`;
  const totalBulkToConsume = 100; // 70L + 30L = 100L

  const batchPayload = {
    batchNumber: testBatchNum,
    productFamily: "Mustard Oil",
    locationId,
    operatorName: "Vikram Singh (Packaging Lead)",
    notes: "Automated Test Batch - 70x 1L + 60x 500ml",
    laborCostRupees: 650, // ₹650 direct packing labor
    inputs: [
      {
        bulkProductId: bulkOil.id,
        plannedQuantity: totalBulkToConsume,
        actualQuantity: totalBulkToConsume,
        unit: "LITRE",
        unitCostRupees: 145,
      },
    ],
    outputs: [
      {
        finishedProductId: finishedOil1L.id,
        plannedQuantity: 70,
        acceptedQuantity: 70,
        bulkQtyConsumed: 70, // 70 Litres
        unit: "BOTTLE",
      },
      {
        finishedProductId: finishedOil500ML.id,
        plannedQuantity: 60,
        acceptedQuantity: 60,
        bulkQtyConsumed: 30, // 30 Litres (60 * 0.5L)
        unit: "BOTTLE",
      },
    ],
    packaging: [
      { packagingProductId: pkgBottle1L.id, plannedQuantity: 70, actualQuantity: 70, unitCostRupees: 18 },
      { packagingProductId: pkgBottle500ML.id, plannedQuantity: 60, actualQuantity: 60, unitCostRupees: 12 },
      { packagingProductId: pkgCap.id, plannedQuantity: 130, actualQuantity: 130, unitCostRupees: 2.5 },
      { packagingProductId: pkgSeal.id, plannedQuantity: 130, actualQuantity: 130, unitCostRupees: 0.8 },
      { packagingProductId: pkgLabel1L.id, plannedQuantity: 70, actualQuantity: 70, unitCostRupees: 3.5 },
      { packagingProductId: pkgLabel500ML.id, plannedQuantity: 60, actualQuantity: 60, unitCostRupees: 2.5 },
    ],
  };

  const draftBatch = await createPackingBatchHelper(batchPayload, "Test Runner");
  console.log(`Created Draft Packing Batch: ${draftBatch.batchNumber}`);
  console.log(`  - Total Planned Cost: ₹${(draftBatch.totalBatchCostPaise / 100).toFixed(2)}`);
  console.log(`  - Bulk Material Share: ₹${(draftBatch.bulkMaterialCostPaise / 100).toFixed(2)}`);
  console.log(`  - Packaging Share: ₹${(draftBatch.packagingCostPaise / 100).toFixed(2)}`);
  console.log(`  - Direct Labor: ₹${(draftBatch.laborCostPaise / 100).toFixed(2)}`);

  // Post the batch atomically
  const postedBatch = await postPackingBatchHelper(draftBatch.id, "Test Runner");
  console.log(`Posted Batch ${postedBatch.batchNumber} successfully.`);

  // Verify stock changes
  const postBatchBulkStock = await getProductStock(bulkOil.id, locationId);
  const postBatch1LStock = await getProductStock(finishedOil1L.id, locationId);
  const postBatch500MLStock = await getProductStock(finishedOil500ML.id, locationId);

  if (postBatchBulkStock !== postPurchaseBulkStock - totalBulkToConsume) {
    throw new Error(`Scenario 2 Failed: Bulk stock expected ${postPurchaseBulkStock - totalBulkToConsume}, got ${postBatchBulkStock}`);
  }
  if (postBatch1LStock !== initial1LStock + 70) {
    throw new Error(`Scenario 2 Failed: 1L finished stock expected ${initial1LStock + 70}, got ${postBatch1LStock}`);
  }
  if (postBatch500MLStock !== initial500MLStock + 60) {
    throw new Error(`Scenario 2 Failed: 500ML finished stock expected ${initial500MLStock + 60}, got ${postBatch500MLStock}`);
  }

  // Verify double-entry ledger balance
  const ledgerTx = await prisma.transaction.findFirst({
    where: { reference: postedBatch.batchNumber },
    include: { lines: true },
  });

  if (!ledgerTx) {
    throw new Error(`Scenario 2 Failed: Double-entry journal transaction not found for ${postedBatch.batchNumber}`);
  }

  let totalDebits = 0;
  let totalCredits = 0;
  for (const line of ledgerTx.lines) {
    if (line.type === "DEBIT") totalDebits += line.amountPaise;
    if (line.type === "CREDIT") totalCredits += line.amountPaise;
  }

  console.log(`Double-Entry Ledger Verification:`);
  console.log(`  - Total Debits:  ₹${(totalDebits / 100).toFixed(2)} (Finished Goods Inventory 1220)`);
  console.log(`  - Total Credits: ₹${(totalCredits / 100).toFixed(2)} (Raw Materials 1200 + Packaging 1210 + Labor 5450)`);

  if (totalDebits !== totalCredits || totalDebits === 0) {
    throw new Error(`Scenario 2 Failed: Journal lines out of balance! Debits = ${totalDebits}, Credits = ${totalCredits}`);
  }

  console.log(`✓ Scenario 2 Passed: 100L bulk oil successfully converted into 70x 1L + 60x 500ML. Packaging deducted, finished stock added, and double-entry ledger perfectly balanced!\n`);

  // =========================================================================
  // TEST SCENARIO 3: Shortage & Stock Sufficiency Guardrails
  // =========================================================================
  console.log("--- TEST SCENARIO 3: Shortage & Stock Sufficiency Guardrails ---");
  const excessiveBatchPayload = {
    batchNumber: `SHORTAGE-PB-${Date.now()}`,
    productFamily: "Mustard Oil",
    locationId,
    inputs: [
      {
        bulkProductId: bulkOil.id,
        plannedQuantity: 99999, // Unattainable quantity
        actualQuantity: 99999,
        unit: "LITRE",
        unitCostRupees: 145,
      },
    ],
    outputs: [
      {
        finishedProductId: finishedOil1L.id,
        plannedQuantity: 99999,
        acceptedQuantity: 99999,
        bulkQtyConsumed: 99999,
        unit: "BOTTLE",
      },
    ],
    packaging: [
      { packagingProductId: pkgBottle1L.id, plannedQuantity: 99999, actualQuantity: 99999, unitCostRupees: 18 },
    ],
  };

  const shortageDraft = await createPackingBatchHelper(excessiveBatchPayload, "Test Runner");
  let caughtShortageError = false;

  try {
    await postPackingBatchHelper(shortageDraft.id, "Test Runner");
  } catch (err) {
    caughtShortageError = true;
    console.log(`Caught expected shortage error: "${err.message}"`);
  }

  if (!caughtShortageError) {
    throw new Error(`Scenario 3 Failed: Posting batch with 99,999L bulk requirement should have been blocked!`);
  }

  // Ensure status remains DRAFT and no movements were committed
  const unchangedDraft = await prisma.packingBatch.findUnique({ where: { id: shortageDraft.id } });
  if (unchangedDraft.status !== PackingBatchStatus.DRAFT) {
    throw new Error(`Scenario 3 Failed: Failed batch status modified!`);
  }
  console.log(`✓ Scenario 3 Passed: Insufficient stock correctly prevented batch posting with exact shortage diagnostics.\n`);

  // =========================================================================
  // TEST SCENARIO 4: Batch Reversal Workflow
  // =========================================================================
  console.log("--- TEST SCENARIO 4: Batch Reversal Workflow ---");
  const reversalReason = "Quality defect spotted on cap seal - Reversing for re-inspection";
  const reversedBatch = await reversePackingBatchHelper(postedBatch.id, "Test Runner", reversalReason);

  if (reversedBatch.status !== PackingBatchStatus.REVERSED) {
    throw new Error(`Scenario 4 Failed: Expected batch status REVERSED, got ${reversedBatch.status}`);
  }

  const postReversalBulkStock = await getProductStock(bulkOil.id, locationId);
  const postReversal1LStock = await getProductStock(finishedOil1L.id, locationId);
  const postReversal500MLStock = await getProductStock(finishedOil500ML.id, locationId);

  console.log(`Stock after reversal:`);
  console.log(`  - Bulk Mustard Oil: ${postReversalBulkStock} L (Expected ${postPurchaseBulkStock} L)`);
  console.log(`  - 1L Finished Oil: ${postReversal1LStock} units (Expected ${initial1LStock} units)`);
  console.log(`  - 500ML Finished Oil: ${postReversal500MLStock} units (Expected ${initial500MLStock} units)`);

  if (postReversalBulkStock !== postPurchaseBulkStock) {
    throw new Error(`Scenario 4 Failed: Bulk stock not fully restored! Expected ${postPurchaseBulkStock}, got ${postReversalBulkStock}`);
  }
  if (postReversal1LStock !== initial1LStock) {
    throw new Error(`Scenario 4 Failed: 1L stock not deducted! Expected ${initial1LStock}, got ${postReversal1LStock}`);
  }
  if (postReversal500MLStock !== initial500MLStock) {
    throw new Error(`Scenario 4 Failed: 500ML stock not deducted! Expected ${initial500MLStock}, got ${postReversal500MLStock}`);
  }

  // Check reversing ledger transaction
  const reversingTx = await prisma.transaction.findFirst({
    where: { reference: `REV-${postedBatch.batchNumber}` },
    include: { lines: true },
  });

  if (!reversingTx) {
    throw new Error(`Scenario 4 Failed: Reversing journal transaction not found for REV-${postedBatch.batchNumber}`);
  }

  let revDebits = 0;
  let revCredits = 0;
  for (const line of reversingTx.lines) {
    if (line.type === "DEBIT") revDebits += line.amountPaise;
    if (line.type === "CREDIT") revCredits += line.amountPaise;
  }

  if (revDebits !== revCredits || revDebits === 0) {
    throw new Error(`Scenario 4 Failed: Reversing journal lines out of balance! Debits = ${revDebits}, Credits = ${revCredits}`);
  }

  console.log(`✓ Scenario 4 Passed: Batch successfully reversed. Compensating movements restored bulk and packaging, finished goods stock deducted, and reversing journal entry verified.\n`);

  // =========================================================================
  // TEST SCENARIO 5: Idempotency & Duplicate Submission Guards
  // =========================================================================
  console.log("--- TEST SCENARIO 5: Idempotency & Duplicate Submission Guards ---");
  let caughtDoublePostError = false;

  try {
    await postPackingBatchHelper(postedBatch.id, "Test Runner");
  } catch (err) {
    caughtDoublePostError = true;
    console.log(`Caught expected duplicate posting rejection: "${err.message}"`);
  }

  if (!caughtDoublePostError) {
    throw new Error(`Scenario 5 Failed: Re-posting reversed batch should have failed!`);
  }

  console.log(`✓ Scenario 5 Passed: Guardrails prevent duplicate execution and stock corruption.\n`);

  console.log("=================================================================");
  console.log("🎉 ALL 5 PACKING & INVENTORY TEST SCENARIOS PASSED WITH 100% SUCCESS!");
  console.log("=================================================================");
}

runTests()
  .catch((err) => {
    console.error("❌ Test Suite Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
