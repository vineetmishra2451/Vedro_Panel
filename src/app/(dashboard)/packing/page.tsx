"use client";

import React, { useState, useEffect } from "react";
import {
  PackageCheck,
  Plus,
  Search,
  Filter,
  Layers,
  Sparkles,
  Boxes,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  Clock,
  RotateCcw,
  Trash2,
  Eye,
  X,
  FileSpreadsheet,
  ChevronRight,
  TrendingUp,
  AlertTriangle,
  Loader2,
  Check,
  Package,
  Droplets,
  Award,
} from "lucide-react";
import { KpiCard } from "@/components/shared/kpi-card";
import { MoneyDisplay } from "@/components/shared/money-display";
import { formatINR } from "@/lib/format";
import { PageLoadingState, SyncingIndicator } from "@/components/shared/loading-states";

export default function ProductionAndPackingPage() {
  const [activeTab, setActiveTab] = useState<"batches" | "boms" | "inventory">("batches");
  const [batches, setBatches] = useState<any[]>([]);
  const [metrics, setMetrics] = useState<any>(null);
  const [boms, setBoms] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [locations, setLocations] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Batch Detail Drawer State
  const [selectedBatch, setSelectedBatch] = useState<any | null>(null);

  // Create Batch Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Reversal Modal State
  const [reversalBatch, setReversalBatch] = useState<any | null>(null);
  const [reversalReason, setReversalReason] = useState("");
  const [isReversing, setIsReversing] = useState(false);

  // Feasibility Calculator State
  const [selectedBomForCalc, setSelectedBomForCalc] = useState<string>("");
  const [calcQuantity, setCalcQuantity] = useState<number>(100);
  const [feasibilityResult, setFeasibilityResult] = useState<any | null>(null);
  const [isCheckingFeasibility, setIsCheckingFeasibility] = useState(false);

  // Form state for new batch
  const [batchForm, setBatchForm] = useState({
    productFamily: "Mustard Oil",
    packingDate: new Date().toISOString().split("T")[0],
    locationId: "",
    operatorName: "",
    supplierBatchRef: "",
    expiryDate: "",
    notes: "",
    laborCostRupees: 0,
    otherCostRupees: 0,
    selectedBulkSku: "BULK-OIL-MUSTARD",
    bulkQuantity: 100,
    outputs: [
      { finishedSku: "VED-OIL-1LTR", acceptedQuantity: 70, rejectedQuantity: 0, bulkQtyConsumed: 70 },
      { finishedSku: "VED-OIL-500ML", acceptedQuantity: 60, rejectedQuantity: 0, bulkQtyConsumed: 30 },
    ],
    postImmediately: true,
  });

  const fetchData = async () => {
    try {
      setIsLoading(true);
      const [batchesRes, bomsRes, prodsRes] = await Promise.all([
        fetch("/api/packing?limit=100"),
        fetch("/api/boms"),
        fetch("/api/products"),
      ]);

      if (batchesRes.ok) {
        const bData = await batchesRes.json();
        setBatches(bData.batches || []);
        setMetrics(bData.metrics || null);
      }
      if (bomsRes.ok) {
        const bomData = await bomsRes.json();
        setBoms(bomData.boms || []);
        if (bomData.boms?.length > 0 && !selectedBomForCalc) {
          setSelectedBomForCalc(bomData.boms[0].finishedProductId);
        }
      }
      if (prodsRes.ok) {
        const pData = await prodsRes.json();
        setProducts(pData.products || []);
      }
    } catch (err) {
      console.error("Failed to load packing data:", err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Feasibility Check Runner
  useEffect(() => {
    if (!selectedBomForCalc || calcQuantity <= 0) return;

    const timer = setTimeout(async () => {
      try {
        setIsCheckingFeasibility(true);
        const res = await fetch(`/api/packing/feasibility?productId=${selectedBomForCalc}&quantity=${calcQuantity}`);
        if (res.ok) {
          const data = await res.json();
          setFeasibilityResult(data.feasibility);
        }
      } catch (err) {
        console.error("Feasibility check error:", err);
      } finally {
        setIsCheckingFeasibility(false);
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [selectedBomForCalc, calcQuantity]);

  // Derived product categorizations
  const bulkProducts = products.filter((p) => p.itemType === "BULK_MATERIAL");
  const packagingProducts = products.filter((p) => p.itemType === "PACKAGING_MATERIAL");
  const finishedProducts = products.filter((p) => p.itemType === "FINISHED_GOOD");

  const filteredBatches = batches.filter((b) => {
    const matchesStatus = statusFilter === "ALL" || b.status === statusFilter;
    const matchesSearch =
      !search.trim() ||
      b.batchNumber.toLowerCase().includes(search.toLowerCase()) ||
      b.productFamily.toLowerCase().includes(search.toLowerCase()) ||
      (b.operatorName && b.operatorName.toLowerCase().includes(search.toLowerCase()));
    return matchesStatus && matchesSearch;
  });

  const handleOpenCreateModal = () => {
    const defaultBulk = bulkProducts[0]?.sku || "BULK-OIL-MUSTARD";
    const defaultFin1 = finishedProducts.find((p) => p.sku === "VED-OIL-1LTR")?.sku || finishedProducts[0]?.sku || "";
    const defaultFin2 = finishedProducts.find((p) => p.sku === "VED-OIL-500ML")?.sku || "";

    setBatchForm({
      productFamily: "Mustard Oil",
      packingDate: new Date().toISOString().split("T")[0],
      locationId: locations[0]?.id || "",
      operatorName: "",
      supplierBatchRef: "",
      expiryDate: "",
      notes: "",
      laborCostRupees: 500,
      otherCostRupees: 0,
      selectedBulkSku: defaultBulk,
      bulkQuantity: 100,
      outputs: [
        { finishedSku: defaultFin1, acceptedQuantity: 70, rejectedQuantity: 0, bulkQtyConsumed: 70 },
        ...(defaultFin2 ? [{ finishedSku: defaultFin2, acceptedQuantity: 60, rejectedQuantity: 0, bulkQtyConsumed: 30 }] : []),
      ],
      postImmediately: true,
    });
    setFormError("");
    setIsCreateModalOpen(true);
  };

  const handleCreateBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError("");

    try {
      setIsSubmitting(true);

      const bulkProd = products.find((p) => p.sku === batchForm.selectedBulkSku);
      if (!bulkProd) {
        throw new Error("Selected bulk material was not found");
      }

      // Check outputs
      const resolvedOutputs = [];
      let totalBulkAssigned = 0;

      for (const o of batchForm.outputs) {
        const finProd = products.find((p) => p.sku === o.finishedSku);
        if (!finProd) continue;
        const accepted = parseInt(String(o.acceptedQuantity)) || 0;
        const rejected = parseInt(String(o.rejectedQuantity)) || 0;
        const consumed = parseFloat(String(o.bulkQtyConsumed)) || 0;
        totalBulkAssigned += consumed;

        resolvedOutputs.push({
          finishedProductId: finProd.id,
          plannedQuantity: accepted + rejected,
          acceptedQuantity: accepted,
          rejectedQuantity: rejected,
          bulkQtyConsumed: consumed,
        });
      }

      if (resolvedOutputs.length === 0) {
        throw new Error("Please add at least one finished goods output line");
      }

      // Generate Packaging Consumptions automatically based on BOMs
      const packagingMap = new Map<string, { expected: number; actual: number }>();
      for (const out of resolvedOutputs) {
        const bom = boms.find((b) => b.finishedProductId === out.finishedProductId);
        if (bom) {
          for (const line of bom.lines) {
            if (!line.isBulkMaterial) {
              const compId = line.componentProductId;
              const needed = Math.round(line.quantity * out.acceptedQuantity);
              const existing = packagingMap.get(compId) || { expected: 0, actual: 0 };
              existing.expected += needed;
              existing.actual += needed;
              packagingMap.set(compId, existing);
            }
          }
        }
      }

      const packagingConsumptions = Array.from(packagingMap.entries()).map(([pkgId, counts]) => ({
        packagingProductId: pkgId,
        expectedQuantity: counts.expected,
        actualQuantity: counts.actual,
        wastedQuantity: 0,
      }));

      // Default storage location fallback if not picked
      let targetLocationId = batchForm.locationId;
      if (!targetLocationId) {
        const loc = await fetch("/api/products").then((r) => r.json());
        targetLocationId = loc.products[0]?.inventoryMovements?.[0]?.locationId || "cmvmp91o5000svfscvdu628ho";
      }

      const payload = {
        productFamily: batchForm.productFamily,
        packingDate: batchForm.packingDate,
        locationId: targetLocationId,
        operatorName: batchForm.operatorName || undefined,
        supplierBatchRef: batchForm.supplierBatchRef || undefined,
        expiryDate: batchForm.expiryDate || undefined,
        notes: batchForm.notes || undefined,
        laborCostRupees: parseFloat(String(batchForm.laborCostRupees)) || 0,
        otherCostRupees: parseFloat(String(batchForm.otherCostRupees)) || 0,
        inputs: [
          {
            bulkProductId: bulkProd.id,
            plannedQuantity: parseFloat(String(batchForm.bulkQuantity)) || 100,
            actualQuantity: parseFloat(String(batchForm.bulkQuantity)) || 100,
            unit: bulkProd.unit,
            unitCostRupees: bulkProd.costPricePaise / 100,
          },
        ],
        outputs: resolvedOutputs,
        packagingConsumptions,
        postImmediately: batchForm.postImmediately,
      };

      const res = await fetch("/api/packing", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Failed to create packing batch");
      }

      setSuccessMessage(data.message || `Packing batch ${data.batch.batchNumber} created!`);
      setIsCreateModalOpen(false);
      fetchData();
      setTimeout(() => setSuccessMessage(""), 5000);
    } catch (err: any) {
      console.error("Create batch error:", err);
      setFormError(err.message || "Could not create packing batch");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePostDraftBatch = async (batchId: string) => {
    try {
      const res = await fetch(`/api/packing/${batchId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "POST" }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to post batch");
        return;
      }
      setSuccessMessage(`Batch ${data.batch.batchNumber} posted to inventory and ledger!`);
      setSelectedBatch(null);
      fetchData();
      setTimeout(() => setSuccessMessage(""), 5000);
    } catch (err) {
      console.error("Post draft error:", err);
    }
  };

  const handleReverseBatchSubmit = async () => {
    if (!reversalBatch) return;
    try {
      setIsReversing(true);
      const res = await fetch(`/api/packing/${reversalBatch.id}/reverse`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reversalReason || "Compensating reversal" }),
      });
      const data = await res.json();
      if (!res.ok) {
        alert(data.error || "Failed to reverse batch");
        return;
      }
      setSuccessMessage(`Batch ${reversalBatch.batchNumber} reversed successfully.`);
      setReversalBatch(null);
      setSelectedBatch(null);
      fetchData();
      setTimeout(() => setSuccessMessage(""), 5000);
    } catch (err) {
      console.error("Reversal error:", err);
    } finally {
      setIsReversing(false);
    }
  };

  if (isLoading && batches.length === 0 && products.length === 0 && boms.length === 0) {
    return (
      <PageLoadingState
        title="Loading production & packing..."
        subtitle="Fetching repacking batches, BOM recipes, and bulk & packaging inventory"
        cards={4}
        rows={5}
      />
    );
  }

  return (
    <div className="space-y-6 vedro-fade-in">
      {/* 1. Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center flex-wrap gap-2 mb-1">
            <span className="text-xs font-bold text-[#493020] uppercase tracking-wider">
              Production Operations
            </span>
            <span className="text-[#77736A] text-xs">•</span>
            <span className="text-xs text-[#77736A]">
              Bulk Materials → Packaging → Retail SKUs
            </span>
            {isLoading && <SyncingIndicator label="Refreshing packing data..." />}
          </div>
          <h2 className="text-2xl font-bold tracking-tight text-[#29271F]">
            Production & Packing
          </h2>
          <p className="text-xs text-[#77736A] mt-0.5">
            Manage repacking batches, bill-of-materials (BOM) formulas, bulk & packaging inventory consumption, and actual unit costing.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleOpenCreateModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#493020] bg-[#E4BF22] hover:bg-[#cfac18] font-bold rounded-lg transition-colors shadow-xs"
          >
            <Plus className="w-4 h-4" />
            <span>Create Packing Batch</span>
          </button>
        </div>
      </div>

      {successMessage && (
        <div className="bg-[#F2EBD8]/60 border border-[#493020]/30 text-[#493020] text-xs font-semibold px-4 py-2.5 rounded-lg flex items-center gap-2 animate-in fade-in">
          <CheckCircle2 className="w-4 h-4 text-[#493020] shrink-0" />
          <span>{successMessage}</span>
        </div>
      )}

      {/* 2. Top KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <KpiCard
          title="Total Batches"
          value={metrics?.totalBatches || batches.length}
          format="number"
          subtext={`${metrics?.postedBatches || 0} Posted • ${metrics?.draftBatches || 0} Draft`}
          icon={<PackageCheck className="w-4 h-4 text-[#493020]" />}
        />
        <KpiCard
          title="Units Packed"
          value={metrics?.totalUnitsPacked || 0}
          format="number"
          subtext="Finished Goods Output"
          icon={<Boxes className="w-4 h-4 text-[#493020]" />}
        />
        <KpiCard
          title="Bulk Consumed"
          textValue={`${metrics?.totalBulkConsumed || 0} L / kg`}
          subtext="Oil, Ghee & Jaggery"
          icon={<Droplets className="w-4 h-4 text-[#493020]" />}
        />
        <KpiCard
          title="Total Packing Cost"
          value={metrics?.totalBatchCostPaise ? metrics.totalBatchCostPaise / 100 : 0}
          format="currency"
          subtext="Materials + Packaging + Labor"
          icon={<TrendingUp className="w-4 h-4 text-[#493020]" />}
        />
        <KpiCard
          title="Avg Finished Cost"
          value={metrics?.avgCostPerUnitPaise ? metrics.avgCostPerUnitPaise / 100 : 0}
          format="currency"
          subtext="Per Finished Retail Unit"
          icon={<Award className="w-4 h-4 text-[#493020]" />}
        />
      </div>

      {/* 3. Navigation Tabs */}
      <div className="flex items-center gap-1 border-b border-[#E8E2D5] text-xs font-bold text-[#77736A]">
        <button
          onClick={() => setActiveTab("batches")}
          className={`pb-2.5 px-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === "batches"
              ? "border-[#493020] text-[#493020]"
              : "border-transparent hover:text-[#29271F]"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>Packing Batches ({batches.length})</span>
        </button>

        <button
          onClick={() => setActiveTab("boms")}
          className={`pb-2.5 px-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === "boms"
              ? "border-[#493020] text-[#493020]"
              : "border-transparent hover:text-[#29271F]"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>Bills of Materials (BOM) & Calculator</span>
        </button>

        <button
          onClick={() => setActiveTab("inventory")}
          className={`pb-2.5 px-3 border-b-2 transition-colors flex items-center gap-1.5 ${
            activeTab === "inventory"
              ? "border-[#493020] text-[#493020]"
              : "border-transparent hover:text-[#29271F]"
          }`}
        >
          <Package className="w-3.5 h-3.5" />
          <span>Bulk & Packaging Inventory</span>
        </button>
      </div>

      {/* TAB 1: Packing Batches History */}
      {activeTab === "batches" && (
        <div className="space-y-4">
          {/* Filters & Search */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-xl border border-[#E8E2D5]">
            <div className="relative w-full sm:w-72">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-[#77736A]" />
              <input
                type="text"
                placeholder="Search batch # or product family..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-lg pl-8 pr-3 py-1.5 text-[#29271F] focus:outline-none focus:ring-1 focus:ring-[#E4BF22]"
              />
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <span className="text-[11px] font-bold text-[#77736A] uppercase">Status:</span>
              {["ALL", "POSTED", "DRAFT", "REVERSED"].map((st) => (
                <button
                  key={st}
                  onClick={() => setStatusFilter(st)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-bold transition-colors ${
                    statusFilter === st
                      ? "bg-[#493020] text-white"
                      : "bg-[#FCFAF3] text-[#77736A] hover:bg-[#F2EBD8]"
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {/* Batches Table */}
          <div className="bg-white rounded-xl border border-[#E8E2D5] overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#FCFAF3] text-[#77736A] font-bold uppercase text-[10px] border-b border-[#E8E2D5]">
                  <tr>
                    <th className="py-2.5 px-4">Batch Number</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Family</th>
                    <th className="py-2.5 px-3">Bulk Consumed</th>
                    <th className="py-2.5 px-3">Units Packed</th>
                    <th className="py-2.5 px-3">Total Cost</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EBE1]">
                  {isLoading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-xs text-[#77736A]">
                        <Loader2 className="w-6 h-6 animate-spin text-[#E4BF22] mx-auto mb-2" />
                        <span>Loading packing batches...</span>
                      </td>
                    </tr>
                  ) : filteredBatches.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-xs text-[#77736A]">
                        No packing batches found. Click "+ Create Packing Batch" to record production.
                      </td>
                    </tr>
                  ) : (
                    filteredBatches.map((b) => {
                      const totalUnits = b.outputs.reduce((s: number, o: any) => s + o.acceptedQuantity, 0);
                      const bulkConsumed = b.inputs.reduce((s: number, i: any) => s + i.actualQuantity, 0);
                      const bulkUnit = b.inputs[0]?.unit || "L";

                      return (
                        <tr
                          key={b.id}
                          className="hover:bg-[#FCFAF3] transition-colors cursor-pointer"
                          onClick={() => setSelectedBatch(b)}
                        >
                          <td className="py-3 px-4 font-mono font-bold text-[#493020]">
                            {b.batchNumber}
                          </td>
                          <td className="py-3 px-3 text-[#77736A]">
                            {new Date(b.packingDate).toLocaleDateString("en-IN", {
                              day: "numeric",
                              month: "short",
                              year: "numeric",
                            })}
                          </td>
                          <td className="py-3 px-3 font-semibold text-[#29271F]">
                            {b.productFamily}
                          </td>
                          <td className="py-3 px-3 font-bold text-[#493020]">
                            {bulkConsumed} {bulkUnit}
                          </td>
                          <td className="py-3 px-3 font-bold text-emerald-800">
                            {totalUnits} units
                          </td>
                          <td className="py-3 px-3 font-mono">
                            <MoneyDisplay paise={b.totalBatchCostPaise} />
                          </td>
                          <td className="py-3 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                b.status === "POSTED"
                                  ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                                  : b.status === "DRAFT"
                                  ? "bg-amber-50 text-amber-800 border border-amber-200"
                                  : "bg-rose-50 text-rose-800 border border-rose-200"
                              }`}
                            >
                              {b.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedBatch(b);
                              }}
                              className="text-xs font-semibold text-[#493020] hover:underline inline-flex items-center gap-1"
                            >
                              <span>Traceability</span>
                              <ChevronRight className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Bills of Materials & Calculator */}
      {activeTab === "boms" && (
        <div className="space-y-6">
          {/* Feasibility & Production Calculator Widget */}
          <div className="bg-gradient-to-br from-[#493020] to-[#342217] text-[#FCFAF3] rounded-2xl p-6 shadow-md border border-[#3b2619]">
            <div className="flex items-center gap-2 text-xs font-bold text-[#E4BF22] uppercase tracking-wider mb-1">
              <Sparkles className="w-4 h-4" /> Live Production Feasibility Calculator
            </div>
            <h3 className="text-lg font-bold">Estimate Packing Capacity from Current Inventory</h3>
            <p className="text-xs text-[#E8E2D5]/80 max-w-xl mt-0.5 mb-4">
              Select a finished retail SKU and target packing quantity. The system automatically inspects your warehouse stock for bulk liquid and packaging components.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#382417] p-3.5 rounded-xl border border-[#4d3221]">
              <div>
                <label className="block text-[11px] font-bold text-[#E8E2D5] mb-1">Target Finished SKU</label>
                <select
                  value={selectedBomForCalc}
                  onChange={(e) => setSelectedBomForCalc(e.target.value)}
                  className="w-full text-xs bg-[#493020] border border-[#5d3f2b] rounded-lg p-2 text-white focus:outline-none"
                >
                  {boms.map((b) => (
                    <option key={b.finishedProductId} value={b.finishedProductId}>
                      {b.finishedProduct.name} ({b.finishedProduct.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#E8E2D5] mb-1">Target Units to Pack</label>
                <input
                  type="number"
                  min="1"
                  value={calcQuantity}
                  onChange={(e) => setCalcQuantity(parseInt(e.target.value) || 0)}
                  className="w-full text-xs bg-[#493020] border border-[#5d3f2b] rounded-lg p-2 text-white focus:outline-none"
                />
              </div>

              <div className="flex flex-col justify-end">
                {feasibilityResult && (
                  <div
                    className={`p-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                      feasibilityResult.isFeasible
                        ? "bg-emerald-950 text-emerald-300 border border-emerald-800"
                        : "bg-rose-950 text-rose-300 border border-rose-800"
                    }`}
                  >
                    {feasibilityResult.isFeasible ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                        <span>Ready to Pack {calcQuantity} units!</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4 text-rose-400" />
                        <span>Shortage in {feasibilityResult.shortages.length} components</span>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Component breakdown */}
            {feasibilityResult && (
              <div className="mt-4 pt-3 border-t border-[#4d3221]">
                <div className="text-[11px] font-bold text-[#E8E2D5] mb-2 uppercase">BOM Component Breakdown:</div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                  {feasibilityResult.components.map((c: any) => (
                    <div
                      key={c.componentProductId}
                      className={`p-2.5 rounded-xl border ${
                        c.isSufficient
                          ? "bg-[#422c1e] border-[#5d3f2b]"
                          : "bg-rose-950/60 border-rose-800 text-rose-200"
                      }`}
                    >
                      <div className="text-[10px] text-[#E8E2D5]/70 truncate">{c.componentName}</div>
                      <div className="font-bold mt-0.5">
                        Need: {c.totalRequired} {c.unit}
                      </div>
                      <div className="text-[10px] text-[#E8E2D5]/80">
                        Available: {c.availableStock} {c.unit}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Active BOM Cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {boms.map((b) => (
              <div key={b.id} className="bg-white rounded-xl border border-[#E8E2D5] p-5 shadow-xs space-y-3">
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-bold text-[#E4BF22] bg-[#493020] px-2 py-0.5 rounded uppercase">
                      BOM v{b.version}
                    </span>
                    <h4 className="text-sm font-bold text-[#29271F] mt-1">{b.finishedProduct.name}</h4>
                    <p className="text-xs font-mono text-[#77736A]">{b.finishedProduct.sku}</p>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-[#77736A] uppercase block">Est. Material Cost</span>
                    <span className="text-sm font-bold text-[#493020] font-mono">
                      <MoneyDisplay paise={b.estimatedUnitCostPaise} />
                    </span>
                  </div>
                </div>

                <div className="border-t border-[#F0EBE1] pt-3">
                  <div className="text-[10px] font-bold text-[#77736A] uppercase mb-1.5">Recipe Components:</div>
                  <div className="space-y-1.5">
                    {b.lines.map((l: any) => (
                      <div key={l.id} className="flex items-center justify-between text-xs py-1 border-b border-[#FAF7F2] last:border-0">
                        <span className="text-[#29271F]">
                          {l.componentProduct.name} ({l.componentProduct.sku})
                        </span>
                        <span className="font-mono font-bold text-[#493020]">
                          {l.quantity} {l.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: Bulk & Packaging Inventory */}
      {activeTab === "inventory" && (
        <div className="space-y-6">
          {/* Bulk Materials Section */}
          <div className="bg-white rounded-xl border border-[#E8E2D5] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#F0EBE1] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#493020] flex items-center gap-2">
                  <Droplets className="w-4 h-4 text-[#E4BF22]" /> Bulk Raw Materials (Oils, Ghee, Jaggery)
                </h3>
                <p className="text-xs text-[#77736A]">
                  Raw liquid materials purchased from vendors, awaiting retail packing into branded SKUs.
                </p>
              </div>
              <span className="text-xs font-bold text-[#493020] bg-[#FCFAF3] px-3 py-1 rounded-lg border border-[#E8E2D5]">
                {bulkProducts.length} Bulk SKUs
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {bulkProducts.map((p) => (
                <div key={p.id} className="bg-[#FCFAF3] p-4 rounded-xl border border-[#E8E2D5] space-y-2">
                  <div className="text-xs font-bold text-[#493020]">{p.name}</div>
                  <div className="text-[11px] font-mono text-[#77736A]">{p.sku}</div>
                  <div className="flex items-baseline justify-between pt-2 border-t border-[#E8E2D5]">
                    <div>
                      <span className="text-[10px] text-[#77736A] uppercase block">In Stock</span>
                      <span className="text-xl font-bold text-[#493020]">
                        {p.availableStock} {p.unit}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-[#77736A] uppercase block">Purchase Rate</span>
                      <span className="text-xs font-bold font-mono">
                        ₹{(p.costPricePaise / 100).toLocaleString("en-IN")}/{p.unit}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Packaging Materials Section */}
          <div className="bg-white rounded-xl border border-[#E8E2D5] p-5 shadow-xs space-y-4">
            <div className="flex items-center justify-between border-b border-[#F0EBE1] pb-3">
              <div>
                <h3 className="text-base font-bold text-[#493020] flex items-center gap-2">
                  <Package className="w-4 h-4 text-[#E4BF22]" /> Packaging Materials (Containers, Caps, Seals, Labels)
                </h3>
                <p className="text-xs text-[#77736A]">
                  Component stock tracked independently and consumed during packing batches.
                </p>
              </div>
              <span className="text-xs font-bold text-[#493020] bg-[#FCFAF3] px-3 py-1 rounded-lg border border-[#E8E2D5]">
                {packagingProducts.length} Component SKUs
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {packagingProducts.map((p) => (
                <div key={p.id} className="bg-[#FCFAF3] p-3 rounded-xl border border-[#E8E2D5] space-y-1">
                  <div className="text-xs font-bold text-[#29271F] truncate" title={p.name}>
                    {p.name}
                  </div>
                  <div className="text-[10px] font-mono text-[#77736A]">{p.sku}</div>
                  <div className="flex items-center justify-between pt-1 text-xs">
                    <span className="font-bold text-[#493020]">{p.availableStock} pcs</span>
                    <span className="font-mono text-[11px] text-[#77736A]">₹{(p.costPricePaise / 100).toFixed(2)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 4. Batch Traceability Drawer */}
      {selectedBatch && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#493020]/50 backdrop-blur-xs animate-in fade-in">
          <div className="w-full max-w-xl bg-white h-full shadow-2xl flex flex-col border-l border-[#E8E2D5] overflow-y-auto">
            {/* Drawer Header */}
            <div className="p-5 border-b border-[#E8E2D5] bg-[#FCFAF3] flex items-center justify-between sticky top-0 z-10">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-base text-[#493020]">
                    {selectedBatch.batchNumber}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      selectedBatch.status === "POSTED"
                        ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                        : selectedBatch.status === "DRAFT"
                        ? "bg-amber-50 text-amber-800 border border-amber-200"
                        : "bg-rose-50 text-rose-800 border border-rose-200"
                    }`}
                  >
                    {selectedBatch.status}
                  </span>
                </div>
                <p className="text-xs text-[#77736A]">
                  Packed on {new Date(selectedBatch.packingDate).toLocaleDateString("en-IN")} • {selectedBatch.productFamily}
                </p>
              </div>

              <button
                onClick={() => setSelectedBatch(null)}
                className="p-1.5 text-[#77736A] hover:text-[#29271F] rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="p-5 space-y-6 flex-1 text-xs">
              {/* Cost Summary Card */}
              <div className="bg-[#FCFAF3] p-4 rounded-xl border border-[#E8E2D5] space-y-2">
                <div className="text-[11px] font-bold text-[#77736A] uppercase">Actual Batch Costing</div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div>
                    <span className="text-[#77736A] block">Bulk Material:</span>
                    <span className="font-bold font-mono"><MoneyDisplay paise={selectedBatch.bulkMaterialCostPaise} /></span>
                  </div>
                  <div>
                    <span className="text-[#77736A] block">Packaging Components:</span>
                    <span className="font-bold font-mono"><MoneyDisplay paise={selectedBatch.packagingCostPaise} /></span>
                  </div>
                  <div>
                    <span className="text-[#77736A] block">Direct Packing Labor:</span>
                    <span className="font-bold font-mono"><MoneyDisplay paise={selectedBatch.laborCostPaise} /></span>
                  </div>
                  <div>
                    <span className="text-[#77736A] block">Total Batch Cost:</span>
                    <span className="font-bold font-mono text-[#493020] text-sm"><MoneyDisplay paise={selectedBatch.totalBatchCostPaise} /></span>
                  </div>
                </div>
              </div>

              {/* Bulk Consumed */}
              <div className="space-y-2">
                <div className="font-bold text-[#493020] uppercase text-[11px] flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-[#E4BF22]" /> Bulk Raw Material Consumed
                </div>
                <div className="space-y-1.5">
                  {selectedBatch.inputs.map((i: any) => (
                    <div key={i.id} className="p-3 bg-white border border-[#E8E2D5] rounded-lg flex items-center justify-between">
                      <div>
                        <div className="font-bold text-[#29271F]">{i.bulkProduct.name}</div>
                        <div className="font-mono text-[#77736A] text-[10px]">{i.bulkProduct.sku}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-[#493020]">{i.actualQuantity} {i.unit}</div>
                        <div className="font-mono text-[#77736A] text-[10px]"><MoneyDisplay paise={i.totalCostPaise} /></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Finished Goods Output */}
              <div className="space-y-2">
                <div className="font-bold text-[#493020] uppercase text-[11px] flex items-center gap-1.5">
                  <Boxes className="w-3.5 h-3.5 text-[#E4BF22]" /> Finished Goods Produced & Allocated Unit Costs
                </div>
                <div className="space-y-1.5">
                  {selectedBatch.outputs.map((o: any) => (
                    <div key={o.id} className="p-3 bg-white border border-[#E8E2D5] rounded-lg flex items-center justify-between">
                      <div>
                        <div className="font-bold text-[#29271F]">{o.finishedProduct.name}</div>
                        <div className="font-mono text-[#77736A] text-[10px]">{o.finishedProduct.sku} • Lot: {o.lotNumber}</div>
                      </div>
                      <div className="text-right">
                        <div className="font-bold text-emerald-800">{o.acceptedQuantity} units</div>
                        <div className="font-mono text-[#77736A] text-[10px]">Cost: ₹{(o.unitCostPaise / 100).toFixed(2)}/unit</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Packaging Consumed */}
              <div className="space-y-2">
                <div className="font-bold text-[#493020] uppercase text-[11px] flex items-center gap-1.5">
                  <Package className="w-3.5 h-3.5 text-[#E4BF22]" /> Packaging Materials Used
                </div>
                <div className="space-y-1">
                  {selectedBatch.packagingConsumptions.map((p: any) => (
                    <div key={p.id} className="p-2.5 bg-white border border-[#E8E2D5] rounded-lg flex items-center justify-between text-xs">
                      <div>
                        <span className="font-medium text-[#29271F]">{p.packagingProduct.name}</span>
                        <span className="text-[#77736A] font-mono text-[10px] block">{p.packagingProduct.sku}</span>
                      </div>
                      <span className="font-bold text-[#493020]">{p.actualQuantity} pcs</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 border-t border-[#E8E2D5] bg-[#FCFAF3] flex items-center justify-between">
              {selectedBatch.status === "DRAFT" ? (
                <button
                  onClick={() => handlePostDraftBatch(selectedBatch.id)}
                  className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#493020] text-white font-bold rounded-xl text-xs hover:bg-[#3b2619]"
                >
                  <Check className="w-4 h-4" /> Post Batch to Inventory & Ledger
                </button>
              ) : selectedBatch.status === "POSTED" ? (
                <button
                  onClick={() => setReversalBatch(selectedBatch)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Reverse Batch
                </button>
              ) : (
                <span className="text-xs text-[#77736A]">Batch is {selectedBatch.status}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 5. Create Packing Batch Wizard Modal */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#493020]/50 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-[#E8E2D5] overflow-hidden">
            <div className="p-4 border-b border-[#E8E2D5] bg-[#FCFAF3] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-[#E4BF22]" />
                <h3 className="text-base font-bold text-[#493020]">New Production & Packing Batch</h3>
              </div>
              <button onClick={() => setIsCreateModalOpen(false)} className="text-[#77736A] hover:text-[#29271F]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateBatchSubmit} className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
              {formError && (
                <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  {formError}
                </div>
              )}

              {/* Row 1: Batch Info */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-[#493020] mb-1">Product Family</label>
                  <select
                    value={batchForm.productFamily}
                    onChange={(e) => setBatchForm({ ...batchForm, productFamily: e.target.value })}
                    className="w-full bg-[#FCFAF3] border border-[#E8E2D5] rounded-lg p-2 text-xs"
                  >
                    <option value="Mustard Oil">Mustard Oil</option>
                    <option value="A2 Ghee">A2 Ghee</option>
                    <option value="Organic Jaggery">Organic Jaggery</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-[#493020] mb-1">Packing Date</label>
                  <input
                    type="date"
                    value={batchForm.packingDate}
                    onChange={(e) => setBatchForm({ ...batchForm, packingDate: e.target.value })}
                    className="w-full bg-[#FCFAF3] border border-[#E8E2D5] rounded-lg p-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block font-bold text-[#493020] mb-1">Operator / Supervisor</label>
                  <input
                    type="text"
                    placeholder="e.g. Ramesh Kumar"
                    value={batchForm.operatorName}
                    onChange={(e) => setBatchForm({ ...batchForm, operatorName: e.target.value })}
                    className="w-full bg-[#FCFAF3] border border-[#E8E2D5] rounded-lg p-2 text-xs"
                  />
                </div>
              </div>

              {/* Bulk Material Source */}
              <div className="bg-[#FCFAF3] p-4 rounded-xl border border-[#E8E2D5] space-y-3">
                <div className="font-bold text-[#493020] uppercase text-[11px] flex items-center gap-1.5">
                  <Droplets className="w-3.5 h-3.5 text-[#E4BF22]" /> 1. Bulk Raw Material Input
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[#77736A] mb-1">Select Bulk SKU</label>
                    <select
                      value={batchForm.selectedBulkSku}
                      onChange={(e) => setBatchForm({ ...batchForm, selectedBulkSku: e.target.value })}
                      className="w-full bg-white border border-[#E8E2D5] rounded-lg p-2 text-xs"
                    >
                      {bulkProducts.map((p) => (
                        <option key={p.sku} value={p.sku}>
                          {p.name} ({p.availableStock} {p.unit} in stock)
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[#77736A] mb-1">Quantity to Consume (L / kg)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={batchForm.bulkQuantity}
                      onChange={(e) => setBatchForm({ ...batchForm, bulkQuantity: parseFloat(e.target.value) || 0 })}
                      className="w-full bg-white border border-[#E8E2D5] rounded-lg p-2 text-xs font-bold"
                    />
                  </div>
                </div>
              </div>

              {/* Finished Retail SKUs Output */}
              <div className="bg-[#FCFAF3] p-4 rounded-xl border border-[#E8E2D5] space-y-3">
                <div className="font-bold text-[#493020] uppercase text-[11px] flex items-center justify-between">
                  <span className="flex items-center gap-1.5">
                    <Boxes className="w-3.5 h-3.5 text-[#E4BF22]" /> 2. Retail SKUs Produced
                  </span>
                  <span className="text-[10px] text-[#77736A]">Total Output must match Bulk Qty</span>
                </div>

                <div className="space-y-2">
                  {batchForm.outputs.map((out, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 bg-white p-2.5 rounded-lg border border-[#E8E2D5] items-center">
                      <div className="col-span-5">
                        <select
                          value={out.finishedSku}
                          onChange={(e) => {
                            const newOut = [...batchForm.outputs];
                            newOut[idx].finishedSku = e.target.value;
                            setBatchForm({ ...batchForm, outputs: newOut });
                          }}
                          className="w-full bg-[#FCFAF3] border border-[#E8E2D5] rounded p-1.5 text-xs"
                        >
                          {finishedProducts.map((p) => (
                            <option key={p.sku} value={p.sku}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="col-span-3">
                        <input
                          type="number"
                          placeholder="Units"
                          value={out.acceptedQuantity}
                          onChange={(e) => {
                            const newOut = [...batchForm.outputs];
                            newOut[idx].acceptedQuantity = parseInt(e.target.value) || 0;
                            setBatchForm({ ...batchForm, outputs: newOut });
                          }}
                          className="w-full bg-[#FCFAF3] border border-[#E8E2D5] rounded p-1.5 text-xs font-bold"
                        />
                      </div>

                      <div className="col-span-3">
                        <input
                          type="number"
                          placeholder="Bulk L used"
                          value={out.bulkQtyConsumed}
                          onChange={(e) => {
                            const newOut = [...batchForm.outputs];
                            newOut[idx].bulkQtyConsumed = parseFloat(e.target.value) || 0;
                            setBatchForm({ ...batchForm, outputs: newOut });
                          }}
                          className="w-full bg-[#FCFAF3] border border-[#E8E2D5] rounded p-1.5 text-xs font-bold"
                        />
                      </div>

                      <div className="col-span-1 text-center">
                        {batchForm.outputs.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              const newOut = batchForm.outputs.filter((_, i) => i !== idx);
                              setBatchForm({ ...batchForm, outputs: newOut });
                            }}
                            className="text-rose-600 hover:text-rose-800"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setBatchForm({
                      ...batchForm,
                      outputs: [
                        ...batchForm.outputs,
                        { finishedSku: finishedProducts[0]?.sku || "", acceptedQuantity: 10, rejectedQuantity: 0, bulkQtyConsumed: 10 },
                      ],
                    });
                  }}
                  className="text-xs font-bold text-[#493020] hover:underline inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Another SKU Size
                </button>
              </div>

              {/* Direct Packing Labor & Options */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-[#493020] mb-1">Direct Packing Labor (₹)</label>
                  <input
                    type="number"
                    value={batchForm.laborCostRupees}
                    onChange={(e) => setBatchForm({ ...batchForm, laborCostRupees: parseFloat(e.target.value) || 0 })}
                    className="w-full bg-[#FCFAF3] border border-[#E8E2D5] rounded-lg p-2 text-xs font-bold"
                  />
                </div>

                <div className="flex items-center gap-2 pt-6">
                  <input
                    type="checkbox"
                    id="postImmediately"
                    checked={batchForm.postImmediately}
                    onChange={(e) => setBatchForm({ ...batchForm, postImmediately: e.target.checked })}
                    className="rounded text-[#493020] focus:ring-[#E4BF22]"
                  />
                  <label htmlFor="postImmediately" className="font-bold text-[#493020] cursor-pointer">
                    Post to inventory & accounting immediately
                  </label>
                </div>
              </div>

              {/* Modal Actions */}
              <div className="pt-4 border-t border-[#E8E2D5] flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  onClick={() => setIsCreateModalOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-[#77736A] hover:text-[#29271F]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 px-6 py-2.5 text-xs font-bold text-[#493020] bg-[#E4BF22] hover:bg-[#cfac18] rounded-xl shadow-xs disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>{isSubmitting ? "Processing..." : batchForm.postImmediately ? "Post Packing Batch" : "Save as Draft"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 6. Batch Reversal Confirmation Modal */}
      {reversalBatch && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#493020]/50 backdrop-blur-xs">
          <div className="bg-white rounded-xl max-w-sm w-full p-5 shadow-xl border border-[#E8E2D5] space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full bg-rose-100 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5 text-rose-700" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-[#29271F]">Reverse Packing Batch?</h3>
                <p className="text-[11px] text-[#77736A]">Compensating reversal transaction</p>
              </div>
            </div>

            <p className="text-xs text-[#29271F] leading-relaxed">
              Reversing batch <strong>{reversalBatch.batchNumber}</strong> will restore consumed bulk material and packaging back to inventory, deduct finished goods stock, and reverse the ledger entry.
            </p>

            <div>
              <label className="block text-[11px] font-bold text-[#493020] mb-1">Reason for Reversal:</label>
              <input
                type="text"
                placeholder="e.g. Labelling defect, entry error"
                value={reversalReason}
                onChange={(e) => setReversalReason(e.target.value)}
                className="w-full text-xs bg-[#FCFAF3] border border-[#E8E2D5] rounded-lg p-2"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#E8E2D5]">
              <button
                type="button"
                onClick={() => setReversalBatch(null)}
                className="px-3 py-1.5 text-xs font-semibold text-[#77736A]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleReverseBatchSubmit}
                disabled={isReversing}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-lg shadow-xs disabled:opacity-50"
              >
                {isReversing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{isReversing ? "Reversing..." : "Confirm Reversal"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
