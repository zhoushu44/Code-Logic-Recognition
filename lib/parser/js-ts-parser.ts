import fs from "node:fs/promises";
import { parse } from "@babel/parser";
import traverse from "@babel/traverse";
import type {
  ClassDeclaration,
  ClassMethod,
  ExportNamedDeclaration,
  File,
  FunctionDeclaration,
  Identifier,
  ObjectMethod,
  ReturnStatement,
} from "@babel/types";
import { createNodeId } from "@/lib/server/storage";
import type { CodeRange, SourceFileFact, SourceFunctionFact } from "@/lib/types/project-node";

export interface ParsedCodeArtifacts {
  file: SourceFileFact;
}

function getCalleeName(node: any): string | null {
  if (!node) return null;
  if (node.type === "Identifier") return node.name;
  if (node.type === "ThisExpression") return "this";
  if (node.type === "MemberExpression") {
    const object = getCalleeName(node.object);
    const property = getCalleeName(node.property);
    return [object, property].filter(Boolean).join(".") || null;
  }
  if (node.type === "OptionalMemberExpression") {
    const object = getCalleeName(node.object);
    const property = getCalleeName(node.property);
    return [object, property].filter(Boolean).join(".") || null;
  }
  if (node.type === "CallExpression") return getCalleeName(node.callee);
  return null;
}

function getDeclarationIdentifier(declaration: ExportNamedDeclaration["declaration"]): Identifier | null {
  if (!declaration || !("id" in declaration)) return null;
  const declarationId = declaration.id;
  return declarationId?.type === "Identifier" ? declarationId : null;
}

function getClassDeclarationName(classParent: any): string | undefined {
  if (!classParent?.node) return undefined;
  const node = classParent.node as ClassDeclaration;
  return node.id?.name;
}

function toCodeRange(loc: File["loc"] | FunctionDeclaration["loc"] | ClassMethod["loc"] | ObjectMethod["loc"]): CodeRange {
  return {
    startLine: loc?.start.line ?? 1,
    endLine: loc?.end.line ?? 1,
  };
}

function summarizeFunction(name: string, path: string, calls: string[]) {
  if (calls.length) return `${path} 中的 ${name} 会调用 ${calls.slice(0, 4).join("、")}`;
  return `${path} 中的 ${name} 承担局部运行步骤`;
}

function getParamName(param: any): string | null {
  if (!param) return null;
  if (param.type === "Identifier") return param.name;
  if (param.type === "AssignmentPattern") return getParamName(param.left);
  if (param.type === "RestElement") return getParamName(param.argument);
  if (param.type === "ObjectPattern") return "object";
  if (param.type === "ArrayPattern") return "array";
  return null;
}

