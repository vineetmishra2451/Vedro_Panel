import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEFAULT_COMPANY_ID = "vedro-company-main";

export const BULK_MATERIALS = [
  {
    sku: "BULK-OIL-MUSTARD",
    name: "Raw Cold-Pressed Mustard Oil (Bulk)",
    unit: "L",
    itemType: "BULK_MATERIAL",
    costPricePaise: 13500, // ₹135/L base bulk purchase price
    sellingPricePaise: 0,
    density: 0.91,
    reorderLevel: 200,
    description: "First-press filtered kachi ghani mustard oil stored in 200L food-grade barrels",
  },
  {
    sku: "BULK-GHEE-COW",
    name: "Pure A2 Desi Cow Bilona Ghee (Bulk)",
    unit: "L",
    itemType: "BULK_MATERIAL",
    costPricePaise: 95000, // ₹950/L base bulk purchase price
    sellingPricePaise: 0,
    density: 0.905,
    reorderLevel: 50,
    description: "Traditional bilona curd-churned Vedic A2 cow ghee stored in food-grade vats",
  },
  {
    sku: "BULK-JAGGERY-ORGANIC",
    name: "Natural Chemical-Free Jaggery (Bulk)",
    unit: "KG",
    itemType: "BULK_MATERIAL",
    costPricePaise: 4200, // ₹42/kg base bulk purchase price
    sellingPricePaise: 0,
    density: 1.0,
    reorderLevel: 100,
    description: "Clarified sugarcane juice solidified jaggery blocks in bulk sacks",
  },
];

