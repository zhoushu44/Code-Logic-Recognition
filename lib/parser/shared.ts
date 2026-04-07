import path from "node:path";

export function detectLanguage(filePath: string) {
  const ext = path.extname(filePath).toLowerCase();
  if ([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"].includes(ext)) return "typescript";
  if (ext === ".py") return "python";
  if ([".json", ".toml", ".yml", ".yaml", ".md"].includes(ext)) return ext.slice(1);
  return "text";
}

export function normalizeProjectPath(rootPath: string, targetPath: string) {
  return path.relative(rootPath, targetPath).split(path.sep).join("/");
}

export function extname(filePath: string) {
  return path.extname(filePath).toLowerCase();
}

export function isCodeFile(filePath: string) {
  return [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".py"].includes(extname(filePath));
}

export function isConfigFile(filePath: string) {
  const normalized = filePath.toLowerCase();
  return [
    "package.json",
    "tsconfig.json",
    "requirements.txt",
    "pyproject.toml",
    "setup.py",
    "dockerfile",
  ].some((name) => normalized.endsWith(name));
}
