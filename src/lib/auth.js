import crypto from "crypto";

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export const fail = (status, message) => {
  throw new HttpError(status, message);
};

export function hashPassword(
  password,
  salt = crypto.randomBytes(16).toString("hex")
) {
  return (
    salt + ":" + crypto.scryptSync(String(password), salt, 32).toString("hex")
  );
}

export function verifyPassword(password, storedHash) {
  if (!storedHash || !storedHash.includes(":")) return false;
  const [salt, expectedHex] = storedHash.split(":");
  const actualHex = crypto
    .scryptSync(String(password), salt, 32)
    .toString("hex");
  const a = Buffer.from(actualHex, "hex");
  const b = Buffer.from(expectedHex, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function getAuthSecret() {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return crypto
      .createHmac("sha256", "linebalance-session-key")
      .update(process.env.SUPABASE_SERVICE_ROLE_KEY)
      .digest("hex");
  }
  return "linebalance-dev-test-secret-only";
}

const b64url = (input) => Buffer.from(input).toString("base64url");

export function signToken(user, ttlSeconds = 60 * 60 * 24 * 7) {
  const header = b64url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(
    JSON.stringify({
      sub: user.id ?? user.email,
      email: user.email,
      name: user.name,
      role: user.role,
      iat: now,
      exp: now + ttlSeconds,
    })
  );
  const sig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${header}.${payload}`)
    .digest("base64url");
  return `${header}.${payload}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 3) return null;
  const [header, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getAuthSecret())
    .update(`${header}.${payload}`)
    .digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expBuf)
  ) {
    return null;
  }
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!data.exp || data.exp < Math.floor(Date.now() / 1000)) return null;
    if (!data.email || !data.role) return null;
    return data;
  } catch {
    return null;
  }
}

function readCookieToken(req) {
  try {
    if (req.cookies && typeof req.cookies.get === "function") {
      return req.cookies.get("lb_token")?.value || "";
    }
  } catch {
    // ignore
  }
  const rawCookie = req.headers?.get?.("cookie") || req.headers?.cookie || "";
  const match = rawCookie.match(/(?:^|;\s*)lb_token=([^;]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

export function getSessionUser(req) {
  const authHeader =
    req.headers?.get?.("authorization") || req.headers?.authorization || "";
  const bearer = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  const token = bearer || readCookieToken(req);
  return verifyToken(token);
}

export function requireAuth(req, ...roles) {
  const user = getSessionUser(req);
  if (!user) fail(401, "Please log in.");
  if (roles.length && !roles.includes(user.role)) {
    fail(403, "Access denied.");
  }
  return user;
}
