import type { ChatMessage } from "@/lib/types/project-node";

interface ChatThreadProps {
  messages: ChatMessage[];
  emptyHint: string;
  tone: "global" | "node" | "code";
}

export function ChatThread({ messages, emptyHint, tone }: ChatThreadProps) {
  return (
    <div className="chat-thread">
      {messages.length === 0 ? <div className="chat-thread__empty">{emptyHint}</div> : null}
      {messages.map((message, index) => (
        <article key={`${message.role}-${index}`} className={`chat-bubble chat-bubble--${message.role} chat-bubble--${tone}`}>
          <span>{message.role}</span>
          <div>{message.content}</div>
        </article>
      ))}
    </div>
  );
}
