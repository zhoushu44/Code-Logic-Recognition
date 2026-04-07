import { NextResponse } from "next/server";
import { readCodeForNode, readProjectRecord } from "@/lib/server/storage";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const nodeId = searchParams.get("nodeId");
    if (!nodeId) {
      return NextResponse.json({ error: "缺少 nodeId" }, { status: 400 });
    }

    const project = await readProjectRecord(id);
    const node = project.nodes[nodeId];
    if (!node) {
      return NextResponse.json({ error: "节点不存在" }, { status: 404 });
    }

    const snippet = await readCodeForNode(project, node);
    return NextResponse.json(snippet);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "读取代码失败" },
      { status: 500 },
    );
  }
}
