import { NextResponse } from "next/server";
import { answerProjectChat } from "@/lib/ai/openai-compatible-client";
import { readProjectRecord } from "@/lib/server/storage";
import type { ChatMessage } from "@/lib/types/project-node";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const { messages } = (await request.json()) as { messages: ChatMessage[] };
    const project = await readProjectRecord(id);
    const result = await answerProjectChat(project, messages);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "项目问答失败" },
      { status: 500 },
    );
  }
}
