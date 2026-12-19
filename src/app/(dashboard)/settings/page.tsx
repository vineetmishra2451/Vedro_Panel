"use client";

import React, { useState, useEffect } from "react";
import {
  Key,
  X,
  CheckCircle2,
  Loader2,
  Eye,
  EyeOff,
} from "lucide-react";
import { useSession } from "next-auth/react";
import { AuditLogViewer } from "@/components/audit/audit-log-viewer";

interface FounderAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  isActive: boolean;
  updatedAt?: string;
}

const DEFAULT_FOUNDERS: FounderAccount[] = [
  { id: "founder-vineet", name: "Vineet Mishra", email: "vineet@vedrolife.com", role: "ADMIN", isActive: true },
  { id: "founder-vivek", name: "Vivek", email: "vivek@vedrolife.com", role: "ADMIN", isActive: true },
  { id: "founder-varunesh", name: "Varunesh", email: "varunesh@vedrolife.com", role: "ADMIN", isActive: true },
];

export default function SettingsAuditPage() {
  const { data: session } = useSession();
  const [activeTab, setActiveTab] = useState<"company" | "users" | "tax" | "audit">("users");
  const [users, setUsers] = useState<FounderAccount[]>(DEFAULT_FOUNDERS);
  const [loadingUsers, setLoadingUsers] = useState(true);

  // Reset Password Modal state
  const [resetTarget, setResetTarget] = useState<FounderAccount | null>(null);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [resetError, setResetError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    const loadUsers = async () => {
      try {
        setLoadingUsers(true);
        const res = await fetch("/api/users");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.users) && data.users.length > 0) {
            setUsers(data.users);
          }
        }
      } catch (err) {
        console.error("Failed to load founder accounts:", err);
      } finally {
        setLoadingUsers(false);
      }
    };
    loadUsers();
  }, []);

  const openResetModal = (founder: FounderAccount) => {
    setResetTarget(founder);
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setShowPasswords(false);
    setResetError("");
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError("");

    if (newPassword.length < 6) {
      setResetError("New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("New password and confirmation do not match.");
      return;
    }

    setResetting(true);
    try {
      const res = await fetch("/api/users/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          targetUserId: resetTarget.id.startsWith("founder-") ? undefined : resetTarget.id,
          targetEmail: resetTarget.email,
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setResetError(data.error || "Could not update password.");
        return;
      }

      setResetTarget(null);
      setSuccessMessage(data.message || `Password updated for ${resetTarget.name}.`);
      setTimeout(() => setSuccessMessage(""), 5000);
    } catch {
      setResetError("Network error while updating password.");
    } finally {
      setResetting(false);
    }
  };

  const isResettingSelf =
    resetTarget &&
    session?.user?.email &&
    resetTarget.email.toLowerCase() === session.user.email.toLowerCase();

  return (
    <div className="space-y-6">
      {/* 1. Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-[#493020]">
            Settings
          </h2>
          <p className="text-xs text-[#77736A] mt-0.5">
            Company details, founder accounts &amp; password reset, GST slabs, and activity log.
          </p>
        </div>

        {session?.user?.email && (
          <button
            type="button"
            onClick={() => {
              const me =
                users.find(
                  (u) => u.email.toLowerCase() === session.user?.email?.toLowerCase()
                ) || {
                  id: session.user?.id || "founder-me",
                  name: session.user?.name || "Founder",
                  email: session.user?.email || "",
                  role: "ADMIN",
                  isActive: true,
                };
              openResetModal(me);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#493020] bg-[#E4BF22] hover:bg-[#cfac18] rounded-xl transition-colors shadow-xs self-start sm:self-auto"
          >
            <Key className="w-3.5 h-3.5" />
            <span>Change My Password</span>
          </button>
        )}
      </div>

      {successMessage && (
        <div className="bg-[#EAF4EE] border border-[#BCDDCB] text-[#28764A] text-xs font-semibold px-4 py-2.5 rounded-xl flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* 2. Navigation Tabs */}
      <div className="flex border-b border-[#E8E2D5] gap-6 text-xs overflow-x-auto">
        <button
          onClick={() => setActiveTab("users")}
          className={`pb-2.5 font-bold transition-colors border-b-2 whitespace-nowrap ${
            activeTab === "users"
              ? "border-[#E4BF22] text-[#493020]"
              : "border-transparent text-[#77736A] hover:text-[#29271F]"
          }`}
        >
          Founder Accounts ({users.length})
        </button>
        <button
          onClick={() => setActiveTab("company")}
          className={`pb-2.5 font-bold transition-colors border-b-2 whitespace-nowrap ${
            activeTab === "company"
              ? "border-[#E4BF22] text-[#493020]"
              : "border-transparent text-[#77736A] hover:text-[#29271F]"
          }`}
        >
          Company Profile
        </button>
        <button
          onClick={() => setActiveTab("tax")}
          className={`pb-2.5 font-bold transition-colors border-b-2 whitespace-nowrap ${
            activeTab === "tax"
              ? "border-[#E4BF22] text-[#493020]"
              : "border-transparent text-[#77736A] hover:text-[#29271F]"
          }`}
        >
          GST Rates
        </button>
        <button
          onClick={() => setActiveTab("audit")}
          className={`pb-2.5 font-bold transition-colors border-b-2 whitespace-nowrap ${
            activeTab === "audit"
              ? "border-[#E4BF22] text-[#493020]"
              : "border-transparent text-[#77736A] hover:text-[#29271F]"
          }`}
        >
          Activity Log
        </button>
      </div>

      {/* Tab 1: Founder Accounts & Password Reset */}
      {activeTab === "users" && (
        <div className="bg-white border border-[#E8E2D5] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-4 bg-[#FCFAF3] border-b border-[#E8E2D5] flex items-center justify-between text-xs font-bold text-[#77736A]">
            <span>Founder Accounts (Full Admin Access)</span>
            <span>{loadingUsers ? "Loading..." : `${users.length} Active`}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] text-[#77736A] uppercase bg-[#FCFAF3]/40 border-b border-[#E8E2D5]">
                <tr>
                  <th className="px-5 py-3">Founder</th>
                  <th className="px-5 py-3">Username / Email</th>
                  <th className="px-5 py-3">Access</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Password</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E8E2D5] text-[#29271F]">
                {users.map((u) => {
                  const username = u.email.split("@")[0];
                  const isMe =
                    session?.user?.email?.toLowerCase() === u.email.toLowerCase();
                  return (
                    <tr key={u.id} className="hover:bg-[#FCFAF3]/70">
                      <td className="px-5 py-3.5 font-bold text-[#493020]">
                        {u.name}
                        {isMe && (
                          <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-[#FDF8E2] text-[#A96B13] border border-[#E4BF22]/40">
                            You
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-[#77736A] font-mono">
                        <span className="font-semibold text-[#493020]">{username}</span>
                        <span className="mx-1.5 text-[#D6CEBE]">•</span>
                        <span>{u.email}</span>
                      </td>
                      <td className="px-5 py-3.5">
                        <span className="bg-[#F2EBD8] text-[#493020] border border-[#E8E2D5] px-2 py-0.5 rounded font-bold text-[10px]">
                          {u.role}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 font-semibold text-[#28764A]">
                        Active
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openResetModal(u)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold text-[#493020] bg-[#F2EBD8] hover:bg-[#E8DFC7] border border-[#E8E2D5] transition-colors"
                        >
                          <Key className="w-3 h-3" />
                          <span>Reset Password</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 2: Company Profile */}
      {activeTab === "company" && (
        <div className="bg-white border border-[#E8E2D5] rounded-2xl p-5 shadow-xs max-w-2xl space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E8E2D5]">
            <h3 className="font-bold text-[#29271F] text-sm">
              Business Registration Details
            </h3>
            <span className="text-[10px] font-semibold text-[#493020] bg-[#F2EBD8]/60 px-2 py-0.5 rounded border border-[#493020]/20">
              Verified
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4 text-xs">
            <div>
              <span className="text-[#77736A] block text-[10px] font-bold uppercase mb-1">
                Company Legal Name
              </span>
              <span className="font-bold text-[#29271F] text-sm">
                Vedro Food Products
              </span>
            </div>
            <div>
              <span className="text-[#77736A] block text-[10px] font-bold uppercase mb-1">
                GSTIN Number
              </span>
              <span className="font-mono font-bold text-[#29271F] text-sm">
                27AAAAA0000A1Z5
              </span>
            </div>
            <div>
              <span className="text-[#77736A] block text-[10px] font-bold uppercase mb-1">
                Structure
              </span>
              <span className="font-semibold text-[#29271F]">
                Equal Partnership (3 Founders)
              </span>
            </div>
            <div>
              <span className="text-[#77736A] block text-[10px] font-bold uppercase mb-1">
                Financial Year Cycle
              </span>
              <span className="font-semibold text-[#29271F]">
                April 1 – March 31
              </span>
            </div>
            <div>
              <span className="text-[#77736A] block text-[10px] font-bold uppercase mb-1">
                Founders
              </span>
              <span className="font-semibold text-[#29271F]">
                Vineet Mishra, Vivek, Varunesh
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Tax Codes */}
      {activeTab === "tax" && (
        <div className="bg-white border border-[#E8E2D5] rounded-2xl shadow-xs overflow-hidden">
          <div className="p-3.5 bg-[#FCFAF3] border-b border-[#E8E2D5] text-xs font-bold text-[#77736A]">
            Configured GST Slabs
          </div>
          <table className="w-full text-left text-xs">
            <thead className="text-[10px] text-[#77736A] uppercase bg-[#FCFAF3]/40 border-b border-[#E8E2D5]">
              <tr>
                <th className="px-5 py-3">Tax Slab</th>
                <th className="px-5 py-3">CGST</th>
                <th className="px-5 py-3">SGST</th>
                <th className="px-5 py-3">IGST</th>
                <th className="px-5 py-3">Notes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E8E2D5] text-[#29271F]">
              <tr>
                <td className="px-5 py-3 font-bold">GST 0%</td>
                <td className="px-5 py-3 font-mono">0.0%</td>
                <td className="px-5 py-3 font-mono">0.0%</td>
                <td className="px-5 py-3 font-mono">0.0%</td>
                <td className="px-5 py-3 text-[#77736A]">Exempt staples &amp; raw grains</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-bold">GST 5%</td>
                <td className="px-5 py-3 font-mono">2.5%</td>
                <td className="px-5 py-3 font-mono">2.5%</td>
                <td className="px-5 py-3 font-mono">5.0%</td>
                <td className="px-5 py-3 text-[#77736A]">Mustard oil, jaggery &amp; packaged foods</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-bold">GST 12%</td>
                <td className="px-5 py-3 font-mono">6.0%</td>
                <td className="px-5 py-3 font-mono">6.0%</td>
                <td className="px-5 py-3 font-mono">12.0%</td>
                <td className="px-5 py-3 text-[#77736A]">A2 Desi Cow Ghee &amp; dairy</td>
              </tr>
              <tr>
                <td className="px-5 py-3 font-bold">GST 18%</td>
                <td className="px-5 py-3 font-mono">9.0%</td>
                <td className="px-5 py-3 font-mono">9.0%</td>
                <td className="px-5 py-3 font-mono">18.0%</td>
                <td className="px-5 py-3 text-[#77736A]">Packaging, bottles, jars &amp; logistics</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}

      {/* Tab 4: Activity Log */}
      {activeTab === "audit" && <AuditLogViewer />}

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#493020]/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#E8E2D5]">
            <div className="flex items-center justify-between pb-3 border-b border-[#E8E2D5]">
              <div>
                <h3 className="text-sm font-bold text-[#493020]">
                  Reset Password — {resetTarget.name}
                </h3>
                <p className="text-[11px] text-[#77736A] font-mono">{resetTarget.email}</p>
              </div>
              <button
                type="button"
                onClick={() => setResetTarget(null)}
                className="p-1 text-[#77736A] hover:text-[#29271F] rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-3.5 mt-4">
              {resetError && (
                <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold">
                  {resetError}
                </div>
              )}

              {isResettingSelf && (
                <div>
                  <label className="block text-[11px] font-bold text-[#77736A] uppercase tracking-wider mb-1">
                    Current Password
                  </label>
                  <input
                    type={showPasswords ? "text" : "password"}
                    required
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter current password"
                    className="w-full text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-xl px-3 py-2 text-[#29271F] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#77736A] uppercase tracking-wider mb-1">
                  New Password *
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-xl px-3 py-2 text-[#29271F] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#77736A] uppercase tracking-wider mb-1">
                  Confirm New Password *
                </label>
                <input
                  type={showPasswords ? "text" : "password"}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-xl px-3 py-2 text-[#29271F] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
                />
              </div>

              <button
                type="button"
                onClick={() => setShowPasswords((v) => !v)}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#77736A] hover:text-[#493020]"
              >
                {showPasswords ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                <span>{showPasswords ? "Hide passwords" : "Show passwords"}</span>
              </button>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#E8E2D5]">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-[#77736A] hover:text-[#29271F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={resetting}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-[#493020] bg-[#E4BF22] hover:bg-[#cfac18] rounded-xl disabled:opacity-50"
                >
                  {resetting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{resetting ? "Updating..." : "Update Password"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
