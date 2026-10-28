import { PrismaClient } from "@prisma/client";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

async function runBackup() {
  console.log("📦 Starting Staging Database Backup...");
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.resolve(process.cwd(), "prisma/backups");

  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const backupData = {
    metadata: {
      timestamp: new Date().toISOString(),
      environment: process.env.NODE_ENV || "development",
      branch: "feature/inventory-repacking-system",
    },
    tables: {},
  };

  try {
    const models = [
      "company",
      "appUser",
      "partner",
      "partnerCapital",
      "account",
      "transaction",
      "transactionLine",
      "productCategory",
      "product",
      "inventoryLocation",
      "inventoryMovement",
      "salesChannel",
      "customer",
      "order",
      "orderLine",
      "customerFeedback",
      "asset",
      "adAccount",
      "auditLog",
    ];

    for (const model of models) {
      if (prisma[model]) {
        try {
          const records = await prisma[model].findMany();
          backupData.tables[model] = records;
          console.log(`  ✓ Backed up ${model}: ${records.length} records`);
        } catch (err) {
          console.warn(`  ⚠ Could not back up ${model}: ${err.message}`);
        }
      }
    }

    const backupFilePath = path.join(backupDir, `backup-staging-${timestamp}.json`);
    fs.writeFileSync(backupFilePath, JSON.stringify(backupData, null, 2), "utf8");
    console.log(`\n🎉 Staging database backup successfully saved to: ${backupFilePath}`);
    return backupFilePath;
  } catch (error) {
    console.error("❌ Staging database backup failed:", error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runBackup();
