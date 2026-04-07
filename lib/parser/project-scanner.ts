import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import AdmZip from "adm-zip";
import ignore from "ignore";
import { parseJsTsFile } from "@/lib/parser/js-ts-parser";
import { parsePythonFile } from "@/lib/parser/python-parser";
import { buildRuntimeLogicGraph, attachSourceNodes } from "@/lib/parser/runtime-logic-builder";
import { detectRuntimeSummary } from "@/lib/parser/runtime-detector";
import { normalizeProjectPath, isCodeFile } from "@/lib/parser/shared";
import { createId, createTempSourceDir, writeProjectRecord } from "@/lib/server/storage";
import type { ProjectRecord, SourceFileFact } from "@/lib/types/project-node";

interface ImportProjectInput {
  sourceType: "local" | "git" | "zip";
  sourceValue: string;
  uploadedFilePath?: string;
}

export class ImportError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "INVALID_SOURCE_TYPE"
      | "EMPTY_SOURCE"
      | "LOCAL_PATH_NOT_FOUND"
      | "LOCAL_PATH_NOT_DIRECTORY"
      | "LOCAL_PATH_NOT_READABLE"
      | "LOCAL_GIT_REPO_INVALID"
      | "ZIP_FILE_MISSING"
      | "ZIP_EXTRACT_FAILED"
      | "GIT_NOT_AVAILABLE"
      | "GIT_CLONE_FAILED",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "ImportError";
  }
}

const DEFAULT_IGNORES = ["node_modules", ".git", ".next", "dist", "build", "coverage", "__pycache__"];
const GIT_URL_PATTERN = /^(https?:\/\/|ssh:\/\/|git@|git:\/\/)/i;
const WINDOWS_ABSOLUTE_PATTERN = /^[a-zA-Z]:[\\/]/;
const UNC_PATH_PATTERN = /^\\\\/;

export async function importProject(input: ImportProjectInput) {
  const normalizedInput = await normalizeImportInput(input);
  const projectId = createId("project");
  const sourceDir = await prepareSource(projectId, normalizedInput);
  const runtime = await detectRuntimeSummary(sourceDir);
  const projectName = path.basename(sourceDir);
  const sourceFiles: SourceFileFact[] = [];

  const ig = ignore().add(DEFAULT_IGNORES);
  await walkDirectory(sourceDir, async (absolutePath, stats) => {
    const relativePath = normalizeProjectPath(sourceDir, absolutePath);
    if (ig.ignores(relativePath)) return false;
    if (stats.isDirectory()) return;
    if (!isCodeFile(relativePath)) return;

    const parsed = relativePath.endsWith(".py")
      ? await parsePythonFile(relativePath, absolutePath)
      : await parseJsTsFile(relativePath, absolutePath);
    sourceFiles.push(parsed.file);
  });

  const runtimeGraph = buildRuntimeLogicGraph({
    projectName,
    runtime,
    sourceFiles,
  });

  const project: ProjectRecord = {
    id: projectId,
    name: projectName,
    sourceType: normalizedInput.sourceType,
    sourceValue: normalizedInput.sourceValue,
    rootPath: sourceDir,
    importedAt: new Date().toISOString(),
    rootNodeId: runtimeGraph.rootNodeId,
    nodes: runtimeGraph.nodes,
    relations: runtimeGraph.relations,
    runtimeSummary: runtime.summary,
  };

  attachSourceNodes(project, sourceFiles);
  await writeProjectRecord(project);
  return project;
}

export async function prepareSource(projectId: string, input: ImportProjectInput) {
  if (input.sourceType === "local") {
    const localPath = path.resolve(input.sourceValue);
    await assertDirectoryReadable(localPath, "LOCAL_PATH_NOT_FOUND");
    return localPath;
  }

  const sourceDir = await createTempSourceDir(projectId);

  if (input.sourceType === "git") {
    await assertGitAvailable();
    const { execFile } = await import("node:child_process");
    await new Promise<void>((resolve, reject) => {
      execFile("git", ["clone", "--depth", "1", input.sourceValue, sourceDir], (error) => {
        if (error) {
          reject(new ImportError("Git 仓库拉取失败", "GIT_CLONE_FAILED", { cause: error }));
          return;
        }
        resolve();
      });
    });
    return sourceDir;
  }

  if (input.sourceType === "zip") {
    if (!input.uploadedFilePath) {
      throw new ImportError("缺少压缩包文件", "ZIP_FILE_MISSING");
    }

    try {
      const zip = new AdmZip(input.uploadedFilePath);
      zip.extractAllTo(sourceDir, true);
      const children = await fs.readdir(sourceDir);
      if (children.length === 1) {
        const nested = path.join(sourceDir, children[0]);
        const stats = await fs.stat(nested);
        if (stats.isDirectory()) return nested;
      }
      return sourceDir;
    } catch (error) {
      throw new ImportError("ZIP 文件解压失败，请确认上传的是有效压缩包", "ZIP_EXTRACT_FAILED", { cause: error });
    }
  }

  throw new ImportError("不支持的导入类型", "INVALID_SOURCE_TYPE");
}

