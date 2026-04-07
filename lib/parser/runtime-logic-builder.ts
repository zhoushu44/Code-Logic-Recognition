import { createNodeId } from "@/lib/server/storage";
import type {
  ProjectNode,
  ProjectRecord,
  ProjectRelation,
  RuntimeNodeKind,
  SourceFileFact,
  SourceFunctionFact,
} from "@/lib/types/project-node";
import type { RuntimeSummaryData } from "@/lib/parser/runtime-detector";

interface RuntimeLogicGraph {
  rootNodeId: string;
  nodes: Record<string, ProjectNode>;
  relations: ProjectRelation[];
}

export function buildRuntimeLogicGraph(input: {
  projectName: string;
  runtime: RuntimeSummaryData;
  sourceFiles: SourceFileFact[];
}): RuntimeLogicGraph {
  const { projectName, runtime, sourceFiles } = input;
  const nodes: Record<string, ProjectNode> = {};
  const relations: ProjectRelation[] = [];
  const rootNodeId = createNodeId(projectName, "project");
  const rootSourceIds = sourceFiles.map((file) => file.id);
  const rootNode: ProjectNode = {
    id: rootNodeId,
    type: "project",
    title: projectName,
    path: ".",
    summary: runtime.summary,
    children: [],
    hasMore: false,
    kind: "project",
    role: "project",
    inputSummary: summarizeRuntimeInputs(runtime),
    logicSummary: summarizeRuntimeLogic(runtime),
    outputSummary: summarizeRuntimeOutputs(sourceFiles),
    metadata: {
      frameworkHint: runtime.frameworkHint,
      runtime: {
        install: runtime.install,
        dev: runtime.dev,
        build: runtime.build,
        test: runtime.test,
        env: runtime.env,
        entryFiles: runtime.entryFiles,
        configFiles: runtime.configFiles,
      },
      kind: "project",
      role: "project",
      inputSummary: summarizeRuntimeInputs(runtime),
      logicSummary: summarizeRuntimeLogic(runtime),
      outputSummary: summarizeRuntimeOutputs(sourceFiles),
      sourceNodeIds: rootSourceIds,
    },
    sourceNodeIds: rootSourceIds,
  };
  nodes[rootNodeId] = rootNode;

  const entries = pickEntryFunctions(sourceFiles, runtime);
  const usedFunctionIds = new Set<string>();

  for (const entry of entries) {
    const entryNodeId = ensureRuntimeNode(entry.functionFact, "entry", nodes, relations, rootNodeId);
    usedFunctionIds.add(entry.functionFact.id);
    attachChildren(entryNodeId, entry.functionFact, sourceFiles, nodes, relations, usedFunctionIds, 1);
  }

  if (!entries.length) {
    for (const file of sourceFiles.slice(0, 3)) {
      const fileNodeId = createSyntheticNode({
        nodes,
        descriptor: `${file.path}:runtime-overview`,
        parentId: rootNodeId,
        relations,
        title: file.title,
        path: file.path,
        kind: "runtime",
        role: "runtime",
        summary: file.summary,
        inputSummary: `输入：${file.imports.slice(0, 3).join("、") || "读取当前文件的导入与顶层上下文"}`,
        logicSummary: `逻辑：${file.topLevelCalls.slice(0, 4).join(" → ") || "梳理顶层调用与入口候选"}`,
        outputSummary: `输出：${file.functions.length} 个可继续展开的函数候选`,
        sourceNodeIds: [file.id, ...file.functions.slice(0, 4).map((item) => item.id)],
      });

      for (const functionFact of file.functions.slice(0, 3)) {
        const childNodeId = ensureRuntimeNode(functionFact, inferKind(functionFact), nodes, relations, fileNodeId);
        usedFunctionIds.add(functionFact.id);
        attachChildren(childNodeId, functionFact, sourceFiles, nodes, relations, usedFunctionIds, 2);
      }
    }
  }

  if (!rootNode.children.length) {
    createSyntheticNode({
      nodes,
      descriptor: `${projectName}:runtime-overview`,
      parentId: rootNodeId,
      relations,
      title: runtime.frameworkHint ? `${runtime.frameworkHint} 运行概览` : "运行概览",
      path: runtime.entryFiles[0] ?? ".",
      kind: "runtime",
      role: "runtime",
      summary: runtime.summary,
      inputSummary: summarizeRuntimeInputs(runtime),
      logicSummary: summarizeRuntimeLogic(runtime),
      outputSummary: summarizeRuntimeOutputs(sourceFiles),
      sourceNodeIds: rootSourceIds,
    });
  }

  finalizeExpandability(nodes);
  return { rootNodeId, nodes, relations };
}

