import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../lib/auth.js";
import { readJson, withApiHandler } from "../../../../lib/apiHelpers.js";
import { measure, valid } from "../../../../lib/logic.js";
import { decidePlan, getLine, getPlan } from "../../../../lib/store.js";

export const PATCH = withApiHandler(async (req, context) => {
  const user = requireAuth(req, "supervisor");
  const { id } = await context.params;
  const plan = (await getPlan(id)) || fail(404, "Plan not found.");
  const { status, assignments } = await readJson(req);
  if (!["accepted", "rejected"].includes(status)) fail(400, "Bad status.");

  let stations = plan.stations;
  let after = plan.after;

  if (status === "accepted") {
    const line = (await getLine(plan.lineId)) || fail(404, "Line not found.");
    if (plan.missing.length) fail(400, "This plan is not complete.");
    stations = plan.stations.map((s, i) => ({
      ...s,
      operators: Array.isArray(assignments?.[i]) ? assignments[i] : s.operators,
    }));
    if (!valid(line, stations)) {
      fail(
        400,
        "Not allowed: check skills, machines and that every step has someone."
      );
    }
    after = measure(line, stations);
  }

  await decidePlan(plan.planId, {
    status,
    stations,
    after,
    decidedBy: user.email,
  });
  return NextResponse.json({ ok: true, capacity: after.capacity });
});
