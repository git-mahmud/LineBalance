import { NextResponse } from "next/server.js";
import { fail, requireAuth } from "../../../../lib/auth.js";
import { withApiHandler } from "../../../../lib/apiHelpers.js";
import { deleteUser } from "../../../../lib/store.js";

export const DELETE = withApiHandler(async (req, context) => {
  const user = requireAuth(req, "admin");
  const { id } = await context.params;
  const result = await deleteUser(id, user.email);
  if (result.notFound) fail(404, "User not found.");
  if (result.selfDelete) {
    fail(400, "Cannot delete your own active account.");
  }
  return NextResponse.json({ ok: true });
});
