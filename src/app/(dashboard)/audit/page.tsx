"use client";

import React from "react";
import { AuditLogViewer } from "@/components/audit/audit-log-viewer";

export default function AuditLogPage() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-[#493020]">
          Activity Log
        </h2>
        <p className="text-xs text-[#77736A] mt-0.5">
          History of changes across orders, inventory, customers, finance, and packing.
        </p>
      </div>

      <AuditLogViewer />
    </div>
  );
}