export function attachSourceNodes(project: ProjectRecord, sourceFiles: SourceFileFact[]) {
  const sourceNodes: Record<string, ProjectNode> = {};
  for (const file of sourceFiles) {
    sourceNodes[file.id] = {
      id: file.id,
      type: "logic",
      title: file.title,
      path: file.path,
      summary: file.summary,
      children: file.functions.map((item) => item.id),
      hasMore: false,
      language: file.language,
      metadata: {
        imports: file.imports,
        exports: file.exports,
        calls: file.topLevelCalls,
        dependencyTargets: file.imports,
        entryCandidate: file.entryCandidate,
        frameworkHint: file.frameworkHint,
        kind: "runtime",
        role: "source-file",
      },
    };

    for (const functionFact of file.functions) {
      sourceNodes[functionFact.id] = {
        id: functionFact.id,
        type: "logic",
        title: functionFact.className ? `${functionFact.className}.${functionFact.name}` : functionFact.name,
        path: functionFact.path,
        summary: functionFact.summary,
        children: [],
        hasMore: false,
        language: functionFact.language,
        codeRange: functionFact.codeRange,
        inputSummary: functionFact.params.join(", ") || undefined,
        logicSummary: functionFact.calls.join(" → ") || undefined,
        outputSummary: functionFact.returns.join(" / ") || undefined,
        metadata: {
          calls: functionFact.calls,
          entryCandidate: functionFact.entryCandidate,
          inputSummary: functionFact.params.join(", "),
          logicSummary: functionFact.calls.join(" → "),
          outputSummary: functionFact.returns.join(" / "),
          kind: inferKind(functionFact),
          role: inferKind(functionFact),
        },
      };
    }
  }
  project.sourceNodes = sourceNodes;
}

function ensureRuntimeNode(
  functionFact: SourceFunctionFact,
  kind: RuntimeNodeKind,
  nodes: Record<string, ProjectNode>,
  relations: ProjectRelation[],
  parentId: string,
) {
  const nodeId = createNodeId(functionFact.path, `logic:${functionFact.name}:${kind}`);
  if (!nodes[nodeId]) {
    nodes[nodeId] = createRuntimeNode(nodeId, functionFact, kind);
  }
  connect(nodes[parentId], nodes[nodeId], relations, "contains");
  return nodeId;
}

