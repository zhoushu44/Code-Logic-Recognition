"use client";

import { useEffect, useMemo, useState } from "react";
import { AiSettingsPanel } from "@/components/workflow/ai-settings-panel";
import { ChatThread } from "@/components/chat/chat-thread";
import { CodeDrawer } from "@/components/code/code-drawer";
import { MindmapCanvas } from "@/components/mindmap/canvas";
import { ImportPanel } from "@/components/project/import-panel";
import { ContextPanel, type ContextMode } from "@/components/workflow/context-panel";
import { OverviewStage } from "@/components/workflow/overview-stage";
import { ProjectRail } from "@/components/workflow/project-rail";
import type { ChatMessage, ProjectNode, ProjectRelation } from "@/lib/types/project-node";

interface LoadedProject {
  id: string;
  name: string;
}

interface CodeState {
  node?: ProjectNode;
  code?: string;
}

interface ChatSessions {
  global: ChatMessage[];
  nodeById: Record<string, ChatMessage[]>;
}

interface AiSettingsFormValue {
  baseURL: string;
  apiKey: string;
  model: string;
}

interface AiSettingsStatus {
  configured: boolean;
  model: string | null;
  updatedAt: string | null;
}

const EMPTY_AI_SETTINGS: AiSettingsFormValue = {
  baseURL: "",
  apiKey: "",
  model: "",
};

const EMPTY_AI_STATUS: AiSettingsStatus = {
  configured: false,
  model: null,
  updatedAt: null,
};

