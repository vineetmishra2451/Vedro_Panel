import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { startPerf, withPerfHeaders } from "@/lib/perf";

const DEFAULT_COMPANY_ID = "vedro-company-main";

const IMMUTABLE_ERROR = {
  error:
    "Audit logs are permanently immutable (append-only) and cannot be modified or deleted.",
};

export async function GET(req: Request) {
  const perf = startPerf("GET_AUDIT_LOGS", req);
  try {
    const session = await auth();
    if (!session?.user) {
      return withPerfHeaders(
        NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
        perf,
        401
      );
    }

    const { searchParams } = new URL(req.url);
    const moduleFilter = searchParams.get("module");
    const actionFilter = searchParams.get("action");
    const userFilter = searchParams.get("user");
    const search = searchParams.get("search")?.trim();
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const limitParam = parseInt(searchParams.get("limit") || "50", 10);
    const offsetParam = parseInt(searchParams.get("offset") || "0", 10);
    const limit = Math.min(Math.max(Number.isFinite(limitParam) ? limitParam : 50, 1), 200);
    const offset = Math.max(Number.isFinite(offsetParam) ? offsetParam : 0, 0);

    const where: any = {
      companyId: DEFAULT_COMPANY_ID,
    };

    if (moduleFilter && moduleFilter !== "ALL") {
      where.module = moduleFilter;
    }
    if (actionFilter && actionFilter !== "ALL") {
      where.action = actionFilter;
    }
    if (userFilter && userFilter !== "ALL") {
      where.userName = userFilter;
    }
    if (from || to) {
      where.createdAt = {};
      if (from) where.createdAt.gte = new Date(from);
      if (to) {
        const endDate = new Date(to);
        endDate.setHours(23, 59, 59, 999);
        where.createdAt.lte = endDate;
      }
    }
    if (search) {
      where.OR = [
        { userName: { contains: search, mode: "insensitive" } },
        { userEmail: { contains: search, mode: "insensitive" } },
        { summary: { contains: search, mode: "insensitive" } },
        { entity: { contains: search, mode: "insensitive" } },
        { entityId: { contains: search, mode: "insensitive" } },
        { action: { contains: search, mode: "insensitive" } },
        { module: { contains: search, mode: "insensitive" } },
      ];
    }

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [logs, total, totalAll, todayLogs, distinctUsers, distinctModules, distinctActions] =
      await perf.step("db_queries", () =>
        Promise.all([
          prisma.auditLog.findMany({
            where,
            select: {
              id: true,
              userId: true,
              userName: true,
              userEmail: true,
              userRole: true,
              module: true,
              action: true,
              entity: true,
              entityId: true,
              summary: true,
              before: true,
              after: true,
              method: true,
              path: true,
              ipAddress: true,
              userAgent: true,
              createdAt: true,
            },
            orderBy: { createdAt: "desc" },
            take: limit,
            skip: offset,
          }),
          prisma.auditLog.count({ where }),
          prisma.auditLog.count({ where: { companyId: DEFAULT_COMPANY_ID } }),
          prisma.auditLog.count({
            where: {
              companyId: DEFAULT_COMPANY_ID,
              createdAt: { gte: startOfToday },
            },
          }),
          prisma.auditLog.findMany({
            where: { companyId: DEFAULT_COMPANY_ID },
            select: { userName: true },
            distinct: ["userName"],
            orderBy: { userName: "asc" },
          }),
          prisma.auditLog.findMany({
            where: { companyId: DEFAULT_COMPANY_ID },
            select: { module: true },
            distinct: ["module"],
            orderBy: { module: "asc" },
          }),
          prisma.auditLog.findMany({
            where: { companyId: DEFAULT_COMPANY_ID },
            select: { action: true },
            distinct: ["action"],
            orderBy: { action: "asc" },
          }),
        ])
      );

    return withPerfHeaders(
      NextResponse.json({
        immutable: true,
        logs,
        total,
        limit,
        offset,
        hasMore: offset + logs.length < total,
        stats: {
          totalLogs: totalAll,
          todayLogs,
          uniqueUsersCount: distinctUsers.length,
          modulesCount: distinctModules.length,
        },
        filters: {
          users: distinctUsers.map((u) => u.userName).filter(Boolean),
          modules: distinctModules.map((m) => m.module).filter(Boolean),
          actions: distinctActions.map((a) => a.action).filter(Boolean),
        },
      }),
      perf,
      200
    );
  } catch (error: any) {
    console.error("Error fetching audit logs:", error);
    return withPerfHeaders(
      NextResponse.json(
        { error: "Failed to load audit logs", details: error?.message },
        { status: 500 }
      ),
      perf,
      500
    );
  }
}

// Explicitly forbid all mutation methods on audit logs
export async function POST() {
  return NextResponse.json(IMMUTABLE_ERROR, { status: 405 });
}

export async function PUT() {
  return NextResponse.json(IMMUTABLE_ERROR, { status: 405 });
}

export async function PATCH() {
  return NextResponse.json(IMMUTABLE_ERROR, { status: 405 });
}

export async function DELETE() {
  return NextResponse.json(IMMUTABLE_ERROR, { status: 405 });
}