function attachChildren(
  parentNodeId: string,
  functionFact: SourceFunctionFact,
  sourceFiles: SourceFileFact[],
  nodes: Record<string, ProjectNode>,
  relations: ProjectRelation[],
  usedFunctionIds: Set<string>,
  depth: number,
) {
  if (depth > 6) return;

  const resolvedCalls = resolveCalls(functionFact, sourceFiles);
  for (const childFact of resolvedCalls) {
    const childNodeId = createNodeId(childFact.path, `logic:${childFact.name}:${inferKind(childFact)}`);
    if (!nodes[childNodeId]) {
      nodes[childNodeId] = createRuntimeNode(childNodeId, childFact, inferKind(childFact));
    }
    connect(nodes[parentNodeId], nodes[childNodeId], relations, "contains");
    connect(nodes[parentNodeId], nodes[childNodeId], relations, "calls", childFact.name);
    if (usedFunctionIds.has(childFact.id)) continue;
    usedFunctionIds.add(childFact.id);
    attachChildren(childNodeId, childFact, sourceFiles, nodes, relations, usedFunctionIds, depth + 1);
  }

  const createdGroupIds = createFunctionDetailGroups(parentNodeId, functionFact, resolvedCalls, nodes, relations);

  if (!resolvedCalls.length && !createdGroupIds.length) {
    createSyntheticNode({
      nodes,
      descriptor: `${functionFact.path}:${functionFact.name}:fallback`,
      parentId: parentNodeId,
      relations,
      title: `${functionFact.name} 子逻辑摘要`,
      path: functionFact.path,
      kind: inferKind(functionFact),
      role: "sublogic",
      summary: `${summarizeInput(functionFact)}；${summarizeLogic(functionFact)}；${summarizeOutput(functionFact)}`,
      inputSummary: summarizeInput(functionFact),
      logicSummary: summarizeLogic(functionFact),
      outputSummary: summarizeOutput(functionFact),
      sourceNodeIds: [functionFact.id],
    });
  }
}

