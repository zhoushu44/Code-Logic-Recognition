"use client";

import { ChevronDown, ChevronRight } from "lucide-react";
import { useEffect, useState } from "react";
import { ChatComposer } from "@/components/chat/chat-composer";
import { ChatThread } from "@/components/chat/chat-thread";
import type { ChatMessage, ProjectNode } from "@/lib/types/project-node";

export type ContextMode = "global" | "node" | "code";

interface CodeState {
  node?: ProjectNode;
  code?: string;
}

interface ContextPanelProps {
  mode: ContextMode;
  projectId?: string;
  projectName?: string;
  selectedNode?: ProjectNode;
  selectedTrail: string[];
  globalMessages: ChatMessage[];
  nodeMessages: ChatMessage[];
  codeState: CodeState;
  loading: boolean;
  isLoadingCode: boolean;
  onModeChange: (mode: ContextMode) => void;
  onSubmitMessage: (message: string) => Promise<void>;
  onOpenCode: () => void;
  onCloseCode: () => void;
}

function getStorageKey(nodeId: string | undefined) {
  return nodeId ? `logic-mindmap:node-card:${nodeId}` : null;
}

export function ContextPanel({
  mode,
  projectId,
  projectName,
  selectedNode,
  selectedTrail,
  globalMessages,
  nodeMessages,
  codeState,
  loading,
  isLoadingCode,
  onModeChange,
  onSubmitMessage,
  onOpenCode,
  onCloseCode,
}: ContextPanelProps) {
  const messages = mode === "node" ? nodeMessages : globalMessages;
  const title =
    mode === "global"
      ? projectName || "项目问答"
      : mode === "node"
        ? selectedNode?.title || "节点说明"
        : codeState.node?.title || "代码";

  const [isNodeCardCollapsed, setIsNodeCardCollapsed] = useState(false);
  const [nodeSummary, setNodeSummary] = useState("");
  const [nodeSummaryLoading, setNodeSummaryLoading] = useState(false);
  const [nodeSummaryError, setNodeSummaryError] = useState<string | null>(null);

  useEffect(() => {
    const key = getStorageKey(selectedNode?.id);
    if (!key) {
      setIsNodeCardCollapsed(false);
      return;
    }

    const saved = window.localStorage.getItem(key);
    setIsNodeCardCollapsed(saved === "collapsed");
  }, [selectedNode?.id]);

  useEffect(() => {
    async function loadNodeSummary() {
      if (!projectId || !selectedNode) {
        setNodeSummary("");
        setNodeSummaryError(null);
        return;
      }

      setNodeSummaryLoading(true);
      setNodeSummaryError(null);

      try {
        const response = await fetch(`/api/projects/${projectId}/node/${selectedNode.id}/summary`);
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "生成节点说明失败");
        setNodeSummary(data.summary ?? "");
      } catch (error) {
        setNodeSummaryError(error instanceof Error ? error.message : "生成节点说明失败");
        setNodeSummary("");
      } finally {
        setNodeSummaryLoading(false);
      }
    }

    void loadNodeSummary();
  }, [projectId, selectedNode?.id]);

  function handleToggleNodeCard() {
    const next = !isNodeCardCollapsed;
    setIsNodeCardCollapsed(next);
    const key = getStorageKey(selectedNode?.id);
    if (key) {
      window.localStorage.setItem(key, next ? "collapsed" : "expanded");
    }
  }

  return (
    <aside className="context-stage">
      <header className="context-stage__header">
        <div>
          <div className="section-eyebrow">Details</div>
          <h2>{title}</h2>
          <p>
            {mode === "global"
              ? "围绕整个项目继续提问。"
              : mode === "code"
                ? "查看当前节点对应源码。"
                : "这里会把节点自动翻译成更适合小白理解的中文说明。"}
          </p>
        </div>
      </header>

      {selectedNode ? (
        <section className={`context-node-card ${isNodeCardCollapsed ? "is-collapsed" : ""}`}>
          <button className="context-node-card__toggle" onClick={handleToggleNodeCard} type="button" aria-expanded={!isNodeCardCollapsed}>
            <span>{isNodeCardCollapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}</span>
            <strong>{selectedNode.title}</strong>
          </button>

          {!isNodeCardCollapsed ? (
            <>
              <div className="context-node-card__meta">
                <span>{selectedNode.kind ?? selectedNode.role ?? selectedNode.type}</span>
                <strong>{selectedNode.path}</strong>
              </div>

              {selectedTrail.length > 0 ? (
                <div className="context-node-card__trail">
                  <span>Trail</span>
                  <strong>{selectedTrail.join(" / ")}</strong>
                </div>
              ) : null}

              <div className="context-node-card__summary">
                <span>小白说明</span>
                <p>
                  {nodeSummaryLoading
                    ? "正在通过已配置的 AI 接口生成节点中文解释..."
                    : nodeSummaryError
                      ? nodeSummaryError
                      : nodeSummary || selectedNode.summary || "暂时没有可展示的节点说明。"}
                </p>
              </div>

              <div className="context-node-card__io">
                <div>
                  <span>输入</span>
                  <p>{selectedNode.inputSummary ?? "-"}</p>
                </div>
                <div>
                  <span>逻辑</span>
                  <p>{selectedNode.logicSummary ?? "-"}</p>
                </div>
                <div>
                  <span>输出</span>
                  <p>{selectedNode.outputSummary ?? "-"}</p>
                </div>
              </div>

              <div className="context-node-card__actions">
                <button className="ghost-button" onClick={onOpenCode} type="button" disabled={!selectedNode}>
                  查看代码
                </button>
                <button className="ghost-button" onClick={() => onModeChange("node")} type="button" disabled={!selectedNode}>
                  问这个节点
                </button>
              </div>
            </>
          ) : null}
        </section>
      ) : (
        <section className="context-node-card is-empty">
          <p>从主线图里点一个节点，这里会显示它的自动中文解释，并且可以折叠保存状态。</p>
        </section>
      )}

      {mode === "code" ? (
        <section className="embedded-code-panel">
          <pre className="embedded-code-panel__body">
            {isLoadingCode ? "代码载入中..." : codeState.code || "点击节点详情里的查看代码。"}
          </pre>
        </section>
      ) : (
        <>
          <ChatThread
            emptyHint={mode === "global" ? "例如：入口在哪？主线怎么走？" : "例如：这个节点的作用是什么？它的输入输出是什么？"}
            messages={messages}
            tone={mode}
          />
          <ChatComposer
            disabled={loading || (mode === "node" && !selectedNode)}
            loading={loading}
            placeholder={mode === "global" ? "继续问整个项目..." : selectedNode ? `继续追问 ${selectedNode.title} ...` : "先选择节点"}
            onSubmit={onSubmitMessage}
          />
        </>
      )}
    </aside>
  );
}