export const PACKAGING_MATERIALS = [
  // Bottles & Containers
  { sku: "PKG-BOTTLE-300ML", name: "PET Round Bottle 300ml (Food Grade)", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 800, reorderLevel: 200 },
  { sku: "PKG-BOTTLE-500ML", name: "PET Square Bottle 500ml (Food Grade)", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 1200, reorderLevel: 300 },
  { sku: "PKG-BOTTLE-1LTR", name: "PET Heavy-Duty Bottle 1 Litre", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 1800, reorderLevel: 500 },
  { sku: "PKG-CAN-2LTR", name: "HDPE Yellow Jerry Can 2 Litre", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 3500, reorderLevel: 100 },
  { sku: "PKG-TIN-5LTR", name: "Square Metal Can / Tin 5 Litre", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 8500, reorderLevel: 50 },
  { sku: "PKG-JAR-250ML", name: "Wide-Mouth Glass Jar 250ml", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 1800, reorderLevel: 150 },
  { sku: "PKG-JAR-500ML", name: "Wide-Mouth Glass Jar 500ml", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 2500, reorderLevel: 200 },
  { sku: "PKG-JAR-1LTR", name: "Wide-Mouth Glass Jar 1 Litre", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 3800, reorderLevel: 100 },
  { sku: "PKG-POUCH-500GM", name: "Kraft Stand-Up Zipper Pouch 500g", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 500, reorderLevel: 300 },
  { sku: "PKG-POUCH-1KG", name: "Kraft Stand-Up Zipper Pouch 1kg", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 800, reorderLevel: 300 },

  // Caps & Closures
  { sku: "PKG-CAP-OIL-STD", name: "Flip-Top Pourer Cap 28mm (Mustard Yellow)", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 250, reorderLevel: 1000 },
  { sku: "PKG-CAP-CAN-2LTR", name: "Tamper-Evident Screw Cap for 2L Can", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 400, reorderLevel: 200 },
  { sku: "PKG-CAP-TIN-5LTR", name: "Retractable Pull-Out Spout for 5L Tin", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 600, reorderLevel: 100 },
  { sku: "PKG-CAP-GHEE-JAR", name: "Gold Metal Lug Cap 63mm (Lined)", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 350, reorderLevel: 500 },

  // Seals
  { sku: "PKG-SEAL-INDUCTION-OIL", name: "Induction Heat Seal Foil 28mm", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 100, reorderLevel: 1000 },
  { sku: "PKG-SEAL-GHEE-FOIL", name: "Safety Seal Foil Membrane 63mm", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 120, reorderLevel: 500 },

  // Labels
  { sku: "PKG-LABEL-OIL-300ML", name: "Vedro Mustard Oil 300ml Front/Back Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 150, reorderLevel: 500 },
  { sku: "PKG-LABEL-OIL-500ML", name: "Vedro Mustard Oil 500ml Front/Back Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 200, reorderLevel: 500 },
  { sku: "PKG-LABEL-OIL-1LTR", name: "Vedro Mustard Oil 1L Front/Back Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 250, reorderLevel: 1000 },
  { sku: "PKG-LABEL-OIL-2LTR", name: "Vedro Mustard Oil 2L Can Vinyl Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 350, reorderLevel: 200 },
  { sku: "PKG-LABEL-OIL-5LTR", name: "Vedro Mustard Oil 5L Tin Metallic Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 600, reorderLevel: 100 },
  { sku: "PKG-LABEL-GHEE-250ML", name: "Vedro A2 Cow Ghee 250ml Premium Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 250, reorderLevel: 300 },
  { sku: "PKG-LABEL-GHEE-500ML", name: "Vedro A2 Cow Ghee 500ml Premium Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 300, reorderLevel: 500 },
  { sku: "PKG-LABEL-GHEE-1LTR", name: "Vedro A2 Cow Ghee 1L Premium Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 400, reorderLevel: 200 },
  { sku: "PKG-LABEL-JAG-500GM", name: "Vedro Organic Jaggery 500g Kraft Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 150, reorderLevel: 500 },
  { sku: "PKG-LABEL-JAG-1KG", name: "Vedro Organic Jaggery 1kg Kraft Label", unit: "PCS", itemType: "PACKAGING_MATERIAL", costPricePaise: 200, reorderLevel: 500 },
];

export const DEFAULT_BOM_DEFINITIONS = [
  // 1. Mustard Oil 1 Litre
  {
    finishedSku: "VED-OIL-1LTR",
    bomName: "Standard Packing BOM - Mustard Oil 1L Bottle",
    lines: [
      { componentSku: "BULK-OIL-MUSTARD", quantity: 1.0, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-BOTTLE-1LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-OIL-STD", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-SEAL-INDUCTION-OIL", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-OIL-1LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 2. Mustard Oil 500ml
  {
    finishedSku: "VED-OIL-500ML",
    bomName: "Standard Packing BOM - Mustard Oil 500ml Bottle",
    lines: [
      { componentSku: "BULK-OIL-MUSTARD", quantity: 0.5, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-BOTTLE-500ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-OIL-STD", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-SEAL-INDUCTION-OIL", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-OIL-500ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 3. Mustard Oil 300ml
  {
    finishedSku: "VED-OIL-300ML",
    bomName: "Standard Packing BOM - Mustard Oil 300ml Bottle",
    lines: [
      { componentSku: "BULK-OIL-MUSTARD", quantity: 0.3, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-BOTTLE-300ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-OIL-STD", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-SEAL-INDUCTION-OIL", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-OIL-300ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 4. Mustard Oil 2 Litre Can
  {
    finishedSku: "VED-OIL-2LTR",
    bomName: "Standard Packing BOM - Mustard Oil 2L Can",
    lines: [
      { componentSku: "BULK-OIL-MUSTARD", quantity: 2.0, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-CAN-2LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-CAN-2LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-OIL-2LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 5. Mustard Oil 5 Litre Tin
  {
    finishedSku: "VED-OIL-5LTR",
    bomName: "Standard Packing BOM - Mustard Oil 5L Tin",
    lines: [
      { componentSku: "BULK-OIL-MUSTARD", quantity: 5.0, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-TIN-5LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-TIN-5LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-OIL-5LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 6. A2 Cow Ghee 1 Litre Jar
  {
    finishedSku: "VED-GHEE-1LTR",
    bomName: "Standard Packing BOM - A2 Cow Ghee 1L Glass Jar",
    lines: [
      { componentSku: "BULK-GHEE-COW", quantity: 1.0, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-JAR-1LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-GHEE-JAR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-SEAL-GHEE-FOIL", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-GHEE-1LTR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 7. A2 Cow Ghee 500ml Jar
  {
    finishedSku: "VED-GHEE-500ML",
    bomName: "Standard Packing BOM - A2 Cow Ghee 500ml Glass Jar",
    lines: [
      { componentSku: "BULK-GHEE-COW", quantity: 0.5, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-JAR-500ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-GHEE-JAR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-SEAL-GHEE-FOIL", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-GHEE-500ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 8. A2 Cow Ghee 250ml Jar
  {
    finishedSku: "VED-GHEE-250ML",
    bomName: "Standard Packing BOM - A2 Cow Ghee 250ml Glass Jar",
    lines: [
      { componentSku: "BULK-GHEE-COW", quantity: 0.25, unit: "L", isBulkMaterial: true },
      { componentSku: "PKG-JAR-250ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-CAP-GHEE-JAR", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-SEAL-GHEE-FOIL", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-GHEE-250ML", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 9. Jaggery 1kg Pouch
  {
    finishedSku: "VED-JAG-1KG",
    bomName: "Standard Packing BOM - Organic Jaggery 1kg Pouch",
    lines: [
      { componentSku: "BULK-JAGGERY-ORGANIC", quantity: 1.0, unit: "KG", isBulkMaterial: true },
      { componentSku: "PKG-POUCH-1KG", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-JAG-1KG", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
  // 10. Jaggery 500g Pouch
  {
    finishedSku: "VED-JAG-500GM",
    bomName: "Standard Packing BOM - Organic Jaggery 500g Pouch",
    lines: [
      { componentSku: "BULK-JAGGERY-ORGANIC", quantity: 0.5, unit: "KG", isBulkMaterial: true },
      { componentSku: "PKG-POUCH-500GM", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
      { componentSku: "PKG-LABEL-JAG-500GM", quantity: 1.0, unit: "PCS", isBulkMaterial: false },
    ],
  },
];

async function seed() {
  console.log("🌱 Seeding Inventory Repacking Architecture (Bulk, Packaging & BOMs)...");

  // 1. Ensure Company exists
  await prisma.company.upsert({
    where: { id: DEFAULT_COMPANY_ID },
    update: {},
    create: { id: DEFAULT_COMPANY_ID, name: "Vedro Food Products" },
  });

  // 2. Ensure existing Finished Goods retain FINISHED_GOOD itemType
  await prisma.product.updateMany({
    where: { companyId: DEFAULT_COMPANY_ID, itemType: { not: "FINISHED_GOOD" } },
    data: { itemType: "FINISHED_GOOD" },
  });
  console.log("  ✓ Verified existing finished goods retain FINISHED_GOOD classification");

  // 3. Upsert Bulk Materials
  for (const b of BULK_MATERIALS) {
    await prisma.product.upsert({
      where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: b.sku } },
      update: {
        name: b.name,
        unit: b.unit,
        itemType: b.itemType,
        costPricePaise: b.costPricePaise,
        density: b.density,
        reorderLevel: b.reorderLevel,
      },
      create: {
        companyId: DEFAULT_COMPANY_ID,
        sku: b.sku,
        name: b.name,
        unit: b.unit,
        itemType: b.itemType,
        costPricePaise: b.costPricePaise,
        sellingPricePaise: 0,
        density: b.density,
        reorderLevel: b.reorderLevel,
        description: b.description,
        isActive: true,
      },
    });
  }
  console.log(`  ✓ Upserted ${BULK_MATERIALS.length} Bulk Materials`);

  // 4. Upsert Packaging Materials
  for (const p of PACKAGING_MATERIALS) {
    await prisma.product.upsert({
      where: { companyId_sku: { companyId: DEFAULT_COMPANY_ID, sku: p.sku } },
      update: {
        name: p.name,
        unit: p.unit,
        itemType: p.itemType,
        costPricePaise: p.costPricePaise,
        reorderLevel: p.reorderLevel,
      },
      create: {
        companyId: DEFAULT_COMPANY_ID,
        sku: p.sku,
        name: p.name,
        unit: p.unit,
        itemType: p.itemType,
        costPricePaise: p.costPricePaise,
        sellingPricePaise: 0,
        reorderLevel: p.reorderLevel,
        isActive: true,
      },
    });
  }
  console.log(`  ✓ Upserted ${PACKAGING_MATERIALS.length} Packaging Materials`);

  // 5. Seed Default BOMs
  const allProducts = await prisma.product.findMany({
    where: { companyId: DEFAULT_COMPANY_ID },
    select: { id: true, sku: true },
  });
  const productMap = new Map(allProducts.map((p) => [p.sku, p.id]));

  let bomCount = 0;
  for (const bomDef of DEFAULT_BOM_DEFINITIONS) {
    const finishedId = productMap.get(bomDef.finishedSku);
    if (!finishedId) continue;

    // Check if BOM exists
    let bom = await prisma.billOfMaterials.findFirst({
      where: { companyId: DEFAULT_COMPANY_ID, finishedProductId: finishedId },
    });

    if (!bom) {
      bom = await prisma.billOfMaterials.create({
        data: {
          companyId: DEFAULT_COMPANY_ID,
          finishedProductId: finishedId,
          name: bomDef.bomName,
          version: 1,
          isActive: true,
        },
      });

      // Add lines
      for (const line of bomDef.lines) {
        const compId = productMap.get(line.componentSku);
        if (!compId) continue;

        await prisma.billOfMaterialsLine.create({
          data: {
            bomId: bom.id,
            componentProductId: compId,
            quantity: line.quantity,
            unit: line.unit,
            isBulkMaterial: line.isBulkMaterial,
          },
        });
      }
      bomCount++;
    }
  }

  console.log(`  ✓ Created ${bomCount} Default Bills of Materials`);
  console.log("🎉 Seeding completed successfully!");
}

seed()
  .catch((e) => {
    console.error("❌ Seeding error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
