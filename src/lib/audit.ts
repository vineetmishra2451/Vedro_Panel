import { prisma } from "@/lib/prisma";

const DEFAULT_COMPANY_ID = "vedro-company-main";

const SENSITIVE_KEYS = new Set([
  "password",
  "passwordhash",
  "secret",
  "token",
  "accesstoken",
  "refreshtoken",
  "authorization",
  "cookie",
]);

// Lightweight warm-instance cache mapping userId/email -> verified AppUser.id (or null)
const resolvedAppUserCache = new Map<string, string | null>();

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (depth > 6) return "[truncated]";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "bigint") return value.toString();
  if (Array.isArray(value)) {
    return value.slice(0, 100).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEYS.has(k.toLowerCase())) {
        out[k] = "[REDACTED]";
      } else if (v !== undefined) {
        out[k] = sanitizeValue(v, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function toSafeJson(value: unknown): any {
  if (value === undefined || value === null) return undefined;
  try {
    return JSON.parse(JSON.stringify(sanitizeValue(value)));
  } catch {
    return { raw: String(value) };
  }
}

function extractRequestMeta(req?: Request) {
  if (!req) {
    return {
      ipAddress: undefined,
      userAgent: undefined,
      method: undefined,
      path: undefined,
    };
  }

  const forwarded = req.headers.get("x-forwarded-for");
  const ipAddress =
    req.headers.get("x-nf-client-connection-ip") ||
    (forwarded ? forwarded.split(",")[0]?.trim() : undefined) ||
    req.headers.get("x-real-ip") ||
    undefined;

  const userAgent = req.headers.get("user-agent")?.slice(0, 250) || undefined;

  let path: string | undefined;
  try {
    path = new URL(req.url).pathname;
  } catch {
    path = undefined;
  }

  return {
    ipAddress,
    userAgent,
    method: req.method || undefined,
    path,
  };
}

async function resolveAppUserId(
  candidateId?: string | null,
  candidateEmail?: string | null
): Promise<string | null> {
  const cacheKey = `${candidateId || ""}|${(candidateEmail || "").toLowerCase()}`;
  if (cacheKey !== "|" && resolvedAppUserCache.has(cacheKey)) {
    return resolvedAppUserCache.get(cacheKey) ?? null;
  }

  try {
    const orClauses: any[] = [];
    if (candidateId) orClauses.push({ id: candidateId });
    if (candidateEmail) {
      orClauses.push({ email: { equals: candidateEmail, mode: "insensitive" } });
    }
    if (orClauses.length === 0) return null;

    const existing = await prisma.appUser.findFirst({
      where: { OR: orClauses },
      select: { id: true },
    });

    const id = existing?.id ?? null;
    if (resolvedAppUserCache.size > 200) {
      resolvedAppUserCache.clear();
    }
    resolvedAppUserCache.set(cacheKey, id);
    return id;
  } catch {
    return null;
  }
}

export interface RecordAuditLogParams {
  companyId?: string;
  session?: any;
  userId?: string | null;
  userName?: string;
  userEmail?: string | null;
  userRole?: string | null;
  module:
    | "SALES"
    | "CUSTOMERS"
    | "INVENTORY"
    | "FINANCE"
    | "PARTNERS"
    | "PACKING"
    | "BOMS"
    | "FEEDBACK"
    | "AUTH"
    | "SYSTEM";
  action:
    | "CREATE"
    | "UPDATE"
    | "DELETE"
    | "POST"
    | "REVERSE"
    | "STOCK_MOVEMENT"
    | "SIGN_IN"
    | "SUBMIT"
    | string;
  entity: string;
  entityId: string;
  summary: string;
  before?: unknown;
  after?: unknown;
  req?: Request;
  ipAddress?: string;
  userAgent?: string;
  method?: string;
  path?: string;
}

/**
 * Append an immutable audit log record to PostgreSQL.
 * Protected by database-level trigger `trg_audit_logs_immutable` against UPDATE/DELETE.
 */
export async function recordAuditLog(params: RecordAuditLogParams) {
  try {
    const reqMeta = extractRequestMeta(params.req);
    const sessionUser = params.session?.user;

    const userName =
      params.userName ||
      sessionUser?.name ||
      sessionUser?.email ||
      "System";
    const userEmail = params.userEmail ?? sessionUser?.email ?? null;
    const userRole = params.userRole ?? (sessionUser as any)?.role ?? null;
    const candidateId = params.userId ?? sessionUser?.id ?? null;

    const resolvedUserId = await resolveAppUserId(candidateId, userEmail);

    return await prisma.auditLog.create({
      data: {
        companyId: params.companyId || DEFAULT_COMPANY_ID,
        userId: resolvedUserId,
        userName,
        userEmail,
        userRole,
        module: params.module,
        action: params.action,
        entity: params.entity,
        entityId: String(params.entityId),
        summary: params.summary,
        before: toSafeJson(params.before),
        after: toSafeJson(params.after),
        method: params.method || reqMeta.method || null,
        path: params.path || reqMeta.path || null,
        ipAddress: params.ipAddress || reqMeta.ipAddress || null,
        userAgent: params.userAgent || reqMeta.userAgent || null,
      },
      select: { id: true, createdAt: true },
    });
  } catch (error) {
    console.error("Failed to write immutable audit log:", error);
    return null;
  }
}

export interface LogAuditParams {
  companyId?: string;
  userId?: string;
  userName?: string;
  action: string;
  entity: string;
  entityId: string;
  summary?: string;
  module?: RecordAuditLogParams["module"];
  before?: any;
  after?: any;
  ipAddress?: string;
}

/**
 * Backward-compatible wrapper for recordAuditLog.
 */
export async function logAudit(params: LogAuditParams) {
  return recordAuditLog({
    companyId: params.companyId || DEFAULT_COMPANY_ID,
    userId: params.userId,
    userName: params.userName || "System",
    module: params.module || "SYSTEM",
    action: params.action,
    entity: params.entity,
    entityId: params.entityId,
    summary: params.summary || `${params.action} ${params.entity} (${params.entityId})`,
    before: params.before,
    after: params.after,
    ipAddress: params.ipAddress,
  });
}
