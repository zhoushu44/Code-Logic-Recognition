import { NextResponse } from "next/server";
import { getImportPreflightStatus } from "@/lib/parser/project-scanner";

export async function GET() {
  const status = await getImportPreflightStatus();
  return NextResponse.json(status, { status: status.ok ? 200 : 503 });
}
