import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../../lib/auth.js";
import { num, readJson, withApiHandler } from "../../../../../lib/apiHelpers.js";
import { getLine, updateLineSetup } from "../../../../../lib/store.js";

export const PUT = withApiHandler(async (req, context) => {
  requireAuth(req, "admin");
  const { id } = await context.params;
  const line = (await getLine(id)) || fail(404, "Line not found.");
  const b = await readJson(req);
  if (!Array.isArray(b.operations) || !Array.isArray(b.operators)) {
    fail(400, "Bad data.");
  }

  const hours = num(b.hours, 1, 24, "Working hours must be 1 to 24.");
  const rating = num(b.rating, 50, 150, "Rating must be 50 to 150.");
  const allowance = num(b.allowance, 0, 100, "Allowance must be 0 to 100.");

  const operations = b.operations.map((o) => {
    const name =
      String(o.name || "").trim() || fail(400, "Every task needs a name.");
    const seconds =
      o.seconds === null || o.seconds === undefined || o.seconds === ""
        ? null
        : num(
            o.seconds,
            0.1,
            3600,
            "Time must be above 0 and at most 3600 seconds."
          );
    return {
      id: num(o.id, 1, 1e9, "Bad task."),
      name,
      machine: String(o.machine || "").trim() || "Single needle",
      machines: num(o.machines, 1, 20, "Machines must be 1 to 20."),
      seconds,
    };
  });

  const ids = operations.map((o) => o.id);
  const operators = b.operators.map((p) => {
    const code =
      String(p.code || "").trim() || fail(400, "Every operator needs a code.");
    return {
      id: num(p.id, 1, 1e9, "Bad operator."),
      code,
      present: Boolean(p.present),
      skills: (p.skills || []).filter((sid) => ids.includes(sid)),
    };
  });

  await updateLineSetup(line.id, {
    hours,
    rating,
    allowance,
    operations,
    operators,
  });
  return NextResponse.json({ ok: true });
});
