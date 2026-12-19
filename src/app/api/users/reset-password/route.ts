import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json();
    const { targetUserId, targetEmail, currentPassword, newPassword } = body;

    if (!newPassword || typeof newPassword !== "string" || newPassword.length < 6) {
      return NextResponse.json(
        { error: "New password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    // Find target user (defaults to currently signed-in founder)
    const whereClause = targetUserId
      ? { id: targetUserId }
      : {
          email: {
            equals: (targetEmail || session.user.email || "").trim().toLowerCase(),
            mode: "insensitive" as const,
          },
        };

    const targetUser = await prisma.appUser.findFirst({
      where: whereClause,
      select: {
        id: true,
        name: true,
        email: true,
        passwordHash: true,
      },
    });

    if (!targetUser) {
      return NextResponse.json({ error: "Founder account not found." }, { status: 404 });
    }

    const isSelfReset =
      targetUser.email.toLowerCase() === (session.user.email || "").toLowerCase();
    const actorRole = String((session.user as any)?.role || "").toUpperCase();

    // If non-admin tries to reset someone else, block
    if (!isSelfReset && actorRole !== "ADMIN") {
      return NextResponse.json(
        { error: "Only admins can reset another founder's password." },
        { status: 403 }
      );
    }

    // If changing own password and currentPassword was provided, verify it
    if (isSelfReset && currentPassword && targetUser.passwordHash) {
      const valid = await bcrypt.compare(currentPassword, targetUser.passwordHash);
      if (!valid) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 400 }
        );
      }
    }

    const newHash = await bcrypt.hash(newPassword, 10);

    await prisma.appUser.update({
      where: { id: targetUser.id },
      data: { passwordHash: newHash },
    });

    await recordAuditLog({
      session,
      req,
      module: "AUTH",
      action: "UPDATE",
      entity: "AppUser",
      entityId: targetUser.id,
      summary: isSelfReset
        ? `${targetUser.name} changed their account password`
        : `${session.user.name || "Founder"} reset password for ${targetUser.name}`,
      after: {
        account: targetUser.email,
        passwordUpdated: true,
      },
    });

    return NextResponse.json({
      success: true,
      message: `Password updated for ${targetUser.name}.`,
    });
  } catch (error) {
    console.error("Password reset error:", error);
    return NextResponse.json(
      { error: "Failed to reset password. Please try again." },
      { status: 500 }
    );
  }
}
