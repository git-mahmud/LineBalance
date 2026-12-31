import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../../lib/auth.js";
import { readJson, withApiHandler } from "../../../../../lib/apiHelpers.js";
import { getLine, updateAttendance } from "../../../../../lib/store.js";

export const PUT = withApiHandler(async (req, context) => {
  requireAuth(req, "supervisor");
  const { id } = await context.params;
  const line = (await getLine(id)) || fail(404, "Line not found.");
  const body = await readJson(req);
  if (!Array.isArray(body.present)) fail(400, "Bad data.");
  const presentIds = body.present.map(Number).filter(Number.isFinite);
  await updateAttendance(line.id, presentIds);
  return NextResponse.json({ ok: true });
});
