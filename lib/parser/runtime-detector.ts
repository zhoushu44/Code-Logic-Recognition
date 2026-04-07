import fs from "node:fs/promises";
import path from "node:path";

export interface RuntimeSummaryData {
  install: string[];
  dev: string[];
  build: string[];
  test: string[];
  env: string[];
  frameworkHint?: string;
  entryFiles: string[];
  configFiles: string[];
  summary: string;
}

async function safeRead(filePath: string) {
  try {
    return await fs.readFile(filePath, "utf8");
  } catch {
    return null;
  }
}

async function pathExists(filePath: string) {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

async function collectExistingPaths(rootPath: string, candidates: string[]) {
  const existing: string[] = [];
  for (const candidate of candidates) {
    if (await pathExists(path.join(rootPath, candidate))) {
      existing.push(candidate);
    }
  }
  return existing;
}

function pickNodeInstallCommand(lockfiles: string[]) {
  if (lockfiles.includes("pnpm-lock.yaml")) return "pnpm install";
  if (lockfiles.includes("yarn.lock")) return "yarn install";
  if (lockfiles.includes("bun.lockb") || lockfiles.includes("bun.lock")) return "bun install";
  return "npm install";
}

export async function detectRuntimeSummary(rootPath: string): Promise<RuntimeSummaryData> {
  const packageJsonRaw = await safeRead(path.join(rootPath, "package.json"));
  const requirementsRaw = await safeRead(path.join(rootPath, "requirements.txt"));
  const pyprojectRaw = await safeRead(path.join(rootPath, "pyproject.toml"));
  const envExampleRaw = await safeRead(path.join(rootPath, ".env.example"));

  const install = new Set<string>();
  const dev = new Set<string>();
  const build = new Set<string>();
  const test = new Set<string>();
  const env = new Set<string>();
  const entryFiles = new Set<string>();
  const configFiles = new Set<string>();
  let frameworkHint: string | undefined;

  const nodeLockfiles = await collectExistingPaths(rootPath, ["pnpm-lock.yaml", "yarn.lock", "package-lock.json", "bun.lockb", "bun.lock"]);
  const nextConfigs = await collectExistingPaths(rootPath, ["next.config.ts", "next.config.js", "next.config.mjs"]);
  const viteConfigs = await collectExistingPaths(rootPath, ["vite.config.ts", "vite.config.js", "vite.config.mjs"]);
  const pythonEntries = await collectExistingPaths(rootPath, ["main.py", "app.py", "server.py", "manage.py", "wsgi.py"]);
  const webEntries = await collectExistingPaths(rootPath, [
    "app/page.tsx",
    "app/page.jsx",
    "app/layout.tsx",
    "app/layout.jsx",
    "pages/_app.tsx",
    "pages/_app.jsx",
    "pages/index.tsx",
    "pages/index.jsx",
    "src/main.ts",
    "src/main.tsx",
    "src/main.js",
    "src/main.jsx",
    "main.ts",
    "main.tsx",
    "main.js",
    "main.jsx",
    "index.ts",
    "index.tsx",
    "index.js",
    "index.jsx",
  ]);

  if (packageJsonRaw) {
    configFiles.add("package.json");
    nodeLockfiles.forEach((file) => configFiles.add(file));
    nextConfigs.forEach((file) => configFiles.add(file));
    viteConfigs.forEach((file) => configFiles.add(file));

    const pkg = JSON.parse(packageJsonRaw) as {
      scripts?: Record<string, string>;
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = { ...pkg.dependencies, ...pkg.devDependencies };

    if (deps.next) frameworkHint = "Next.js";
    else if (deps.react && deps["react-dom"]) frameworkHint = deps.vite ? "Vite + React" : "React";
    else if (deps.vite) frameworkHint = "Vite";

    install.add(pickNodeInstallCommand(nodeLockfiles));

    if (pkg.scripts?.dev) {
      if (nodeLockfiles.includes("pnpm-lock.yaml")) dev.add("pnpm dev");
      else if (nodeLockfiles.includes("yarn.lock")) dev.add("yarn dev");
      else if (nodeLockfiles.includes("bun.lockb") || nodeLockfiles.includes("bun.lock")) dev.add("bun run dev");
      else dev.add("npm run dev");
    }
    if (pkg.scripts?.build) {
      if (nodeLockfiles.includes("pnpm-lock.yaml")) build.add("pnpm build");
      else if (nodeLockfiles.includes("yarn.lock")) build.add("yarn build");
      else if (nodeLockfiles.includes("bun.lockb") || nodeLockfiles.includes("bun.lock")) build.add("bun run build");
      else build.add("npm run build");
    }
    if (pkg.scripts?.test) {
      if (nodeLockfiles.includes("pnpm-lock.yaml")) test.add("pnpm test");
      else if (nodeLockfiles.includes("yarn.lock")) test.add("yarn test");
      else if (nodeLockfiles.includes("bun.lockb") || nodeLockfiles.includes("bun.lock")) test.add("bun test");
      else test.add("npm test");
    }

    webEntries.forEach((file) => entryFiles.add(file));
  }

  if (requirementsRaw || pyprojectRaw) {
    if (requirementsRaw) configFiles.add("requirements.txt");
    if (pyprojectRaw) configFiles.add("pyproject.toml");

    install.add(requirementsRaw ? "pip install -r requirements.txt" : "pip install -e .");

    const pythonSource = `${pyprojectRaw ?? ""}\n${requirementsRaw ?? ""}`;
    if (/fastapi/i.test(pythonSource)) {
      frameworkHint = frameworkHint ?? "FastAPI";
      dev.add("uvicorn main:app --reload");
    }
    if (/flask/i.test(pythonSource)) {
      frameworkHint = frameworkHint ?? "Flask";
      dev.add("flask run");
    }
    if (/django/i.test(pythonSource)) {
      frameworkHint = frameworkHint ?? "Django";
      dev.add("python manage.py runserver");
    }
    if (!dev.size) {
      if (pythonEntries.includes("main.py")) dev.add("python main.py");
      else if (pythonEntries.includes("app.py")) dev.add("python app.py");
    }
    test.add("pytest");
    pythonEntries.forEach((file) => entryFiles.add(file));
  }

  if (envExampleRaw) {
    for (const line of envExampleRaw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
      env.add(trimmed.split("=")[0]);
    }
  }

  const summaryParts = [
    frameworkHint ? `框架: ${frameworkHint}` : undefined,
    install.size ? `安装: ${Array.from(install).join(" / ")}` : undefined,
    dev.size ? `启动: ${Array.from(dev).join(" / ")}` : undefined,
    build.size ? `构建: ${Array.from(build).join(" / ")}` : undefined,
    test.size ? `测试: ${Array.from(test).join(" / ")}` : undefined,
    entryFiles.size ? `入口候选: ${Array.from(entryFiles).slice(0, 5).join(", ")}` : undefined,
    configFiles.size ? `关键配置: ${Array.from(configFiles).slice(0, 6).join(", ")}` : undefined,
    env.size ? `环境变量: ${Array.from(env).join(", ")}` : undefined,
  ].filter(Boolean);

  return {
    install: Array.from(install),
    dev: Array.from(dev),
    build: Array.from(build),
    test: Array.from(test),
    env: Array.from(env),
    frameworkHint,
    entryFiles: Array.from(entryFiles),
    configFiles: Array.from(configFiles),
    summary: summaryParts.length ? summaryParts.join("；") : "未识别到明确的运行方式，请检查 README 与配置文件。",
  };
}
