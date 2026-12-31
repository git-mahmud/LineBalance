import { NextResponse } from "next/server.js";
import { getStorageMode } from "../../../lib/store.js";

export async function GET() {
  return NextResponse.json({
    ok: true,
    storage: getStorageMode(),
  });
}
