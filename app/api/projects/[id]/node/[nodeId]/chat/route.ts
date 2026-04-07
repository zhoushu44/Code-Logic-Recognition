import { NextResponse } from "next/server";
import { answerProjectChat } from "@/lib/ai/openai-compatible-client";
import { readCodeForNode, readProjectRecord } from "@/lib/server/storage";
import type { ChatMessage } from "@/lib/types/project-node";

export async function POST(request: Request, context: { params: Promise<{ id: string; nodeId: string }> }) {
  try {
    const { id, nodeId } = await context.params;
    const { messages } = (await request.json()) as { messages: ChatMessage[] };
    const project = await readProjectRecord(id);
    const node = project.nodes[nodeId];
    if (!node) {
      return NextResponse.json({ error: "节点不存在" }, { status: 404 });
    }
    const snippet = await readCodeForNode(project, node);
    const result = await answerProjectChat(project, messages, node, snippet.code);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "节点问答失败" },
      { status: 500 },
    );
  }
}
