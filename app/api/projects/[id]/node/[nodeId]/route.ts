import { NextResponse } from "next/server";
import { readProjectRecord } from "@/lib/server/storage";

export async function GET(_: Request, context: { params: Promise<{ id: string; nodeId: string }> }) {
  try {
    const { id, nodeId } = await context.params;
    const project = await readProjectRecord(id);
    const node = project.nodes[nodeId];
    if (!node) {
      return NextResponse.json({ error: "节点不存在" }, { status: 404 });
    }

    const linkedRelations = project.relations.filter((relation) => relation.from === nodeId || relation.to === nodeId);
    return NextResponse.json({ node, relations: linkedRelations });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "读取节点详情失败" },
      { status: 500 },
    );
  }
}
