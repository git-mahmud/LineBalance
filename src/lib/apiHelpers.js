import { NextResponse } from "next/server.js";
import { HttpError, fail } from "./auth.js";
import { avg, standard } from "./logic.js";

export const num = (v, min, max, message) =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max
    ? v
    : fail(400, message);

export function formatLineView(l) {
  return {
    ...l,
    operations: l.operations.map(({ samples, ...o }) => ({
      ...o,
      count: samples.length,
      seconds: samples.length ? Math.round(avg(samples) * 10) / 10 : null,
      standard: samples.length
        ? Math.round(standard(l, { samples }) * 10) / 10
        : null,
    })),
  };
}

export async function readJson(req) {
  try {
    return (await req.json()) || {};
  } catch {
    return {};
  }
}

export function handleError(err) {
  if (err instanceof HttpError || (err && typeof err.status === "number")) {
    return NextResponse.json(
      { message: err.message },
      { status: err.status }
    );
  }
  console.error("[LineBalance API Error]", err);
  return NextResponse.json({ message: "Server error." }, { status: 500 });
}

export function withApiHandler(handler) {
  return async (req, context) => {
    try {
      return await handler(req, context);
    } catch (err) {
      return handleError(err);
    }
  };
}
