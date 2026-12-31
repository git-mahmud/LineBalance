import { NextResponse } from "next/server.js";
import { checkHealth } from "../../../lib/store.js";

export async function GET() {
  const health = await checkHealth();
  return NextResponse.json(health, { status: health.ok ? 200 : 503 });
}
