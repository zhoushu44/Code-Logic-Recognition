import OpenAI from "openai";
import { readAppAiSettings } from "@/lib/server/storage";
import type { ChatMessage, ProjectNode, ProjectRecord } from "@/lib/types/project-node";

interface ResolvedAiConfig {
  apiKey: string;
  baseURL: string;
  model: string;
}

async function getClient() {
  const settings = await readAppAiSettings();
  const config = resolveAiConfig(settings);

  if (!config) {
    return null;
  }

  return {
    model: config.model,
    client: new OpenAI({ apiKey: config.apiKey, baseURL: config.baseURL }),
  };
}

function resolveAiConfig(settings: { apiKey: string; baseURL: string; model: string } | null): ResolvedAiConfig | null {
  const storedConfig = {
    apiKey: settings?.apiKey?.trim() ?? "",
    baseURL: settings?.baseURL?.trim() ?? "",
    model: settings?.model?.trim() ?? "",
  };

  if (storedConfig.apiKey && storedConfig.baseURL && storedConfig.model) {
    return storedConfig;
  }

  const envConfig = {
    apiKey: process.env.OPENAI_API_KEY?.trim() ?? "",
    baseURL: process.env.OPENAI_BASE_URL?.trim() ?? "",
    model: process.env.OPENAI_MODEL?.trim() ?? "",
  };

  if (envConfig.apiKey && envConfig.baseURL && envConfig.model) {
    return envConfig;
  }

  return null;
}

function serializeNode(node: ProjectNode | undefined) {
  if (!node) return "";
  return [
    `节点标题: ${node.title}`,
    `节点角色: ${node.kind ?? node.role ?? node.type}`,
    `文件路径: ${node.path}`,
    `摘要: ${node.summary}`,
    node.inputSummary ? `输入: ${node.inputSummary}` : undefined,
    node.logicSummary ? `逻辑: ${node.logicSummary}` : undefined,
    node.outputSummary ? `输出: ${node.outputSummary}` : undefined,
    node.codeRange ? `代码范围: ${node.codeRange.startLine}-${node.codeRange.endLine}` : undefined,
    Object.keys(node.metadata).length ? `元数据: ${JSON.stringify(node.metadata, null, 2)}` : undefined,
  ]
    .filter(Boolean)
    .join("\n");
}

function buildProjectContext(project: ProjectRecord) {
  const nodes = Object.values(project.nodes)
    .slice(0, 120)
    .map(
      (node) =>
        `- [${node.kind ?? node.type}] ${node.title} (${node.path}) => 输入:${node.inputSummary ?? "-"} | 逻辑:${node.logicSummary ?? "-"} | 输出:${node.outputSummary ?? "-"}`,
    )
    .join("\n");
  const relations = project.relations
    .slice(0, 120)
    .map((relation) => `- ${relation.type}: ${relation.from} -> ${relation.to}${relation.label ? ` (${relation.label})` : ""}`)
    .join("\n");

  return [
    `项目名称: ${project.name}`,
    `导入来源: ${project.sourceType}`,
    `运行总结: ${project.runtimeSummary}`,
    "运行逻辑节点概览:",
    nodes,
    "运行逻辑关系概览:",
    relations,
  ].join("\n");
}

function normalizeProjectIntro(text: string, fallback: string) {
  const normalized = text
    .replace(/^以下是\s*\*\*.*?\*\*\s*项目的(?:结构化)?(?:运行逻辑)?(?:总结|介绍)[:：]?\s*/u, "")
    .replace(/^以下是.*?项目.*?(?:总结|介绍)[:：]?\s*/u, "")
    .replace(/^项目介绍[:：]?\s*/u, "")
    .trim();

  return normalized || fallback;
}

export async function generateNodeSummary(project: ProjectRecord, node: ProjectNode) {
  const ai = await getClient();
  if (!ai) return node.summary;

  const response = await ai.client.responses.create({
    model: ai.model,
    input: [
      {
        role: "system",
        content: "你是项目运行逻辑分析助手。请用中文用 1-2 句话总结当前运行节点在主链路中的职责，并明确它的输入、逻辑、输出。",
      },
      {
        role: "user",
        content: `${buildProjectContext(project)}\n\n当前节点:\n${serializeNode(node)}`,
      },
    ],
  });

  return response.output_text || node.summary;
}

export async function generateRuntimeSummary(project: ProjectRecord) {
  const ai = await getClient();
  if (!ai) return project.runtimeSummary;

  const response = await ai.client.responses.create({
    model: ai.model,
    input: [
      {
        role: "system",
        content: "你是项目介绍生成助手。请先直接回答‘这个项目是干什么的’，用一句让初学者也能立刻看懂的话开头；再补充它从哪里开始运行、主要经过哪些步骤。不要写‘以下是项目总结’、‘结构化运行逻辑总结’这类标题式废话，不要用 markdown 标题或加粗。",
      },
      {
        role: "user",
        content: buildProjectContext(project),
      },
    ],
  });

  return normalizeProjectIntro(response.output_text, project.runtimeSummary);
}

export async function answerProjectChat(project: ProjectRecord, messages: ChatMessage[], node?: ProjectNode, code?: string) {
  const ai = await getClient();
  if (!ai) {
    return {
      answer: [
        "当前未配置 OpenAI 兼容 API。",
        "你可以先在页面右上角打开 AI 设置，填写兼容 OpenAI 的 URL、API Key 和 Model。",
        "也可以继续在 .env.local 中配置 OPENAI_BASE_URL、OPENAI_API_KEY、OPENAI_MODEL。",
        node ? `当前运行节点: ${node.title} (${node.path})` : `项目运行总结: ${project.runtimeSummary}`,
      ].join("\n"),
      referencedNodeIds: node ? [node.id] : [project.rootNodeId],
    };
  }

  const response = await ai.client.responses.create({
    model: ai.model,
    input: [
      {
        role: "system",
        content:
          "你是 Web 项目运行逻辑思维导图工具中的代码助手。请始终用中文回答，优先围绕项目如何运行、入口如何进入、节点之间如何传递输入并产出输出进行解释；如果用户问代码，请把源码解释回运行逻辑。",
      },
      {
        role: "user",
        content: [
          buildProjectContext(project),
          node ? `\n当前运行节点:\n${serializeNode(node)}` : "",
          code ? `\n当前代码片段:\n\n${code}` : "",
          "\n历史消息:",
          ...messages.map((message) => `${message.role}: ${message.content}`),
        ].join("\n"),
      },
    ],
  });

  return {
    answer: response.output_text,
    referencedNodeIds: node ? [node.id] : [project.rootNodeId],
  };
}
