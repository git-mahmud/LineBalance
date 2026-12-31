import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../lib/auth.js";
import { num, readJson, withApiHandler } from "../../../lib/apiHelpers.js";
import { addTiming, getLine } from "../../../lib/store.js";

export const POST = withApiHandler(async (req) => {
  const user = requireAuth(req, "timer");
  const body = await readJson(req);
  const { lineId, operationId, operatorId } = body;
  const line = (await getLine(lineId)) || fail(404, "Line not found.");
  const op =
    line.operations.find((o) => o.id === Number(operationId)) ||
    fail(404, "Task not found.");
  const operator =
    line.operators.find((p) => p.id === Number(operatorId)) ||
    fail(404, "Operator not found.");
  const seconds = num(
    body.seconds,
    0.1,
    3600,
    "Time must be above 0 and at most 3600 seconds."
  );

  await addTiming({
    lineId: line.id,
    operationId: op.id,
    operatorId: operator.id,
    seconds,
    recordedBy: user.email,
  });
  return NextResponse.json({ ok: true });
});