function createFunctionDetailGroups(
  parentNodeId: string,
  functionFact: SourceFunctionFact,
  resolvedCalls: SourceFunctionFact[],
  nodes: Record<string, ProjectNode>,
  relations: ProjectRelation[],
) {
  const createdGroupIds: string[] = [];
  const resolvedNames = new Set(
    resolvedCalls.flatMap((item) => [item.name, item.className ? `${item.className}.${item.name}` : undefined].filter(Boolean).map((value) => normalizeCallName(String(value)))),
  );
  const unresolvedCalls = functionFact.calls.filter((call) => !resolvedNames.has(normalizeCallName(call)));

  if (unresolvedCalls.length) {
    const groupId = createSyntheticNode({
      nodes,
      descriptor: `${functionFact.path}:${functionFact.name}:calls`,
      parentId: parentNodeId,
      relations,
      title: `${functionFact.name} 子调用`,
      path: functionFact.path,
      kind: "service",
      role: "sublogic-calls",
      summary: unresolvedCalls.join(" → "),
      inputSummary: summarizeInput(functionFact),
      logicSummary: `逻辑：继续调用 ${unresolvedCalls.slice(0, 4).join(" → ")}`,
      outputSummary: "输出：把控制流交给更多内部步骤",
      sourceNodeIds: [functionFact.id],
    });
    createdGroupIds.push(groupId);

    unresolvedCalls.slice(0, 5).forEach((callName, index) => {
      createSyntheticNode({
        nodes,
        descriptor: `${functionFact.path}:${functionFact.name}:call:${callName}:${index}`,
        parentId: groupId,
        relations,
        title: callName,
        path: functionFact.path,
        kind: inferKindFromLabel(callName),
        role: "call-step",
        summary: `调用 ${callName}`,
        inputSummary: "输入：承接当前函数的局部状态",
        logicSummary: `逻辑：触发 ${callName}`,
        outputSummary: "输出：获得下一步处理结果或副作用",
        sourceNodeIds: [functionFact.id],
      });
    });
  }

  if (functionFact.branchHints.length) {
    const groupId = createSyntheticNode({
      nodes,
      descriptor: `${functionFact.path}:${functionFact.name}:branch`,
      parentId: parentNodeId,
      relations,
      title: `${functionFact.name} 条件分支`,
      path: functionFact.path,
      kind: "branch",
      role: "sublogic-branch",
      summary: functionFact.branchHints.join("；"),
      inputSummary: summarizeInput(functionFact),
      logicSummary: `逻辑：${functionFact.branchHints.join("；")}`,
      outputSummary: "输出：按条件走向不同后续",
      sourceNodeIds: [functionFact.id],
    });
    createdGroupIds.push(groupId);

    functionFact.branchHints.slice(0, 4).forEach((hint, index) => {
      createSyntheticNode({
        nodes,
        descriptor: `${functionFact.path}:${functionFact.name}:branch-item:${index}`,
        parentId: groupId,
        relations,
        title: `分支 ${index + 1}`,
        path: functionFact.path,
        kind: "branch",
        role: "branch-step",
        summary: hint,
        inputSummary: "输入：读取判断条件与上下文",
        logicSummary: `逻辑：${hint}`,
        outputSummary: "输出：决定进入哪条执行路径",
        sourceNodeIds: [functionFact.id],
      });
    });
  }

  if (functionFact.assignments.length) {
    const groupId = createSyntheticNode({
      nodes,
      descriptor: `${functionFact.path}:${functionFact.name}:state`,
      parentId: parentNodeId,
      relations,
      title: `${functionFact.name} 中间处理`,
      path: functionFact.path,
      kind: "helper",
      role: "sublogic-state",
      summary: functionFact.assignments.join("、"),
      inputSummary: summarizeInput(functionFact),
      logicSummary: `逻辑：处理中间状态 ${functionFact.assignments.slice(0, 4).join("、")}`,
      outputSummary: "输出：形成后续步骤可消费的数据",
      sourceNodeIds: [functionFact.id],
    });
    createdGroupIds.push(groupId);

    functionFact.assignments.slice(0, 4).forEach((assignment, index) => {
      createSyntheticNode({
        nodes,
        descriptor: `${functionFact.path}:${functionFact.name}:state-item:${assignment}:${index}`,
        parentId: groupId,
        relations,
        title: assignment,
        path: functionFact.path,
        kind: "helper",
        role: "state-step",
        summary: `处理中间变量 ${assignment}`,
        inputSummary: "输入：读取当前步骤上下文",
        logicSummary: `逻辑：更新 ${assignment}`,
        outputSummary: `输出：新的 ${assignment} 值供后续使用`,
        sourceNodeIds: [functionFact.id],
      });
    });
  }

  if (!createdGroupIds.length && functionFact.returns.length) {
    const groupId = createSyntheticNode({
      nodes,
      descriptor: `${functionFact.path}:${functionFact.name}:output`,
      parentId: parentNodeId,
      relations,
      title: `${functionFact.name} 输出结果`,
      path: functionFact.path,
      kind: "runtime",
      role: "sublogic-output",
      summary: functionFact.returns.join(" / "),
      inputSummary: "输入：汇总前面的处理结果",
      logicSummary: "逻辑：整理并返回当前步骤产物",
      outputSummary: summarizeOutput(functionFact),
      sourceNodeIds: [functionFact.id],
    });
    createdGroupIds.push(groupId);

    functionFact.returns.slice(0, 4).forEach((result, index) => {
      createSyntheticNode({
        nodes,
        descriptor: `${functionFact.path}:${functionFact.name}:output-item:${index}`,
        parentId: groupId,
        relations,
        title: `结果 ${index + 1}`,
        path: functionFact.path,
        kind: "runtime",
        role: "output-step",
        summary: result,
        inputSummary: "输入：当前函数完成后的返回值候选",
        logicSummary: `逻辑：产出 ${result}`,
        outputSummary: "输出：返回给上游或下游调用方",
        sourceNodeIds: [functionFact.id],
      });
    });
  }

  return createdGroupIds;
}

function createRuntimeNode(nodeId: string, functionFact: SourceFunctionFact, kind: RuntimeNodeKind): ProjectNode {
  const inputSummary = summarizeInput(functionFact);
  const logicSummary = summarizeLogic(functionFact);
  const outputSummary = summarizeOutput(functionFact);

  return {
    id: nodeId,
    type: "logic",
    title: functionFact.className ? `${functionFact.className}.${functionFact.name}` : functionFact.name,
    path: functionFact.path,
    summary: `${inputSummary}；${logicSummary}；${outputSummary}`,
    children: [],
    hasMore: false,
    codeRange: functionFact.codeRange,
    language: functionFact.language,
    kind,
    role: kind,
    inputSummary,
    logicSummary,
    outputSummary,
    sourceNodeIds: [functionFact.id],
    metadata: {
      calls: functionFact.calls,
      entryCandidate: functionFact.entryCandidate,
      kind,
      role: kind,
      sourceNodeIds: [functionFact.id],
      inputSummary,
      logicSummary,
      outputSummary,
    },
  };
}

