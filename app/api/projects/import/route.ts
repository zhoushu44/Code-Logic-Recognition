import { NextResponse } from "next/server";
import { createUploadTempDir, StorageError } from "@/lib/server/storage";
import { getImportPreflightStatus, ImportError, importProject } from "@/lib/parser/project-scanner";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") || "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const sourceType = String(formData.get("sourceType") || "zip") as "zip";
      const file = formData.get("file");
      if (!(file instanceof File)) {
        return NextResponse.json({ error: "缺少压缩包文件" }, { status: 400 });
      }

      const preflight = await getImportPreflightStatus(sourceType);
      if (!preflight.ok) {
        throw firstFailedPreflight(preflight, sourceType);
      }

      const tempDir = await createUploadTempDir();
      const tempPath = `${tempDir}/${file.name}`;
      const bytes = Buffer.from(await file.arrayBuffer());
      await import("node:fs/promises").then((fs) => fs.writeFile(tempPath, bytes));
      const project = await importProject({ sourceType, sourceValue: file.name, uploadedFilePath: tempPath });
      return NextResponse.json({ project });
    }

    const body = await request.json();
    const sourceType = body.sourceType as "local" | "git" | "zip";
    const preflight = await getImportPreflightStatus(sourceType);
    if (!preflight.ok) {
      throw firstFailedPreflight(preflight, sourceType);
    }

    const project = await importProject({
      sourceType,
      sourceValue: typeof body.sourceValue === "string" ? body.sourceValue : "",
    });
    return NextResponse.json({ project });
  } catch (error) {
    const mapped = mapImportError(error);
    return NextResponse.json({ error: mapped.message }, { status: mapped.status });
  }
}

function firstFailedPreflight(
  preflight: Awaited<ReturnType<typeof getImportPreflightStatus>>,
  sourceType: "local" | "git" | "zip",
) {
  if (!preflight.appDir.ok) {
    return new StorageError(preflight.appDir.message || "应用数据目录不可写", "APP_DIR_INIT_FAILED");
  }
  if ((sourceType === "git" || sourceType === "zip") && !preflight.temp.ok) {
    return new StorageError(preflight.temp.message || "系统临时目录不可写", "TEMP_DIR_NOT_WRITABLE");
  }
  if (sourceType === "git" && !preflight.git.ok) {
    return new ImportError(preflight.git.message || "服务器未安装 git 或 git 不可执行", "GIT_NOT_AVAILABLE");
  }
  return new Error("导入前检查失败");
}

function mapImportError(error: unknown) {
  if (error instanceof ImportError) {
    const causeMessage = getCauseMessage(error);
    switch (error.code) {
      case "INVALID_SOURCE_TYPE":
      case "EMPTY_SOURCE":
      case "LOCAL_PATH_NOT_FOUND":
      case "LOCAL_PATH_NOT_DIRECTORY":
      case "LOCAL_PATH_NOT_READABLE":
      case "LOCAL_GIT_REPO_INVALID":
      case "ZIP_FILE_MISSING":
        return { status: 400, message: error.message };
      case "ZIP_EXTRACT_FAILED":
        return { status: 400, message: appendCause(error.message, causeMessage) };
      case "GIT_NOT_AVAILABLE":
        return { status: 503, message: error.message };
      case "GIT_CLONE_FAILED":
        return { status: 400, message: appendCause("Git 仓库导入失败，请检查仓库地址、访问权限或本地仓库路径是否有效", causeMessage) };
    }
  }

  if (error instanceof StorageError) {
    switch (error.code) {
      case "TEMP_DIR_NOT_WRITABLE":
        return { status: 503, message: error.message };
      case "APP_DIR_NOT_WRITABLE":
      case "APP_DIR_INIT_FAILED":
        return { status: 503, message: appendCause("应用数据目录不可写，请检查 .logic-mindmap 目录权限", getCauseMessage(error)) };
    }
  }

  return {
    status: 500,
    message: appendCause("项目导入失败", error instanceof Error ? error.message : undefined),
  };
}

function appendCause(message: string, cause?: string) {
  if (!cause || cause === message) return message;
  return `${message}（${cause}）`;
}

function getCauseMessage(error: Error) {
  const cause = (error as Error & { cause?: unknown }).cause;
  if (!cause) return undefined;
  if (cause instanceof Error) return cause.message;
  if (typeof cause === "string") return cause;
  return undefined;
}
