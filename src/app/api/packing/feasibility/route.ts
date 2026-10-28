import { NextResponse } from "next/server";
import { checkPackingFeasibility } from "@/lib/packing-service";
import { startPerf, withPerfHeaders } from "@/lib/perf";

export async function GET(req: Request) {
  const perf = startPerf("GET_PACKING_FEASIBILITY", req);
  try {
    const { searchParams } = new URL(req.url);
    const finishedProductId = searchParams.get("productId") || searchParams.get("finishedProductId");
    const quantityParam = parseInt(searchParams.get("quantity") || "1");
    const locationId = searchParams.get("locationId") || undefined;

    if (!finishedProductId) {
      return withPerfHeaders(
        NextResponse.json({ error: "finishedProductId query parameter is required" }, { status: 400 }),
        perf,
        400
      );
    }

    const quantity = isNaN(quantityParam) || quantityParam < 1 ? 1 : quantityParam;
    const feasibility = await checkPackingFeasibility(finishedProductId, quantity, locationId);

    return withPerfHeaders(NextResponse.json({ feasibility }), perf, 200);
  } catch (error: any) {
    console.error("Error checking packing feasibility:", error);
    return withPerfHeaders(
      NextResponse.json({ error: error.message || "Failed to check packing feasibility" }, { status: 400 }),
      perf,
      400
    );
  }
}
