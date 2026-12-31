import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../lib/auth.js";
import { formatLineView, withApiHandler } from "../../../../lib/apiHelpers.js";
import { getLine } from "../../../../lib/store.js";

export const GET = withApiHandler(async (req, context) => {
  requireAuth(req);
  const { id } = await context.params;
  const line = (await getLine(id)) || fail(404, "Line not found.");
  return NextResponse.json(formatLineView(line));
});
