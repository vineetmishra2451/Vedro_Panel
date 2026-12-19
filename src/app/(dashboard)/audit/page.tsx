"use client";

import React from "react";
import { ShieldCheck } from "lucide-react";
import { AuditLogViewer } from "@/components/audit/audit-log-viewer";

export default function AuditLogPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-bold text-[#493020] uppercase tracking-wider">
              System & Compliance
            </span>
            <span className="text-[#77736A] text-xs">•</span>
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#28764A]">
              <ShieldCheck className="w-3.5 h-3.5" />
              Immutable Change History
            </span>
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-[#493020]">
            CRM Activity & Audit Log
          </h2>
          <p className="text-xs text-[#77736A] mt-0.5">
            Permanent, non-editable record of every change made across orders, inventory, customers, finance, partners, and packing.
          </p>
        </div>
      </div>

      <AuditLogViewer />
    </div>
  );
}
