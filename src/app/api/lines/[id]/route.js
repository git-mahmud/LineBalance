import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../lib/auth.js";
import {
  formatLineView,
  readJson,
  withApiHandler,
} from "../../../../lib/apiHelpers.js";
import {
  deleteLine,
  getLine,
  renameLine,
} from "../../../../lib/store.js";

export const GET = withApiHandler(async (req, context) => {
  requireAuth(req);
  const { id } = await context.params;
  const line = (await getLine(id)) || fail(404, "Line not found.");
  return NextResponse.json(formatLineView(line));
});

export const PATCH = withApiHandler(async (req, context) => {
  requireAuth(req, "admin");
  const { id } = await context.params;
  const body = await readJson(req);
  const name =
    String(body.name || "").trim() || fail(400, "Enter a product name.");
  const ok = await renameLine(id, name);
  if (!ok) fail(404, "Line not found.");
  return NextResponse.json({ ok: true, name });
});

export const DELETE = withApiHandler(async (req, context) => {
  requireAuth(req, "admin");
  const { id } = await context.params;
  const result = await deleteLine(id);
  if (result.notFound) fail(404, "Line not found.");
  if (result.lastLine) fail(400, "Cannot delete the last remaining line.");
  return NextResponse.json({ ok: true });
});
