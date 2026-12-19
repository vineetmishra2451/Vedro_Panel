/**
 * Idempotently ensures Account 1000 ("Main Company Bank Account") and Account 4000 ("Sales Revenue") exist
 * and posts missing double-entry bank receipt entries for existing FULFILLED sales orders.
 */

import { PrismaClient, LineType, TransactionStatus } from "@prisma/client";

const prisma = new PrismaClient();
const DEFAULT_COMPANY_ID = "vedro-company-main";

async function main() {
  console.log("Syncing Main Company Bank Account (1000) with fulfilled sales orders...");

  const bankAcc = await prisma.account.upsert({
    where: { companyId_code: { companyId: DEFAULT_COMPANY_ID, code: "1000" } },
    update: { name: "Main Company Bank Account" },
    create: {
      companyId: DEFAULT_COMPANY_ID,
      code: "1000",
      name: "Main Company Bank Account",
      type: "ASSET",
      isActive: true,
    },
    select: { id: true, code: true, name: true },
  });

  const salesAcc = await prisma.account.upsert({
    where: { companyId_code: { companyId: DEFAULT_COMPANY_ID, code: "4000" } },
    update: {},
    create: {
      companyId: DEFAULT_COMPANY_ID,
      code: "4000",
      name: "Sales Revenue",
      type: "REVENUE",
      isActive: true,
    },
    select: { id: true, code: true, name: true },
  });

  const fulfilledOrders = await prisma.order.findMany({
    where: {
      companyId: DEFAULT_COMPANY_ID,
      status: { in: ["FULFILLED", "CONFIRMED"] },
    },
    include: {
      customer: { select: { name: true } },
    },
    orderBy: { date: "asc" },
  });

  let createdCount = 0;
  for (const order of fulfilledOrders) {
    if (!order.totalPaise || order.totalPaise <= 0) continue;

    const existingTx = await prisma.transaction.findFirst({
      where: {
        companyId: DEFAULT_COMPANY_ID,
        reference: order.orderNumber,
      },
      select: { id: true },
    });

    if (existingTx) {
      console.log(`  - Already posted: ${order.orderNumber}`);
      continue;
    }

    const desc = `Sales Receipt: Order ${order.orderNumber}${
      order.customer?.name ? ` (${order.customer.name})` : ""
    }`;

    await prisma.transaction.create({
      data: {
        companyId: DEFAULT_COMPANY_ID,
        date: order.date,
        reference: order.orderNumber,
        description: desc,
        status: TransactionStatus.POSTED,
        createdBy: order.createdBy || "System",
        postedBy: order.createdBy || "System",
        postedAt: order.date,
        lines: {
          create: [
            {
              accountId: bankAcc.id,
              type: LineType.DEBIT,
              amountPaise: order.totalPaise,
              description: desc,
            },
            {
              accountId: salesAcc.id,
              type: LineType.CREDIT,
              amountPaise: order.totalPaise,
              description: desc,
            },
          ],
        },
      },
    });
    createdCount++;
    console.log(
      `  ✓ Posted bank entry for ${order.orderNumber}: +₹${(order.totalPaise / 100).toFixed(2)}`
    );
  }

  console.log(`\nDone. Added ${createdCount} missing bank receipt entries.`);
}

main()
  .catch((err) => {
    console.error("Failed syncing bank entries:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
