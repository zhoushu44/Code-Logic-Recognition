import { NextResponse } from "next/server";
import { generateRuntimeSummary } from "@/lib/ai/openai-compatible-client";
import { readProjectRecord } from "@/lib/server/storage";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const project = await readProjectRecord(id);
    const summary = await generateRuntimeSummary(project);
    return NextResponse.json({ summary });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "运行总结失败" },
      { status: 500 },
    );
  }
}
