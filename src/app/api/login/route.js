import { NextResponse } from "next/server.js";
import { fail, signToken, verifyPassword } from "../../../lib/auth.js";
import { readJson, withApiHandler } from "../../../lib/apiHelpers.js";
import { getUserByEmail } from "../../../lib/store.js";

export const POST = withApiHandler(async (req) => {
  const { email, password } = await readJson(req);
  const user = await getUserByEmail(email);
  if (!user || !verifyPassword(String(password ?? ""), user.passwordHash)) {
    fail(401, "Wrong email or password.");
  }
  const token = signToken(user);
  const res = NextResponse.json({
    token,
    role: user.role,
    name: user.name,
    email: user.email,
  });
  res.cookies.set("lb_token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return res;
});
