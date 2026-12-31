import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../../lib/auth.js";
import { num, readJson, withApiHandler } from "../../../../../lib/apiHelpers.js";
import { before, measure, suggest } from "../../../../../lib/logic.js";
import { createPlan, getLine } from "../../../../../lib/store.js";

export const POST = withApiHandler(async (req, context) => {
  requireAuth(req, "supervisor");
  const { id } = await context.params;
  const line = (await getLine(id)) || fail(404, "Line not found.");
  if (!line.operations.length || line.operations.some((o) => !o.samples.length)) {
    fail(400, "Every task needs at least one timing.");
  }

  const body = await readJson(req);
  const target =
    body.target !== undefined
      ? num(body.target, 1, 100000, "Target must be above 0.")
      : line.target;
  const lineWithTarget = { ...line, target };

  const { stations, missing } = suggest(lineWithTarget);
  const after = missing.length
    ? { capacity: 0, balance: 0, bottleneck: -1 }
    : measure(lineWithTarget, stations);
  const takt = Math.round(((lineWithTarget.hours * 3600) / target) * 10) / 10;

  const plan = await createPlan({
    lineId: line.id,
    target,
    stations,
    missing,
    before: before(lineWithTarget),
    after,
    takt,
  });

  return NextResponse.json(plan);
});
