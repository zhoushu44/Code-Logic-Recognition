import { NextResponse } from "next/server";
import { generateNodeSummary } from "@/lib/ai/openai-compatible-client";
import { readProjectRecord } from "@/lib/server/storage";

export async function GET(_: Request, context: { params: Promise<{ id: string; nodeId: string }> }) {
  try {
    const { id, nodeId } = await context.params;
    const project = await readProjectRecord(id);
    const node = project.nodes[nodeId];
    if (!node) {
      return NextResponse.json({ error: "节点不存在" }, { status: 404 });
    }

    const summary = await generateNodeSummary(project, node);
    return NextResponse.json({ summary });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "生成节点说明失败" },
      { status: 500 },
    );
  }
}
