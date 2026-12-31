import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../lib/auth.js";
import { readJson, withApiHandler } from "../../../lib/apiHelpers.js";
import { createLine, listLines } from "../../../lib/store.js";

export const GET = withApiHandler(async (req) => {
  requireAuth(req);
  const lines = await listLines();
  return NextResponse.json(lines);
});

export const POST = withApiHandler(async (req) => {
  requireAuth(req, "admin");
  const body = await readJson(req);
  const name = String(body.name || "").trim() || fail(400, "Enter a product name.");
  const created = await createLine({ name });
  return NextResponse.json(created);
});