export default function Page() {
  const [project, setProject] = useState<LoadedProject | null>(null);
  const [nodes, setNodes] = useState<Record<string, ProjectNode>>({});
  const [relations, setRelations] = useState<ProjectRelation[]>([]);
  const [expandedNodeIds, setExpandedNodeIds] = useState<string[]>([]);
  const [selectedNodeId, setSelectedNodeId] = useState<string>();
  const [highlightedNodeIds, setHighlightedNodeIds] = useState<string[]>([]);
  const [codeState, setCodeState] = useState<CodeState>({});
  const [runtimeSummary, setRuntimeSummary] = useState("");
  const [contextMode, setContextMode] = useState<ContextMode>("node");
  const [chatSessions, setChatSessions] = useState<ChatSessions>({ global: [], nodeById: {} });
  const [isHydratingProject, setIsHydratingProject] = useState(false);
  const [isLoadingCode, setIsLoadingCode] = useState(false);
  const [isSubmittingChat, setIsSubmittingChat] = useState(false);
  const [isAiSettingsOpen, setIsAiSettingsOpen] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiSettingsFormValue>(EMPTY_AI_SETTINGS);
  const [aiStatus, setAiStatus] = useState<AiSettingsStatus>(EMPTY_AI_STATUS);
  const [isLoadingAiSettings, setIsLoadingAiSettings] = useState(false);
  const [isSavingAiSettings, setIsSavingAiSettings] = useState(false);
  const [aiSettingsError, setAiSettingsError] = useState<string | null>(null);
  const [aiSettingsMessage, setAiSettingsMessage] = useState<string | null>(null);

  const selectedNode = selectedNodeId ? nodes[selectedNodeId] : undefined;
  const selectedNodeTrail = useMemo(() => buildNodeTrail(selectedNodeId, nodes), [selectedNodeId, nodes]);

  const stats = useMemo(() => {
    const values = Object.values(nodes);
    return {
      logicNodes: values.filter((node) => node.type === "logic").length,
      entries: values.filter((node) => node.kind === "entry").length,
      steps: values.filter((node) => node.type === "logic" && node.children.length === 0).length,
      calls: relations.filter((relation) => relation.type === "calls").length,
    };
  }, [nodes, relations]);

  const nodeMessages = selectedNodeId ? chatSessions.nodeById[selectedNodeId] ?? [] : [];
  const aiStatusLabel = aiStatus.configured ? `已配置 ${aiStatus.model ?? "模型"}` : "未配置";

  useEffect(() => {
    void loadAiSettings();
  }, []);

  async function loadAiSettings() {
    setIsLoadingAiSettings(true);
    setAiSettingsError(null);

    try {
      const response = await fetch("/api/settings/ai");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "读取 AI 设置失败");
      setAiSettings(data.settings ?? EMPTY_AI_SETTINGS);
      setAiStatus(data.status ?? EMPTY_AI_STATUS);
    } catch (error) {
      setAiSettingsError(error instanceof Error ? error.message : "读取 AI 设置失败");
    } finally {
      setIsLoadingAiSettings(false);
    }
  }

  async function handleSaveAiSettings(values: AiSettingsFormValue) {
    setIsSavingAiSettings(true);
    setAiSettingsError(null);
    setAiSettingsMessage(null);

    try {
      const response = await fetch("/api/settings/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "保存 AI 设置失败");
      setAiSettings(data.settings ?? EMPTY_AI_SETTINGS);
      setAiStatus(data.status ?? EMPTY_AI_STATUS);
      setAiSettingsMessage(data.status?.configured ? "AI 设置已保存并立即生效。" : "设置已保存，但当前仍不完整。可继续补全或改用 .env.local。" );
    } catch (error) {
      setAiSettingsError(error instanceof Error ? error.message : "保存 AI 设置失败");
    } finally {
      setIsSavingAiSettings(false);
    }
  }

  function handleOpenAiSettings() {
    setAiSettingsMessage(null);
    setIsAiSettingsOpen(true);
    void loadAiSettings();
  }

  function handleCloseAiSettings() {
    setIsAiSettingsOpen(false);
  }

  async function hydrateProject(nextProject: LoadedProject) {
    setProject(nextProject);
    setIsHydratingProject(true);
    setContextMode("node");
    setCodeState({});
    setChatSessions({ global: [], nodeById: {} });

    try {
      const treeResponse = await fetch(`/api/projects/${nextProject.id}/tree`);
      const treeData = await treeResponse.json();
      setNodes(treeData.nodes);
      setRelations(treeData.relations);
      setExpandedNodeIds([treeData.rootNodeId]);
      setSelectedNodeId(treeData.rootNodeId);
      setHighlightedNodeIds([treeData.rootNodeId]);

      const runtimeResponse = await fetch(`/api/projects/${nextProject.id}/runtime-summary`);
      const runtimeData = await runtimeResponse.json();
      setRuntimeSummary(runtimeData.summary ?? "");
    } finally {
      setIsHydratingProject(false);
    }
  }

  function handleToggleNode(nodeId: string) {
    setExpandedNodeIds((current) =>
      current.includes(nodeId) ? current.filter((id) => id !== nodeId) : [...current, nodeId],
    );
  }

  function handleSelectNode(nodeId: string) {
    setSelectedNodeId(nodeId);
    setHighlightedNodeIds([nodeId]);
    setContextMode("node");
  }

  async function handleOpenCode(nodeId: string) {
    if (!project) return;
    setIsLoadingCode(true);
    try {
      const response = await fetch(`/api/projects/${project.id}/code?nodeId=${encodeURIComponent(nodeId)}`);
      const data = await response.json();
      setCodeState({ node: data.node, code: data.code });
      setSelectedNodeId(nodeId);
      setHighlightedNodeIds([nodeId]);
      setContextMode("code");
    } finally {
      setIsLoadingCode(false);
    }
  }

  async function handleSubmitMessage(message: string) {
    if (!project || isSubmittingChat) return;

    if (contextMode === "node") {
      if (!selectedNodeId) return;
      const nextMessages = [...(chatSessions.nodeById[selectedNodeId] ?? []), { role: "user", content: message } as ChatMessage];
      setChatSessions((current) => ({
        ...current,
        nodeById: {
          ...current.nodeById,
          [selectedNodeId]: nextMessages,
        },
      }));
      setIsSubmittingChat(true);
      try {
        const response = await fetch(`/api/projects/${project.id}/node/${selectedNodeId}/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messages: nextMessages }),
        });
        const data = await response.json();
        setChatSessions((current) => ({
          ...current,
          nodeById: {
            ...current.nodeById,
            [selectedNodeId]: [...nextMessages, { role: "assistant", content: data.answer }],
          },
        }));
        setHighlightedNodeIds(data.referencedNodeIds ?? [selectedNodeId]);
      } finally {
        setIsSubmittingChat(false);
      }
      return;
    }

    const nextMessages = [...chatSessions.global, { role: "user", content: message } as ChatMessage];
    setChatSessions((current) => ({ ...current, global: nextMessages }));
    setIsSubmittingChat(true);
    try {
      const response = await fetch(`/api/projects/${project.id}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: nextMessages }),
      });
      const data = await response.json();
      setChatSessions((current) => ({
        ...current,
        global: [...nextMessages, { role: "assistant", content: data.answer }],
      }));
      setHighlightedNodeIds(data.referencedNodeIds ?? []);
    } finally {
      setIsSubmittingChat(false);
    }
  }

  return (
    <main className="workflow-page">
      <div className="workflow-shell">
        <header className="workflow-topbar">
          <ProjectRail
            project={project}
            isHydratingProject={isHydratingProject}
            aiStatusLabel={aiStatusLabel}
            onOpenSettings={handleOpenAiSettings}
          >
            <ImportPanel onImported={hydrateProject} compact={Boolean(project)} />
            <OverviewStage runtimeSummary={runtimeSummary} projectName={project?.name} stats={stats} />
          </ProjectRail>
        </header>

        <section className="workspace-grid">
          <section className="structure-stage">
            <header className="structure-stage__header">
              <div>
                <div className="section-eyebrow">Main Flow</div>
                <h2>{selectedNode?.title ?? "运行主线"}</h2>
              </div>
            </header>

            <div className="focus-strip">
              <div>
                <span>当前节点</span>
                <strong>{selectedNode?.title ?? "尚未选择"}</strong>
              </div>
              <div>
                <span>路径</span>
                <strong>{selectedNodeTrail.length ? selectedNodeTrail.join(" / ") : "导入后从项目根节点开始"}</strong>
              </div>
            </div>

            <div className="structure-stage__canvas">
              <MindmapCanvas
                nodes={nodes}
                relations={relations}
                expandedNodeIds={expandedNodeIds}
                highlightedNodeIds={highlightedNodeIds}
                selectedNodeId={selectedNodeId}
                onToggleNode={handleToggleNode}
                onOpenCode={handleOpenCode}
                onSelectNode={handleSelectNode}
              />
            </div>
          </section>

          <ContextPanel
            mode={contextMode}
            projectId={project?.id}
            projectName={project?.name}
            selectedNode={selectedNode}
            selectedTrail={selectedNodeTrail}
            globalMessages={chatSessions.global}
            nodeMessages={nodeMessages}
            codeState={codeState}
            loading={isSubmittingChat}
            isLoadingCode={isLoadingCode}
            onModeChange={setContextMode}
            onSubmitMessage={handleSubmitMessage}
            onOpenCode={() => {
              if (selectedNodeId) {
                void handleOpenCode(selectedNodeId);
              }
            }}
            onCloseCode={() => {
              setContextMode(selectedNode ? "node" : "global");
              setCodeState({});
            }}
          />
        </section>
      </div>

      <section className="workflow-mobile-log">
        <div className="section-eyebrow">Mobile chat</div>
        <ChatThread
          messages={contextMode === "node" ? nodeMessages : chatSessions.global}
          emptyHint="导入后先看主线，再点开节点继续提问。"
          tone={contextMode}
        />
      </section>

      <AiSettingsPanel
        open={isAiSettingsOpen}
        loading={isLoadingAiSettings}
        saving={isSavingAiSettings}
        initialValues={aiSettings}
        status={aiStatus}
        error={aiSettingsError}
        saveMessage={aiSettingsMessage}
        onClose={handleCloseAiSettings}
        onSave={handleSaveAiSettings}
      />

      <div style={{ display: "none" }}>
        <CodeDrawer
          open={false}
          title={codeState.node?.title}
          path={codeState.node?.path}
          codeRange={
            codeState.node?.codeRange
              ? `${codeState.node.codeRange.startLine}-${codeState.node.codeRange.endLine}`
              : undefined
          }
          summary={codeState.node?.summary}
          code={codeState.code}
          onClose={() => setCodeState({})}
        />
      </div>
    </main>
  );
}

function buildNodeTrail(selectedNodeId: string | undefined, nodeMap: Record<string, ProjectNode>): string[] {
  if (!selectedNodeId) return [];
  const trail: string[] = [];
  let currentId: string | undefined = selectedNodeId;

  while (currentId) {
    const current: ProjectNode | undefined = nodeMap[currentId];
    if (!current) break;
    trail.unshift(current.title);
    currentId = Object.values(nodeMap).find((node: ProjectNode) => node.children.includes(current.id))?.id;
  }

  return trail;
}