export async function normalizeImportInput(input: ImportProjectInput): Promise<ImportProjectInput> {
  const sourceType = input.sourceType;
  const trimmedValue = input.sourceValue.trim();

  if (!["local", "git", "zip"].includes(sourceType)) {
    throw new ImportError("不支持的导入类型", "INVALID_SOURCE_TYPE");
  }

  if (sourceType !== "zip" && !trimmedValue) {
    throw new ImportError("请输入导入路径或仓库地址", "EMPTY_SOURCE");
  }

  if (sourceType === "local") {
    const resolvedPath = path.resolve(trimmedValue);
    await assertDirectoryReadable(resolvedPath, "LOCAL_PATH_NOT_FOUND");
    return { ...input, sourceValue: resolvedPath };
  }

  if (sourceType === "git") {
    if (looksLikeRemoteGitSource(trimmedValue)) {
      return { ...input, sourceValue: trimmedValue };
    }

    const resolvedPath = path.resolve(trimmedValue);
    await assertDirectoryReadable(resolvedPath, "LOCAL_GIT_REPO_INVALID");
    await assertGitRepository(resolvedPath);
    return { ...input, sourceValue: pathToFileURL(resolvedPath).href };
  }

  return { ...input, sourceValue: trimmedValue };
}

export async function getImportPreflightStatus(sourceType?: ImportProjectInput["sourceType"]) {
  const checks = await Promise.all([
    checkGitAvailability(),
    checkTempDirectoryWritable(),
    checkAppDirectoryWritable(),
  ]);

  const [git, temp, appDir] = checks;
  const requiredChecks = [appDir, ...(sourceType === "git" ? [git, temp] : []), ...(sourceType === "zip" ? [temp] : [])];

  return {
    git,
    temp,
    appDir,
    ok: requiredChecks.every((check) => check.ok),
  };
}

async function checkGitAvailability() {
  try {
    await assertGitAvailable();
    return { ok: true };
  } catch (error) {
    return { ok: false, code: error instanceof ImportError ? error.code : "GIT_NOT_AVAILABLE", message: error instanceof Error ? error.message : "git 不可用" };
  }
}

async function checkTempDirectoryWritable() {
  try {
    const { createUploadTempDir } = await import("@/lib/server/storage");
    await createUploadTempDir();
    return { ok: true };
  } catch (error) {
    return { ok: false, code: "TEMP_DIR_NOT_WRITABLE", message: error instanceof Error ? error.message : "系统临时目录不可写" };
  }
}

async function checkAppDirectoryWritable() {
  try {
    const { ensureAppDirs } = await import("@/lib/server/storage");
    await ensureAppDirs();
    return { ok: true };
  } catch (error) {
    return { ok: false, code: "APP_DIR_NOT_WRITABLE", message: error instanceof Error ? error.message : "应用数据目录不可写" };
  }
}

async function assertDirectoryReadable(targetPath: string, missingCode: "LOCAL_PATH_NOT_FOUND" | "LOCAL_GIT_REPO_INVALID") {
  let stats;
  try {
    stats = await fs.stat(targetPath);
  } catch (error) {
    throw new ImportError(
      missingCode === "LOCAL_GIT_REPO_INVALID" ? "本地 Git 仓库路径不存在" : "本地目录不存在",
      missingCode,
      { cause: error },
    );
  }

  if (!stats.isDirectory()) {
    throw new ImportError(
      missingCode === "LOCAL_GIT_REPO_INVALID" ? "本地 Git 仓库路径不是目录" : "导入路径不是目录",
      "LOCAL_PATH_NOT_DIRECTORY",
    );
  }

  try {
    await fs.access(targetPath);
  } catch (error) {
    throw new ImportError("本地目录不可读，请检查路径和权限", "LOCAL_PATH_NOT_READABLE", { cause: error });
  }
}

async function assertGitRepository(targetPath: string) {
  const gitDir = path.join(targetPath, ".git");
  try {
    await fs.stat(gitDir);
  } catch (error) {
    throw new ImportError("本地路径不是有效的 Git 仓库，请确认目录中包含 .git", "LOCAL_GIT_REPO_INVALID", { cause: error });
  }
}

async function assertGitAvailable() {
  const { execFile } = await import("node:child_process");
  await new Promise<void>((resolve, reject) => {
    execFile("git", ["--version"], (error) => {
      if (error) {
        reject(new ImportError("服务器未安装 git 或 git 不可执行", "GIT_NOT_AVAILABLE", { cause: error }));
        return;
      }
      resolve();
    });
  });
}

function looksLikeRemoteGitSource(value: string) {
  if (GIT_URL_PATTERN.test(value)) return true;
  if (value.startsWith("file://")) return true;
  if (WINDOWS_ABSOLUTE_PATTERN.test(value)) return false;
  if (UNC_PATH_PATTERN.test(value)) return false;
  return value.includes(":") && !value.includes(path.sep);
}

async function walkDirectory(
  rootPath: string,
  visitor: (absolutePath: string, stats: Awaited<ReturnType<typeof fs.stat>>) => Promise<boolean | void>,
) {
  const entries = await fs.readdir(rootPath, { withFileTypes: true });
  for (const entry of entries) {
    const absolutePath = path.join(rootPath, entry.name);
    const stats = await fs.stat(absolutePath);
    const shouldDescend = await visitor(absolutePath, stats);
    if (entry.isDirectory() && shouldDescend !== false) {
      await walkDirectory(absolutePath, visitor);
    }
  }
}
