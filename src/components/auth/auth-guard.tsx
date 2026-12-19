"use client";

import React, { useEffect } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import {
  SigningInOverlay,
  isSigningIn,
  clearSigningIn,
} from "@/components/shared/loading-states";

export function AuthGuard({ children }: { children: React.ReactNode }) {
  const { status } = useSession();
  const router = useRouter();
  const [signingIn, setSigningIn] = React.useState(false);

  useEffect(() => {
    setSigningIn(isSigningIn());
  }, []);

  useEffect(() => {
    if (status === "unauthenticated") {
      clearSigningIn();
      router.replace("/login");
    }
  }, [status, router]);

  if (status === "loading") {
    return (
      <SigningInOverlay
        stages={
          signingIn
            ? [
                "Signing you in...",
                "Loading your Vedro dashboard...",
                "Fetching live business data...",
              ]
            : [
                "Loading your workspace...",
                "Verifying your session...",
                "Preparing Vedro dashboard...",
              ]
        }
        subtitle={
          signingIn
            ? "Authentication complete — loading your Vedro dashboard"
            : "Restoring your secure session"
        }
      />
    );
  }

  if (status === "unauthenticated") {
    return null;
  }

  return <>{children}</>;
}
