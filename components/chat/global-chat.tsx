"use client";

import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatThread } from "@/components/chat/chat-thread";
import type { ChatMessage } from "@/lib/types/project-node";

interface GlobalChatProps {
  projectId?: string;
  messages?: ChatMessage[];
  loading?: boolean;
  onHighlight: (nodeIds: string[]) => void;
  onMessagesChange?: (messages: ChatMessage[]) => void;
}

export function GlobalChat({ projectId, messages = [], loading = false, onHighlight, onMessagesChange }: GlobalChatProps) {
  async function handleSubmit(message: string) {
    if (!projectId || loading) return;
    const nextMessages = [...messages, { role: "user", content: message } as ChatMessage];
    onMessagesChange?.(nextMessages);
    const response = await fetch(`/api/projects/${projectId}/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ messages: nextMessages }),
    });
    const data = await response.json();
    onMessagesChange?.([...nextMessages, { role: "assistant", content: data.answer }]);
    onHighlight(data.referencedNodeIds ?? []);
  }

  return (
    <section className="legacy-chat-panel">
      <div>
        <div className="section-eyebrow">Global Ask</div>
        <h3>围绕整个项目提问</h3>
      </div>
      <ChatThread
        messages={messages}
        emptyHint="例如：这个项目怎么运行？核心模块之间怎么关联？"
        tone="global"
      />
      <ChatComposer
        placeholder={projectId ? "问整个项目：怎么运行、入口在哪、模块如何协作..." : "先导入一个项目"}
        disabled={!projectId || loading}
        loading={loading}
        onSubmit={handleSubmit}
      />
    </section>
  );
}
