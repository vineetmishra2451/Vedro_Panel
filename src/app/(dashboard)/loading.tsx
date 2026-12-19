import React from "react";
import { PageLoadingState } from "@/components/shared/loading-states";

export default function DashboardLoading() {
  return (
    <PageLoadingState
      title="Loading Vedro workspace..."
      subtitle="Preparing your dashboard module and live records"
      cards={4}
      showChart={false}
      rows={5}
    />
  );
}
