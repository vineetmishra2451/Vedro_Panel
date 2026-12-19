/**
 * Removes the generic admin account and ensures ONLY the 3 founder accounts exist,
 * all with full ADMIN access and initial password "Vedro@123".
 */

import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const DEFAULT_COMPANY_ID = "vedro-company-main";

const FOUNDERS = [
  {
    name: "Vineet Mishra",
    email: "vineet@vedrolife.com",
  },
  {
    name: "Vivek",
    email: "vivek@vedrolife.com",
  },
  {
    name: "Varunesh",
    email: "varunesh@vedrolife.com",
  },
];

async function main() {
  console.log("Setting up 3 founder ADMIN accounts and removing generic admin...");

  // Ensure main company exists
  await prisma.company.upsert({
    where: { id: DEFAULT_COMPANY_ID },
    update: {},
    create: {
      id: DEFAULT_COMPANY_ID,
      name: "Vedro Food Products",
    },
  });

  // 1. Delete generic admin account(s) — keep ONLY the 3 founder emails
  const founderEmails = FOUNDERS.map((f) => f.email.toLowerCase());
  const existingUsers = await prisma.appUser.findMany({
    select: { id: true, email: true, name: true },
  });

  for (const u of existingUsers) {
    if (!founderEmails.includes(u.email.toLowerCase())) {
      await prisma.companyMember.deleteMany({ where: { userId: u.id } });
      await prisma.appUser.delete({ where: { id: u.id } });
      console.log(`  - Deleted non-founder account: ${u.name} (${u.email})`);
    }
  }

  // 2. Upsert the 3 founders with hashed "Vedro@123" password and ADMIN membership
  const passwordHash = await bcrypt.hash("Vedro@123", 10);

  for (const founder of FOUNDERS) {
    const user = await prisma.appUser.upsert({
      where: { email: founder.email },
      update: {
        name: founder.name,
        passwordHash,
        isActive: true,
      },
      create: {
        email: founder.email,
        name: founder.name,
        passwordHash,
        isActive: true,
      },
    });

    await prisma.companyMember.upsert({
      where: {
        companyId_userId: {
          companyId: DEFAULT_COMPANY_ID,
          userId: user.id,
        },
      },
      update: {
        role: Role.ADMIN,
        isActive: true,
      },
      create: {
        userId: user.id,
        companyId: DEFAULT_COMPANY_ID,
        role: Role.ADMIN,
        isActive: true,
      },
    });

    console.log(`  ✓ Upserted founder ADMIN: ${founder.name} (${founder.email})`);
  }

  const finalUsers = await prisma.appUser.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      isActive: true,
      memberships: { select: { role: true, companyId: true } },
    },
    orderBy: { name: "asc" },
  });

  console.log("\nActive Accounts in DB:", JSON.stringify(finalUsers, null, 2));
}

main()
  .catch((err) => {
    console.error("Failed to setup founder accounts:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