function expressionToSummary(node: any): string {
  if (!node) return "unknown";
  if (node.type === "Identifier") return node.name;
  if (node.type === "StringLiteral") return JSON.stringify(node.value);
  if (node.type === "NumericLiteral" || node.type === "BooleanLiteral") return String(node.value);
  if (node.type === "NullLiteral") return "null";
  if (node.type === "CallExpression") return getCalleeName(node.callee) ?? "call";
  if (node.type === "AwaitExpression") return expressionToSummary(node.argument);
  if (node.type === "MemberExpression" || node.type === "OptionalMemberExpression") return getCalleeName(node) ?? "member";
  if (node.type === "ObjectExpression") return "object";
  if (node.type === "ArrayExpression") return "array";
  if (node.type === "TemplateLiteral") return "template";
  if (node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression") return "function";
  return node.type.replace(/Expression$/, "").toLowerCase();
}

function collectFunctionFacts(containerPath: any, name: string, relativePath: string, codeRange: CodeRange, language: string, className?: string) {
  const calls = new Set<string>();
  const returns = new Set<string>();
  const assignments = new Set<string>();
  const branchHints = new Set<string>();

  containerPath.traverse({
    CallExpression(innerPath: any) {
      const callee = getCalleeName(innerPath.node.callee);
      if (callee) calls.add(callee);
    },
    ReturnStatement(innerPath: any) {
      const statement = innerPath.node as ReturnStatement;
      returns.add(expressionToSummary(statement.argument));
    },
    VariableDeclarator(innerPath: any) {
      const target = innerPath.node.id?.type === "Identifier" ? innerPath.node.id.name : null;
      if (target) assignments.add(target);
    },
    AssignmentExpression(innerPath: any) {
      const left = getCalleeName(innerPath.node.left);
      if (left) assignments.add(left);
    },
    IfStatement() {
      branchHints.add("if 条件分支");
    },
    ConditionalExpression() {
      branchHints.add("三元条件分支");
    },
    SwitchStatement() {
      branchHints.add("switch 分支");
    },
    TryStatement() {
      branchHints.add("try/catch 异常分支");
    },
  });

  return {
    id: createNodeId(relativePath, className ? `function:${className}.${name}` : `function:${name}`),
    name,
    path: relativePath,
    language,
    summary: summarizeFunction(name, relativePath, Array.from(calls)),
    codeRange,
    params: containerPath.node.params.map(getParamName).filter(Boolean),
    calls: Array.from(calls).filter((item) => item !== name),
    returns: Array.from(returns).filter(Boolean),
    assignments: Array.from(assignments),
    branchHints: Array.from(branchHints),
    className,
  } satisfies SourceFunctionFact;
}

export async function parseJsTsFile(relativePath: string, absolutePath: string): Promise<ParsedCodeArtifacts> {
  const source = await fs.readFile(absolutePath, "utf8");
  const ast = parse(source, {
    sourceType: "unambiguous",
    plugins: ["typescript", "jsx", "decorators-legacy"],
    errorRecovery: true,
  }) as File;

  const imports = new Set<string>();
  const exports = new Set<string>();
  const topLevelCalls = new Set<string>();
  const functions: SourceFunctionFact[] = [];
  const exportedNames = new Set<string>();

  traverse(ast, {
    ImportDeclaration(path) {
      imports.add(path.node.source.value);
    },
    ExportNamedDeclaration(path) {
      const declarationId = getDeclarationIdentifier(path.node.declaration);
      if (declarationId?.name) {
        exports.add(declarationId.name);
        exportedNames.add(declarationId.name);
      }
      for (const specifier of path.node.specifiers) {
        if ("exported" in specifier) {
          const exported = (specifier.exported as any).name;
          exports.add(exported);
          exportedNames.add(exported);
        }
      }
    },
    ExportDefaultDeclaration() {
      exports.add("default");
      exportedNames.add("default");
    },
    FunctionDeclaration(path) {
      if (!path.node.id?.name) return;
      if (path.parentPath?.isExportDefaultDeclaration()) exportedNames.add(path.node.id.name);
      functions.push(
        collectFunctionFacts(path, path.node.id.name, relativePath, toCodeRange(path.node.loc), detectJsLanguage(relativePath)),
      );
    },
    VariableDeclarator(path) {
      if (path.node.id.type !== "Identifier") return;
      const init = path.node.init;
      if (!init || (init.type !== "ArrowFunctionExpression" && init.type !== "FunctionExpression")) return;
      functions.push(
        collectFunctionFacts(path.get("init"), path.node.id.name, relativePath, toCodeRange(init.loc), detectJsLanguage(relativePath)),
      );
    },
    ClassMethod(path) {
      const classParent = path.findParent((parent: any) => parent.isClassDeclaration());
      const className = getClassDeclarationName(classParent);
      const methodName = path.node.key.type === "Identifier" ? path.node.key.name : null;
      if (!className || !methodName || methodName === "constructor") return;
      functions.push(
        collectFunctionFacts(path, methodName, relativePath, toCodeRange(path.node.loc), detectJsLanguage(relativePath), className),
      );
    },
    ObjectMethod(path) {
      const methodName = path.node.key.type === "Identifier" ? path.node.key.name : null;
      if (!methodName) return;
      functions.push(
        collectFunctionFacts(path, methodName, relativePath, toCodeRange(path.node.loc), detectJsLanguage(relativePath)),
      );
    },
    CallExpression(path) {
      if (path.getFunctionParent()) return;
      const callee = getCalleeName(path.node.callee);
      if (callee) topLevelCalls.add(callee);
    },
  });

  const fileEntryCandidate =
    /app\/(page|layout)\.(t|j)sx?$/.test(relativePath) ||
    /pages\/(index|_app)\.(t|j)sx?$/.test(relativePath) ||
    topLevelCalls.size > 0 ||
    functions.some((item) => /main|handler|route|page|app|start|bootstrap|index/i.test(item.name));

  const finalizedFunctions = functions.map((functionFact) => ({
    ...functionFact,
    exported: exportedNames.has(functionFact.name),
    entryCandidate:
      /main|handler|route|page|app|start|bootstrap|index/i.test(functionFact.name) ||
      exportedNames.has(functionFact.name) ||
      fileEntryCandidate,
  }));

  return {
    file: {
      id: createNodeId(relativePath, "file"),
      path: relativePath,
      title: relativePath.split("/").pop() ?? relativePath,
      language: detectJsLanguage(relativePath),
      summary: `${relativePath} 提供 ${finalizedFunctions.length} 个运行步骤候选`,
      imports: Array.from(imports),
      exports: Array.from(exports),
      topLevelCalls: Array.from(topLevelCalls),
      entryCandidate: fileEntryCandidate,
      functions: finalizedFunctions,
    },
  };
}

function detectJsLanguage(relativePath: string) {
  return /\.(ts|tsx)$/.test(relativePath) ? "typescript" : "javascript";
}
