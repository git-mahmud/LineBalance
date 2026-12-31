import { NextResponse } from "next/server.js";
import { fail, hashPassword, requireAuth } from "../../../lib/auth.js";
import { readJson, withApiHandler } from "../../../lib/apiHelpers.js";
import { createUser, listUsers } from "../../../lib/store.js";

export const GET = withApiHandler(async (req) => {
  requireAuth(req, "admin");
  const users = await listUsers();
  return NextResponse.json(users);
});

export const POST = withApiHandler(async (req) => {
  requireAuth(req, "admin");
  const { name, email, password, role } = await readJson(req);
  if (
    !String(name || "").trim() ||
    !String(email || "").trim() ||
    String(password || "").length < 8 ||
    !["admin", "supervisor", "timer"].includes(role)
  ) {
    fail(400, "Give name, email, role and a password of 8+ characters.");
  }
  const result = await createUser({
    name: String(name).trim(),
    email: String(email).trim(),
    passwordHash: hashPassword(password),
    role,
  });
  if (result.duplicate) fail(400, "Email already used.");
  return NextResponse.json({ ok: true });
});
