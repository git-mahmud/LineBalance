import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../../lib/auth.js";
import { withApiHandler } from "../../../../../lib/apiHelpers.js";
import { getLine, listPlans } from "../../../../../lib/store.js";

export const GET = withApiHandler(async (req, context) => {
  requireAuth(req);
  const { id } = await context.params;
  const line = (await getLine(id)) || fail(404, "Line not found.");
  const plans = await listPlans(line.id, 10);
  const activePlan = plans.find((p) => p.status === "accepted") || null;
  return NextResponse.json({ activePlan, plans });
});
