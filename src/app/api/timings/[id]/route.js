import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../lib/auth.js";
import { withApiHandler } from "../../../../lib/apiHelpers.js";
import { deleteTiming } from "../../../../lib/store.js";

export const DELETE = withApiHandler(async (req, context) => {
  requireAuth(req, "timer", "admin");
  const { id } = await context.params;
  const ok = await deleteTiming(id);
  if (!ok) fail(404, "Timing not found.");
  return NextResponse.json({ ok: true });
});
