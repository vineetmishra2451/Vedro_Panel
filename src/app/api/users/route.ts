import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";

export async function GET(req: Request) {
  void req.url;
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const users = await prisma.appUser.findMany({
      where: { isActive: true },
      select: {
        id: true,
        name: true,
        email: true,
        isActive: true,
        updatedAt: true,
        memberships: {
          where: { isActive: true },
          select: { role: true },
          take: 1,
        },
      },
      orderBy: { name: "asc" },
    });

    const formatted = users.map((u) => ({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.memberships[0]?.role || "ADMIN",
      isActive: u.isActive,
      updatedAt: u.updatedAt.toISOString(),
    }));

    return NextResponse.json({ users: formatted });
  } catch (error) {
    console.error("Error fetching users:", error);
    return NextResponse.json({ error: "Failed to load accounts" }, { status: 500 });
  }
}
