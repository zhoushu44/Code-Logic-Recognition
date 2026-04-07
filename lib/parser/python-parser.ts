import fs from "node:fs/promises";
import { createNodeId } from "@/lib/server/storage";
import type { SourceFileFact, SourceFunctionFact } from "@/lib/types/project-node";

export interface ParsedCodeArtifacts {
  file: SourceFileFact;
}

export async function parsePythonFile(relativePath: string, absolutePath: string): Promise<ParsedCodeArtifacts> {
  const source = await fs.readFile(absolutePath, "utf8");
  const lines = source.split(/\r?\n/);
  const imports = new Set<string>();
  const functions: SourceFunctionFact[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const importMatch = line.match(/^\s*(?:from\s+([\w.]+)\s+import|import\s+([\w.]+))/);
    if (importMatch) {
      imports.add(importMatch[1] ?? importMatch[2]);
    }

    const functionMatch = line.match(/^\s*def\s+([A-Za-z_][A-Za-z0-9_]*)\s*\(([^)]*)\)/);
    if (functionMatch) {
      const endLine = findBlockEnd(lines, i);
      const bodyLines = lines.slice(i, endLine);
      const body = bodyLines.join("\n");
      const name = functionMatch[1];
      const params = functionMatch[2]
        .split(",")
        .map((item) => item.trim().split("=")[0]?.trim())
        .filter(Boolean)
        .filter((item) => item !== "self");
      const calls = Array.from(new Set(Array.from(body.matchAll(/([A-Za-z_][A-Za-z0-9_\.]*)\s*\(/g)).map((match) => match[1]).filter((callee) => callee !== name)));
      const returns = Array.from(new Set(Array.from(body.matchAll(/return\s+([^\n#]+)/g)).map((match) => match[1].trim())));
      const assignments = Array.from(new Set(Array.from(body.matchAll(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=/gm)).map((match) => match[1])));
      const branchHints = Array.from(
        new Set([
          /\bif\b/.test(body) ? "if 条件分支" : null,
          /\belif\b/.test(body) ? "elif 条件分支" : null,
          /\bfor\b/.test(body) ? "for 循环" : null,
          /\bwhile\b/.test(body) ? "while 循环" : null,
          /\btry\b/.test(body) ? "try/except 异常分支" : null,
        ].filter(Boolean)),
      ) as string[];
      functions.push({
        id: createNodeId(relativePath, `function:${name}`),
        name,
        path: relativePath,
        language: "python",
        summary: calls.length ? `${relativePath} 中的 ${name} 会调用 ${calls.slice(0, 4).join("、")}` : `${relativePath} 中的 ${name} 承担局部运行步骤`,
        codeRange: { startLine: i + 1, endLine },
        params,
        calls,
        returns,
        assignments,
        branchHints,
        entryCandidate:
          /main|handler|route|app|start|bootstrap|index/i.test(name) ||
          /if __name__ == ["']__main__["']/.test(source) ||
          /FastAPI|Flask|Django/.test(source),
      });
    }
  }

  return {
    file: {
      id: createNodeId(relativePath, "file"),
      path: relativePath,
      title: relativePath.split("/").pop() ?? relativePath,
      language: "python",
      summary: `${relativePath} 提供 ${functions.length} 个运行步骤候选`,
      imports: Array.from(imports),
      exports: [],
      topLevelCalls: [],
      entryCandidate: /if __name__ == ["']__main__["']/.test(source) || /FastAPI|Flask|Django/.test(source),
      frameworkHint: /FastAPI/.test(source) ? "FastAPI" : /Flask/.test(source) ? "Flask" : /Django/.test(source) ? "Django" : undefined,
      functions,
    },
  };
}

function findBlockEnd(lines: string[], startIndex: number) {
  const baseIndent = lines[startIndex].match(/^\s*/)?.[0].length ?? 0;
  let end = startIndex + 1;
  for (; end < lines.length; end += 1) {
    const line = lines[end];
    if (!line.trim()) continue;
    const indent = line.match(/^\s*/)?.[0].length ?? 0;
    if (indent <= baseIndent) break;
  }
  return end;
}
