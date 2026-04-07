import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import type { AppAiSettings, ProjectNode, ProjectRecord } from "@/lib/types/project-node";

const APP_DIR = path.join(process.cwd(), ".logic-mindmap");
const PROJECTS_DIR = path.join(APP_DIR, "projects");
const SOURCES_DIR = path.join(APP_DIR, "sources");
const SETTINGS_PATH = path.join(APP_DIR, "settings.ai.json");

export class StorageError extends Error {
  constructor(
    message: string,
    public readonly code:
      | "APP_DIR_NOT_WRITABLE"
      | "TEMP_DIR_NOT_WRITABLE"
      | "APP_DIR_INIT_FAILED",
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "StorageError";
  }
}

export async function ensureAppDirs() {
  try {
    await fs.mkdir(PROJECTS_DIR, { recursive: true });
    await fs.mkdir(SOURCES_DIR, { recursive: true });
    await assertDirectoryWritable(PROJECTS_DIR);
    await assertDirectoryWritable(SOURCES_DIR);
  } catch (error) {
    if (error instanceof StorageError) throw error;
    throw new StorageError("应用数据目录不可写，请检查 .logic-mindmap 目录权限", "APP_DIR_INIT_FAILED", { cause: error });
  }
}

export function createId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

export function createNodeId(filePath: string, suffix?: string) {
  const digest = crypto.createHash("sha1").update(`${filePath}:${suffix ?? ""}`).digest("hex").slice(0, 16);
  return `node_${digest}`;
}

export async function writeProjectRecord(project: ProjectRecord) {
  await ensureAppDirs();
  const filePath = path.join(PROJECTS_DIR, `${project.id}.json`);
  await fs.writeFile(filePath, JSON.stringify(project, null, 2), "utf8");
  return filePath;
}

export async function readProjectRecord(projectId: string) {
  const filePath = path.join(PROJECTS_DIR, `${projectId}.json`);
  const raw = await fs.readFile(filePath, "utf8");
  return JSON.parse(raw) as ProjectRecord;
}

export async function listProjectRecords() {
  await ensureAppDirs();
  const files = await fs.readdir(PROJECTS_DIR);
  const projects = await Promise.all(
    files.filter((file) => file.endsWith(".json")).map(async (file) => JSON.parse(await fs.readFile(path.join(PROJECTS_DIR, file), "utf8")) as ProjectRecord),
  );
  return projects.sort((a, b) => (a.importedAt < b.importedAt ? 1 : -1));
}

export async function createTempSourceDir(projectId: string) {
  await ensureAppDirs();
  const dir = path.join(SOURCES_DIR, projectId);
  await fs.mkdir(dir, { recursive: true });
  await assertDirectoryWritable(dir);
  return dir;
}

export async function createUploadTempDir() {
  const prefix = path.join(os.tmpdir(), "logic-mindmap-");
  try {
    const dir = await fs.mkdtemp(prefix);
    await assertDirectoryWritable(dir);
    return dir;
  } catch (error) {
    throw new StorageError("系统临时目录不可写，请检查服务器临时目录权限", "TEMP_DIR_NOT_WRITABLE", { cause: error });
  }
}

export async function readCodeForNode(project: ProjectRecord, node: ProjectNode) {
  const sourceNode = resolveSourceNode(project, node);
  const absolutePath = path.join(project.rootPath, sourceNode.path);
  const content = await fs.readFile(absolutePath, "utf8");

  if (!sourceNode.codeRange) {
    return { absolutePath, code: content, node: sourceNode };
  }

  const lines = content.split(/\r?\n/);
  const start = Math.max(sourceNode.codeRange.startLine - 1, 0);
  const end = Math.min(sourceNode.codeRange.endLine, lines.length);
  return {
    absolutePath,
    code: lines.slice(start, end).join("\n"),
    node: sourceNode,
  };
}

export async function readAppAiSettings() {
  await ensureAppDirs();

  try {
    const raw = await fs.readFile(SETTINGS_PATH, "utf8");
    return JSON.parse(raw) as AppAiSettings;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return null;
    }
    throw error;
  }
}

export async function writeAppAiSettings(settings: Pick<AppAiSettings, "baseURL" | "apiKey" | "model">) {
  await ensureAppDirs();

  const payload: AppAiSettings = {
    ...settings,
    updatedAt: new Date().toISOString(),
  };

  await fs.writeFile(SETTINGS_PATH, JSON.stringify(payload, null, 2), "utf8");
  return payload;
}

async function assertDirectoryWritable(dirPath: string) {
  const probePath = path.join(dirPath, `.write-test-${crypto.randomUUID()}`);
  try {
    await fs.writeFile(probePath, "ok", "utf8");
    await fs.unlink(probePath);
  } catch (error) {
    throw new StorageError(`目录不可写: ${dirPath}`, "APP_DIR_NOT_WRITABLE", { cause: error });
  }
}

function resolveSourceNode(project: ProjectRecord, node: ProjectNode) {
  const sourceNodeId = node.sourceNodeIds?.[0] ?? node.metadata.sourceNodeIds?.[0];
  if (sourceNodeId && project.sourceNodes?.[sourceNodeId]) {
    return project.sourceNodes[sourceNodeId];
  }
  return node;
}
