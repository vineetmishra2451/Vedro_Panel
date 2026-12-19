import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { LineType, TransactionStatus, PartnerTxnType } from "@prisma/client";
import { startPerf, withPerfHeaders } from "@/lib/perf";
import { recordAuditLog } from "@/lib/audit";

const DEFAULT_COMPANY_ID = "vedro-company-main";

const BANK_ACCOUNT_DEF = {
  code: "1000",
  name: "Main Company Bank Account",
  type: "ASSET",
};

const CONTRA_ACCOUNTS: Record<string, { name: string; type: string }> = {
  "1010": { name: "Cash in Hand", type: "ASSET" },
  "1020": { name: "UPI Collections Account", type: "ASSET" },
  "1200": { name: "Raw Materials Inventory", type: "ASSET" },
  "1210": { name: "Packaging Materials Inventory", type: "ASSET" },
  "1220": { name: "Finished Goods Inventory", type: "ASSET" },
  "2000": { name: "Supplier Accounts Payable", type: "LIABILITY" },
  "3000": { name: "Opening Balance / Company Equity", type: "EQUITY" },
  "3010": { name: "Partner Capital - Vivek", type: "EQUITY" },
  "3020": { name: "Partner Capital - Vineet", type: "EQUITY" },
  "3030": { name: "Partner Capital - Varunesh", type: "EQUITY" },
  "4000": { name: "Sales Revenue", type: "REVENUE" },
  "4100": { name: "Other Bank Income / Refunds", type: "REVENUE" },
  "5050": { name: "Raw Material Purchases", type: "EXPENSE" },
  "5100": { name: "Packaging & Labels Expense", type: "EXPENSE" },
  "5200": { name: "Marketing & Ads Expense", type: "EXPENSE" },
  "5300": { name: "Freight & Logistics", type: "EXPENSE" },
  "5400": { name: "Equipment & Maintenance", type: "EXPENSE" },
  "5600": { name: "General & Administrative / Bank Charges", type: "EXPENSE" },
};

async function ensureBankAccount() {
  return prisma.account.upsert({
    where: {
      companyId_code: {
        companyId: DEFAULT_COMPANY_ID,
        code: BANK_ACCOUNT_DEF.code,
      },
    },
    update: {
      name: BANK_ACCOUNT_DEF.name,
    },
    create: {
      companyId: DEFAULT_COMPANY_ID,
      code: BANK_ACCOUNT_DEF.code,
      name: BANK_ACCOUNT_DEF.name,
      type: BANK_ACCOUNT_DEF.type,
      isActive: true,
    },
    select: { id: true, code: true, name: true, type: true },
  });
}

export async function GET(req: Request) {
  const perf = startPerf("GET_BANK_LEDGER", req);
  try {
    const bankAcc = await ensureBankAccount();

    const bankLines = await perf.step("db_bank_lines", () =>
      prisma.transactionLine.findMany({
        where: {
          accountId: bankAcc.id,
          transaction: {
            companyId: DEFAULT_COMPANY_ID,
            status: TransactionStatus.POSTED,
          },
        },
        select: {
          id: true,
          type: true,
          amountPaise: true,
          description: true,
          transaction: {
            select: {
              id: true,
              date: true,
              reference: true,
              description: true,
              createdBy: true,
              createdAt: true,
              lines: {
                select: {
                  type: true,
                  amountPaise: true,
                  account: {
                    select: {
                      code: true,
                      name: true,
                      type: true,
                    },
                  },
                },
              },
            },
          },
        },
        orderBy: [
          { transaction: { date: "asc" } },
          { transaction: { createdAt: "asc" } },
        ],
      })
    );

    let runningBalancePaise = 0;
    let totalDepositsPaise = 0;
    let totalWithdrawalsPaise = 0;

    const entriesAsc = bankLines.map((line) => {
      const isInflow = line.type === LineType.DEBIT;
      if (isInflow) {
        runningBalancePaise += line.amountPaise;
        totalDepositsPaise += line.amountPaise;
      } else {
        runningBalancePaise -= line.amountPaise;
        totalWithdrawalsPaise += line.amountPaise;
      }

      const contraLine = line.transaction.lines.find(
        (l) => l.account.code !== "1000"
      );

      return {
        id: line.id,
        transactionId: line.transaction.id,
        date: line.transaction.date.toISOString().split("T")[0],
        reference:
          line.transaction.reference ||
          `BNK-${line.transaction.id.slice(-6).toUpperCase()}`,
        direction: isInflow ? ("INFLOW" as const) : ("OUTFLOW" as const),
        amountPaise: line.amountPaise,
        runningBalancePaise,
        description: line.description || line.transaction.description,
        narration: line.transaction.description,
        contraAccountCode: contraLine?.account.code || "",
        contraAccountName: contraLine?.account.name || "General",
        createdBy: line.transaction.createdBy,
        createdAt: line.transaction.createdAt.toISOString(),
      };
    });

    // Return newest first for passbook display
    const entries = [...entriesAsc].reverse();

    return withPerfHeaders(
      NextResponse.json({
        account: {
          code: bankAcc.code,
          name: bankAcc.name,
          balancePaise: runningBalancePaise,
        },
        summary: {
          balancePaise: runningBalancePaise,
          totalDepositsPaise,
          totalWithdrawalsPaise,
          entriesCount: entries.length,
        },
        entries,
      }),
      perf,
      200
    );
  } catch (error) {
    console.error("Error fetching bank ledger:", error);
    return withPerfHeaders(
      NextResponse.json(
        { error: "Failed to fetch Main Company Bank Account entries" },
        { status: 500 }
      ),
      perf,
      500
    );
  }
}

