import { NextResponse } from "next/server.js";
import { requireAuth } from "../../../../lib/auth.js";
import { withApiHandler } from "../../../../lib/apiHelpers.js";
import { resetDemoLine } from "../../../../lib/store.js";

export const POST = withApiHandler(async (req) => {
  requireAuth(req, "admin");
  const result = await resetDemoLine();
  return NextResponse.json({ ok: true, id: result.id });
});
