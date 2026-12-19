/**
 * Automated Verification Test for Immutable CRM Audit Log System
 *
 * Verifies:
 * 1. Appending a new AuditLog entry succeeds with full user + JSON details.
 * 2. Attempting UPDATE via Prisma is blocked by PostgreSQL trigger.
 * 3. Attempting DELETE via Prisma is blocked by PostgreSQL trigger.
 * 4. Attempting raw SQL DELETE is blocked by PostgreSQL trigger.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const DEFAULT_COMPANY_ID = "vedro-company-main";

async function main() {
  console.log("🔒 Running Immutable Audit Log Verification Suite...\n");

  // 1. Append an authentic system activation audit entry
  const created = await prisma.auditLog.create({
    data: {
      companyId: DEFAULT_COMPANY_ID,
      userName: "System",
      userEmail: "admin@vedro.com",
      userRole: "ADMIN",
      module: "SYSTEM",
      action: "CREATE",
      entity: "AuditPolicy",
      entityId: "trg_audit_logs_immutable",
      summary:
        "Immutable CRM Audit Log enabled with PostgreSQL UPDATE/DELETE protection trigger",
      after: {
        appendOnly: true,
        trigger: "trg_audit_logs_immutable",
        coveredModules: [
          "SALES",
          "CUSTOMERS",
          "INVENTORY",
          "FINANCE",
          "PARTNERS",
          "PACKING",
          "BOMS",
          "FEEDBACK",
          "AUTH",
        ],
      },
      method: "SYSTEM",
      path: "/api/audit-logs",
    },
  });

  console.log(`✓ 1. Append succeeded (Audit ID: ${created.id})`);

  // 2. Attempt UPDATE — must fail!
  let updateBlocked = false;
  try {
    await prisma.auditLog.update({
      where: { id: created.id },
      data: { summary: "Tampered summary" },
    });
  } catch (err) {
    if (String(err?.message || err).includes("permanently immutable")) {
      updateBlocked = true;
      console.log("✓ 2. UPDATE blocked by PostgreSQL trigger as expected.");
    } else {
      throw err;
    }
  }
  if (!updateBlocked) {
    throw new Error("FAIL: UPDATE on audit_logs was NOT blocked!");
  }

  // 3. Attempt DELETE via Prisma — must fail!
  let deleteBlocked = false;
  try {
    await prisma.auditLog.delete({ where: { id: created.id } });
  } catch (err) {
    if (String(err?.message || err).includes("permanently immutable")) {
      deleteBlocked = true;
      console.log("✓ 3. DELETE via Prisma blocked by PostgreSQL trigger as expected.");
    } else {
      throw err;
    }
  }
  if (!deleteBlocked) {
    throw new Error("FAIL: DELETE on audit_logs was NOT blocked!");
  }

  // 4. Attempt raw SQL DELETE — must fail!
  let rawDeleteBlocked = false;
  try {
    await prisma.$executeRawUnsafe(
      `DELETE FROM audit_logs WHERE id = '${created.id}'`
    );
  } catch (err) {
    if (String(err?.message || err).includes("permanently immutable")) {
      rawDeleteBlocked = true;
      console.log("✓ 4. Raw SQL DELETE blocked by PostgreSQL trigger as expected.");
    } else {
      throw err;
    }
  }
  if (!rawDeleteBlocked) {
    throw new Error("FAIL: Raw SQL DELETE on audit_logs was NOT blocked!");
  }

  // 5. Confirm record is still intact
  const stillThere = await prisma.auditLog.findUnique({
    where: { id: created.id },
  });
  if (!stillThere) {
    throw new Error("FAIL: Audit log record disappeared!");
  }

  console.log("✓ 5. Verified audit record remains completely intact.");
  console.log("\n🎉 ALL IMMUTABILITY & AUDIT LOG CHECKS PASSED!");
}

main()
  .catch((err) => {
    console.error("❌ Audit Immutability Verification Failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