export async function POST(req: Request) {
  const perf = startPerf("POST_BANK_ENTRY", req);
  try {
    const session = await auth();
    const body = await req.json();

    const {
      date,
      direction, // "INFLOW" | "OUTFLOW"
      amountRupees,
      contraAccountCode,
      reference,
      description,
      partnerName,
    } = body;

    const amountFloat = parseFloat(amountRupees);
    if (isNaN(amountFloat) || amountFloat <= 0) {
      return withPerfHeaders(
        NextResponse.json(
          { error: "Please enter a valid amount greater than ₹0." },
          { status: 400 }
        ),
        perf,
        400
      );
    }

    const isInflow = direction === "INFLOW";
    const amountPaise = Math.round(amountFloat * 100);
    const resolvedContraCode =
      contraAccountCode && CONTRA_ACCOUNTS[contraAccountCode]
        ? contraAccountCode
        : isInflow
        ? "3000"
        : "5600";
    const contraDef = CONTRA_ACCOUNTS[resolvedContraCode];

    const bankAcc = await ensureBankAccount();
    const contraAcc = await prisma.account.upsert({
      where: {
        companyId_code: {
          companyId: DEFAULT_COMPANY_ID,
          code: resolvedContraCode,
        },
      },
      update: {},
      create: {
        companyId: DEFAULT_COMPANY_ID,
        code: resolvedContraCode,
        name: contraDef.name,
        type: contraDef.type,
        isActive: true,
      },
      select: { id: true, code: true, name: true },
    });

    const createdBy = session?.user?.name || "Founder";
    const txDate = date ? new Date(date) : new Date();
    const refNumber =
      (reference || "").trim() ||
      `BNK-${Date.now().toString().slice(-6)}`;
    const finalDescription =
      (description || "").trim() ||
      (isInflow
        ? `Bank Deposit (${contraAcc.name})`
        : `Bank Withdrawal / Payment (${contraAcc.name})`);

    // Link Partner Capital if a founder capital account is selected
    const partnerCodeMap: Record<string, string> = {
      "3010": "Vivek",
      "3020": "Vineet",
      "3030": "Varunesh",
    };
    const linkedPartnerName = partnerName || partnerCodeMap[resolvedContraCode];

    const transaction = await perf.step("tx_create_bank_entry", () =>
      prisma.$transaction(async (tx) => {
        const txn = await tx.transaction.create({
          data: {
            companyId: DEFAULT_COMPANY_ID,
            date: txDate,
            reference: refNumber,
            description: finalDescription,
            status: TransactionStatus.POSTED,
            createdBy,
            postedBy: createdBy,
            postedAt: new Date(),
            lines: {
              create: [
                {
                  accountId: bankAcc.id,
                  type: isInflow ? LineType.DEBIT : LineType.CREDIT,
                  amountPaise,
                  description: finalDescription,
                },
                {
                  accountId: contraAcc.id,
                  type: isInflow ? LineType.CREDIT : LineType.DEBIT,
                  amountPaise,
                  description: finalDescription,
                },
              ],
            },
          },
          select: {
            id: true,
            date: true,
            reference: true,
            description: true,
            createdAt: true,
          },
        });

        if (linkedPartnerName && ["3010", "3020", "3030"].includes(resolvedContraCode)) {
          let partner = await tx.partner.findFirst({
            where: {
              companyId: DEFAULT_COMPANY_ID,
              name: { equals: linkedPartnerName, mode: "insensitive" },
            },
            select: { id: true, name: true },
          });
          if (!partner) {
            partner = await tx.partner.create({
              data: {
                companyId: DEFAULT_COMPANY_ID,
                name: linkedPartnerName,
                email: `${linkedPartnerName.toLowerCase()}@vedrolife.com`,
                isActive: true,
              },
              select: { id: true, name: true },
            });
          }

          await tx.partnerCapital.create({
            data: {
              companyId: DEFAULT_COMPANY_ID,
              partnerId: partner.id,
              date: txDate,
              amountPaise: isInflow ? amountPaise : -amountPaise,
              type: isInflow
                ? PartnerTxnType.CAPITAL_INTRODUCED
                : PartnerTxnType.WITHDRAWAL,
              reason: finalDescription,
              paymentMethod: "BANK_TRANSFER",
              reference: refNumber,
              notes: `Linked to Main Company Bank Account (${refNumber})`,
              createdBy,
            },
          });
        }

        return txn;
      })
    );

    await recordAuditLog({
      session,
      req,
      module: "FINANCE",
      action: "CREATE",
      entity: "BankEntry",
      entityId: transaction.id,
      summary: `${isInflow ? "Deposited" : "Withdrew"} ₹${(amountPaise / 100).toLocaleString("en-IN")} ${isInflow ? "into" : "from"} Main Company Bank Account (${finalDescription})`,
      after: {
        transactionId: transaction.id,
        reference: refNumber,
        direction: isInflow ? "INFLOW" : "OUTFLOW",
        amountPaise,
        contraAccountCode: resolvedContraCode,
        contraAccountName: contraAcc.name,
        description: finalDescription,
      },
    });

    return withPerfHeaders(
      NextResponse.json(
        {
          success: true,
          transaction,
          message: `Bank ${isInflow ? "deposit" : "withdrawal"} of ₹${(amountPaise / 100).toLocaleString("en-IN")} recorded in Main Company Bank Account.`,
        },
        { status: 201 }
      ),
      perf,
      201
    );
  } catch (error) {
    console.error("Error recording bank entry:", error);
    return withPerfHeaders(
      NextResponse.json(
        { error: "Failed to record bank account entry" },
        { status: 500 }
      ),
      perf,
      500
    );
  }
}