function pickEntryFunctions(sourceFiles: SourceFileFact[], runtime: RuntimeSummaryData) {
  const entryFileSet = new Set(runtime.entryFiles);
  const explicitEntries = sourceFiles.flatMap((file) =>
    file.functions
      .filter((item) => item.entryCandidate || file.entryCandidate || entryFileSet.has(file.path))
      .map((functionFact) => ({ file, functionFact })),
  );
  if (explicitEntries.length) return dedupeEntries(explicitEntries);

  const heuristicEntries = sourceFiles.flatMap((file) =>
    file.functions
      .filter((item) => /main|handler|route|page|app|start|bootstrap|index/i.test(item.name))
      .map((functionFact) => ({ file, functionFact })),
  );
  return dedupeEntries(heuristicEntries);
}

function dedupeEntries(entries: Array<{ file: SourceFileFact; functionFact: SourceFunctionFact }>) {
  const seen = new Set<string>();
  return entries
    .filter((entry) => {
      if (seen.has(entry.functionFact.id)) return false;
      seen.add(entry.functionFact.id);
      return true;
    })
    .slice(0, 8);
}

function resolveCalls(functionFact: SourceFunctionFact, sourceFiles: SourceFileFact[]) {
  const callNames = Array.from(new Set(functionFact.calls.map(normalizeCallName).filter(Boolean)));
  const candidates = sourceFiles.flatMap((file) => file.functions);
  const exactMatches: SourceFunctionFact[] = [];
  const looseMatches: SourceFunctionFact[] = [];

  for (const candidate of candidates) {
    if (candidate.id === functionFact.id) continue;
    const candidateNames = [candidate.name, candidate.className ? `${candidate.className}.${candidate.name}` : undefined]
      .filter(Boolean)
      .map((value) => normalizeCallName(String(value)));

    if (callNames.some((callName) => candidateNames.includes(callName))) {
      exactMatches.push(candidate);
      continue;
    }

    if (
      callNames.some((callName) =>
        candidateNames.some((candidateName) =>
          candidate.path === functionFact.path && Boolean(candidateName) && (candidateName.endsWith(callName) || callName.endsWith(candidateName)),
        ),
      )
    ) {
      looseMatches.push(candidate);
    }
  }

  const matches = [...exactMatches, ...looseMatches];
  const seen = new Set<string>();
  return matches.filter((item) => {
    if (seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  }).slice(0, 6);
}

function createSyntheticNode(input: {
  nodes: Record<string, ProjectNode>;
  descriptor: string;
  parentId: string;
  relations: ProjectRelation[];
  title: string;
  path: string;
  kind: RuntimeNodeKind;
  role: string;
  summary: string;
  inputSummary: string;
  logicSummary: string;
  outputSummary: string;
  sourceNodeIds: string[];
}) {
  const nodeId = createNodeId(input.path, input.descriptor);
  if (!input.nodes[nodeId]) {
    input.nodes[nodeId] = {
      id: nodeId,
      type: "logic",
      title: input.title,
      path: input.path,
      summary: input.summary,
      children: [],
      hasMore: false,
      kind: input.kind,
      role: input.role,
      inputSummary: input.inputSummary,
      logicSummary: input.logicSummary,
      outputSummary: input.outputSummary,
      sourceNodeIds: input.sourceNodeIds,
      metadata: {
        kind: input.kind,
        role: input.role,
        sourceNodeIds: input.sourceNodeIds,
        inputSummary: input.inputSummary,
        logicSummary: input.logicSummary,
        outputSummary: input.outputSummary,
      },
    };
  }
  connect(input.nodes[input.parentId], input.nodes[nodeId], input.relations, "contains");
  return nodeId;
}

function finalizeExpandability(nodes: Record<string, ProjectNode>) {
  Object.values(nodes).forEach((node) => {
    node.hasMore = node.children.length > 0;
    node.metadata = {
      ...node.metadata,
      sourceNodeIds: node.sourceNodeIds ?? node.metadata.sourceNodeIds,
    };
  });
}

function connect(fromNode: ProjectNode, toNode: ProjectNode, relations: ProjectRelation[], type: ProjectRelation["type"], label?: string) {
  if (!fromNode.children.includes(toNode.id) && type === "contains") {
    fromNode.children.push(toNode.id);
  }
  const relationId = `${fromNode.id}-${toNode.id}-${type}-${label ?? ""}`;
  if (relations.some((item) => item.id === relationId)) return;
  relations.push({ id: relationId, from: fromNode.id, to: toNode.id, type, label });
}

function inferKind(functionFact: SourceFunctionFact): RuntimeNodeKind {
  if (functionFact.entryCandidate || /main|handler|route|page|start|bootstrap|index/i.test(functionFact.name)) return "entry";
  if (/query|fetch|get|list|find|load|select/i.test(functionFact.name)) return "query";
  if (/helper|util|format|parse|map|transform|build/i.test(functionFact.name)) return "helper";
  if (/if|else|switch|branch/i.test(functionFact.branchHints.join(" "))) return "branch";
  return "service";
}

function inferKindFromLabel(label: string): RuntimeNodeKind {
  if (/query|fetch|get|list|find|load|select/i.test(label)) return "query";
  if (/helper|util|format|parse|map|transform|build/i.test(label)) return "helper";
  if (/if|else|switch|branch|check|guard/i.test(label)) return "branch";
  return "service";
}

function summarizeInput(functionFact: SourceFunctionFact) {
  if (functionFact.params.length) return `输入：${functionFact.params.join("、")}`;
  if (functionFact.entryCandidate) return "输入：来自入口请求、页面初始化或命令行上下文";
  return "输入：承接上游步骤传入的数据";
}

function summarizeLogic(functionFact: SourceFunctionFact) {
  const parts = [];
  if (functionFact.calls.length) parts.push(`逻辑：${functionFact.calls.slice(0, 4).join(" → ")}`);
  if (functionFact.branchHints.length) parts.push(`分支：${functionFact.branchHints.slice(0, 2).join("；")}`);
  if (functionFact.assignments.length) parts.push(`处理中间状态：${functionFact.assignments.slice(0, 2).join("、")}`);
  return parts.join("；") || "逻辑：执行当前节点的核心处理";
}

function summarizeOutput(functionFact: SourceFunctionFact) {
  if (functionFact.returns.length) return `输出：${functionFact.returns.slice(0, 3).join(" / ")}`;
  if (functionFact.assignments.length) return `输出：更新 ${functionFact.assignments.slice(0, 2).join("、")}`;
  return "输出：把处理结果交给下游节点";
}

function summarizeRuntimeInputs(runtime: RuntimeSummaryData) {
  if (runtime.env.length) return `输入：环境变量 ${runtime.env.join("、")}`;
  return "输入：项目源码、配置文件与启动命令";
}

function summarizeRuntimeLogic(runtime: RuntimeSummaryData) {
  const parts = [runtime.frameworkHint, runtime.dev[0], runtime.entryFiles[0]].filter(Boolean);
  return parts.length ? `逻辑：${parts.join(" → ")}` : "逻辑：识别项目入口并展开主要执行链路";
}

function summarizeRuntimeOutputs(sourceFiles: SourceFileFact[]) {
  const totalFunctions = sourceFiles.reduce((count, file) => count + file.functions.length, 0);
  return `输出：生成 ${totalFunctions} 个可追溯运行步骤的可视化主线`;
}

function normalizeCallName(value: string) {
  return value.split(".").filter(Boolean).slice(-2).join(".").toLowerCase();
}
