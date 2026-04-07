"use client";

import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatThread } from "@/components/chat/chat-thread";
import type { ChatMessage, ProjectNode } from "@/lib/types/project-node";

interface NodeChatProps {
  projectId?: string;
  node?: ProjectNode;
  messages?: ChatMessage[];
  loading?: boolean;
  onHighlight: (nodeIds: string[]) => void;
  onMessagesChange?: (messages: ChatMessage[]) => void;
}

export function NodeChat({ projectId, node, messages = [], loading = false, onHighlight, onMessagesChange }: NodeChatProps) {
  async function handleSubmit(message: string) {
    if (!projectId || !node || loading) return;
    const nextMessages = [...messages, { role: "user", content: message } as ChatMessage];
    onMessagesChange?.(nextMessages);
    const response = await fetch(`/api/projects/${projectId}/node/${node.id}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: nextMessages }),
    });
    const data = await response.json();
    onMessagesChange?.([...nextMessages, { role: "assistant", content: data.answer }]);
    onHighlight(data.referencedNodeIds ?? [node.id]);
  }

  return (
    <section className="legacy-chat-panel">
      <div>
        <div className="section-eyebrow">Node Ask</div>
        <h3>{node ? `围绕 ${node.title} 提问` : "选择一个运行节点后提问"}</h3>
        <p>
          {node
            ? `${node.kind ?? node.type} · ${node.path}`
            : "节点级问答会自动附带输入、逻辑、输出、代码片段与运行链路上下文。"}
        </p>
      </div>
      <ChatThread
        messages={messages}
        emptyHint="例如：这个节点接收什么输入？它的关键逻辑是什么？输出会流向哪里？"
        tone="node"
      />
      <ChatComposer
        placeholder={node ? `问 ${node.title}：这一段运行逻辑做了什么？` : "先选择一个运行节点"}
        disabled={!projectId || !node || loading}
        loading={loading}
        onSubmit={handleSubmit}
      />
    </section>
  );
}
