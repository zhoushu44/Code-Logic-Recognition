import { NextResponse } from "next/server";
import { readProjectRecord } from "@/lib/server/storage";

export async function GET(_: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const project = await readProjectRecord(id);
    return NextResponse.json({
      projectId: project.id,
      rootNodeId: project.rootNodeId,
      nodes: project.nodes,
      relations: project.relations,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "读取项目树失败" },
      { status: 500 },
    );
  }
}
