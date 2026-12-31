import { NextResponse } from "next/server.js";
import { requireAuth } from "../../../lib/auth.js";
import { withApiHandler } from "../../../lib/apiHelpers.js";

export const GET = withApiHandler(async (req) => {
  const user = requireAuth(req);
  return NextResponse.json({
    email: user.email,
    name: user.name,
    role: user.role,
  });
});
