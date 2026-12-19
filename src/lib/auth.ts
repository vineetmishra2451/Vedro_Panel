import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { recordAuditLog } from "@/lib/audit";

const DEFAULT_COMPANY_ID = "vedro-company-main";

// Only the 3 Founder accounts exist — all with full ADMIN access
export const FOUNDER_ACCOUNTS = [
  {
    username: "vineet",
    email: "vineet@vedrolife.com",
    name: "Vineet Mishra",
    role: "ADMIN",
  },
  {
    username: "vivek",
    email: "vivek@vedrolife.com",
    name: "Vivek",
    role: "ADMIN",
  },
  {
    username: "varunesh",
    email: "varunesh@vedrolife.com",
    name: "Varunesh",
    role: "ADMIN",
  },
];

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret:
    process.env.AUTH_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "vedro_secret_key_production_session_secure_2026",
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        username: { label: "Username", type: "text" },
        email: { label: "Email", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        if (!credentials) return null;
        const username = typeof credentials.username === "string" ? credentials.username : "";
        const email = typeof credentials.email === "string" ? credentials.email : "";
        const password = typeof credentials.password === "string" ? credentials.password : "";

        if ((!username && !email) || !password) return null;

        const idInput = (username || email).toLowerCase().trim();

        // Match founder alias (e.g. "vineet", "vivek", "varunesh", or full email)
        const founderMatch = FOUNDER_ACCOUNTS.find(
          (f) =>
            f.username.toLowerCase() === idInput ||
            f.email.toLowerCase() === idInput ||
            f.name.toLowerCase() === idInput
        );

        const lookupEmail = founderMatch ? founderMatch.email : idInput;

        // 1. Always verify against database AppUser first so password resets work immediately
        try {
          const user = await prisma.appUser.findFirst({
            where: {
              email: { equals: lookupEmail, mode: "insensitive" },
            },
            select: {
              id: true,
              name: true,
              email: true,
              passwordHash: true,
              isActive: true,
              memberships: {
                where: { isActive: true },
                select: {
                  role: true,
                  companyId: true,
                },
                take: 1,
              },
            },
          });

          if (user) {
            if (!user.isActive || !user.passwordHash) return null;
            const isValid = await bcrypt.compare(password, user.passwordHash);
            if (!isValid) return null;

            const primaryMembership = user.memberships[0];
            return {
              id: user.id,
              name: user.name,
              email: user.email,
              role: primaryMembership?.role || "ADMIN",
              companyId: primaryMembership?.companyId || DEFAULT_COMPANY_ID,
            };
          }
        } catch (error) {
          console.error("Database auth lookup note:", error);
        }

        // 2. Fallback only if founder user has not been seeded to DB yet
        if (founderMatch && password === "Vedro@123") {
          return {
            id: `usr-${founderMatch.username}`,
            name: founderMatch.name,
            email: founderMatch.email,
            role: "ADMIN",
            companyId: DEFAULT_COMPANY_ID,
          };
        }

        return null;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.name = user.name;
        token.email = user.email;
        token.role = (user as any).role || "ADMIN";
        token.companyId = (user as any).companyId || DEFAULT_COMPANY_ID;
      }
      return token;
    },
    async session({ session, token }) {
      if (token && session.user) {
        session.user.id = token.id as string;
        if (token.name) session.user.name = token.name as string;
        if (token.email) session.user.email = token.email as string;
        (session.user as any).role = (token.role as string) || "ADMIN";
        (session.user as any).companyId = (token.companyId as string) || DEFAULT_COMPANY_ID;
      }
      return session;
    },
  },
  events: {
    async signIn({ user }) {
      await recordAuditLog({
        userId: user?.id || null,
        userName: user?.name || user?.email || "Founder",
        userEmail: user?.email || null,
        userRole: (user as any)?.role || "ADMIN",
        module: "AUTH",
        action: "SIGN_IN",
        entity: "Session",
        entityId: user?.id || user?.email || "session",
        summary: `${user?.name || user?.email || "Founder"} signed in`,
        after: {
          name: user?.name || null,
          email: user?.email || null,
          role: (user as any)?.role || "ADMIN",
        },
        method: "POST",
        path: "/api/auth/callback/credentials",
      });
    },
    async signOut(message) {
      const token = "token" in message ? message.token : null;
      await recordAuditLog({
        userId: (token?.id as string) || null,
        userName: (token?.name as string) || (token?.email as string) || "Founder",
        userEmail: (token?.email as string) || null,
        userRole: (token?.role as string) || "ADMIN",
        module: "AUTH",
        action: "SIGN_OUT",
        entity: "Session",
        entityId: (token?.id as string) || (token?.email as string) || "session",
        summary: `${(token?.name as string) || (token?.email as string) || "Founder"} signed out`,
        method: "POST",
        path: "/api/auth/signout",
      });
    },
  },
});
