/**
 * Installs a PostgreSQL database-level immutability trigger on `audit_logs`.
 * Once applied, any UPDATE or DELETE against `audit_logs` raises a PostgreSQL exception,
 * guaranteeing that audit history cannot be edited or removed even via SQL or Prisma.
 */

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  console.log("Installing PostgreSQL immutability trigger on audit_logs...");

  await prisma.$executeRawUnsafe(`
    CREATE OR REPLACE FUNCTION prevent_audit_log_mutation()
    RETURNS TRIGGER AS $$
    BEGIN
      RAISE EXCEPTION 'audit_logs is permanently immutable: % operations are forbidden', TG_OP;
    END;
    $$ LANGUAGE plpgsql;
  `);

  await prisma.$executeRawUnsafe(`
    DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
  `);

  await prisma.$executeRawUnsafe(`
    CREATE TRIGGER trg_audit_logs_immutable
      BEFORE UPDATE OR DELETE ON audit_logs
      FOR EACH ROW
      EXECUTE FUNCTION prevent_audit_log_mutation();
  `);

  console.log("✓ Trigger trg_audit_logs_immutable installed successfully.");
}

main()
  .catch((err) => {
    console.error("Failed to install audit immutability trigger:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
