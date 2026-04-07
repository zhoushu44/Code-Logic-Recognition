export type ProjectNodeType = "project" | "logic";

export type ProjectRelationType = "contains" | "dependsOn" | "calls";

export type RuntimeNodeKind =
  | "project"
  | "entry"
  | "service"
  | "helper"
  | "query"
  | "external"
  | "branch"
  | "runtime";

export interface ProjectRelation {
  id: string;
  from: string;
  to: string;
  type: ProjectRelationType;
  label?: string;
}

export interface CodeRange {
  startLine: number;
  endLine: number;
}

export interface ProjectNodeMetadata {
  exports?: string[];
  imports?: string[];
  calls?: string[];
  dependencyTargets?: string[];
  entryCandidate?: boolean;
  frameworkHint?: string;
  runtime?: {
    install?: string[];
    dev?: string[];
    build?: string[];
    test?: string[];
    env?: string[];
    entryFiles?: string[];
    configFiles?: string[];
  };
  flowRole?: string;
  stage?: string;
  importance?: number;
  sourceNodeIds?: string[];
  inputSummary?: string;
  logicSummary?: string;
  outputSummary?: string;
  kind?: RuntimeNodeKind;
  role?: string;
  [key: string]: unknown;
}

export interface ProjectNode {
  id: string;
  type: ProjectNodeType;
  title: string;
  path: string;
  summary: string;
  children: string[];
  hasMore: boolean;
  codeRange?: CodeRange;
  language?: string;
  metadata: ProjectNodeMetadata;
  inputSummary?: string;
  logicSummary?: string;
  outputSummary?: string;
  kind?: RuntimeNodeKind;
  role?: string;
  sourceNodeIds?: string[];
}

export interface SourceFunctionFact {
  id: string;
  name: string;
  path: string;
  language: string;
  summary: string;
  codeRange: CodeRange;
  params: string[];
  calls: string[];
  returns: string[];
  assignments: string[];
  branchHints: string[];
  entryCandidate?: boolean;
  exported?: boolean;
  className?: string;
}

export interface SourceFileFact {
  id: string;
  path: string;
  title: string;
  language: string;
  summary: string;
  imports: string[];
  exports: string[];
  topLevelCalls: string[];
  entryCandidate?: boolean;
  frameworkHint?: string;
  functions: SourceFunctionFact[];
}

export interface ProjectRecord {
  id: string;
  name: string;
  sourceType: "local" | "git" | "zip";
  sourceValue: string;
  rootPath: string;
  importedAt: string;
  rootNodeId: string;
  nodes: Record<string, ProjectNode>;
  sourceNodes?: Record<string, ProjectNode>;
  relations: ProjectRelation[];
  runtimeSummary: string;
}

export interface AppAiSettings {
  baseURL: string;
  apiKey: string;
  model: string;
  updatedAt: string;
}

export interface CodeSnippetResponse {
  node: ProjectNode;
  code: string;
  absolutePath: string;
}

export interface ChatMessage {
  role: "user" | "assistant" | "system";
  content: string;
}
