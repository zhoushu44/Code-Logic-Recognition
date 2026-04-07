"use client";

import { BrainCircuit, FolderUp, GitBranch, PackageOpen } from "lucide-react";
import type { CSSProperties, FormEvent } from "react";
import { useMemo, useState } from "react";

interface ImportPanelProps {
  onImported: (project: { id: string; name: string }) => void;
  compact?: boolean;
}

export function ImportPanel({ onImported, compact = false }: ImportPanelProps) {
  const [sourceType, setSourceType] = useState<"local" | "git" | "zip">("local");
  const [sourceValue, setSourceValue] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const inputMeta = useMemo(() => {
    if (sourceType === "local") {
      return {
        label: "本地目录路径",
        placeholder: "例如：C:/Users/zs/Desktop/my-project",
      };
    }

    return {
      label: "Git 仓库地址或本地仓库路径",
      placeholder: "例如：https://github.com/user/repo.git、git@github.com:user/repo.git、C:/repos/my-project",
    };
  }, [sourceType]);

  async function handleImport(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);

    try {
      let response: Response;
      if (sourceType === "zip") {
        const formData = new FormData();
        formData.append("sourceType", "zip");
        if (file) formData.append("file", file);
        response = await fetch("/api/projects/import", { method: "POST", body: formData });
      } else {
        response = await fetch("/api/projects/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sourceType, sourceValue }),
        });
      }

      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "导入失败");
      onImported(data.project);
    } catch (err) {
      setError(err instanceof Error ? err.message : "导入失败");
    } finally {
      setLoading(false);
    }
  }

  const sourceOptions: Array<{
    value: "local" | "git" | "zip";
    label: string;
    Icon: typeof FolderUp;
  }> = [
    { value: "local", label: "本地文件夹", Icon: FolderUp },
    { value: "git", label: "Git 仓库", Icon: GitBranch },
    { value: "zip", label: "压缩包上传", Icon: PackageOpen },
  ];

  return (
    <form className={`import-panel ${compact ? "is-compact" : ""}`} onSubmit={handleImport}>
      <div className="import-panel__chips">
        {sourceOptions.map(({ value, label, Icon }) => (
          <button
            type="button"
            key={value}
            onClick={() => setSourceType(value)}
            className={sourceType === value ? "is-active" : ""}
          >
            <Icon size={14} />
            {label}
          </button>
        ))}
      </div>

      <div className="import-panel__body">
        {sourceType === "zip" ? (
          <label key="zip" className="import-panel__field">
            <span>选择压缩包</span>
            <input
              type="file"
              accept=".zip"
              onChange={(event) => setFile(event.target.files?.[0] ?? null)}
              style={inputStyle}
            />
          </label>
        ) : (
          <label key={sourceType} className="import-panel__field">
            <span>{inputMeta.label}</span>
            <input
              value={sourceValue}
              onChange={(event) => setSourceValue(event.target.value)}
              placeholder={inputMeta.placeholder}
              style={inputStyle}
            />
          </label>
        )}

        <div className="import-panel__hint">
          <BrainCircuit size={15} />
          <span>
            {compact
              ? "可随时重新导入或更换来源。"
              : sourceType === "zip"
                ? "ZIP 上传会在服务器临时目录中解压，部署时需要临时目录和 .logic-mindmap 目录可写。"
                : sourceType === "git"
                  ? "支持远程 Git 地址和本地仓库路径；部署服务器需安装 git，并允许写入临时目录与 .logic-mindmap。"
                  : "支持本地目录直接扫描；如果目录不存在或无读取权限，系统会返回明确错误提示。"}
          </span>
        </div>
      </div>

      {error ? <div className="import-panel__error">{error}</div> : null}
      <button className="import-panel__submit" disabled={loading || (sourceType === "zip" ? !file : !sourceValue.trim())}>
        {loading ? "导入中..." : compact ? "重新导入" : "开始解析"}
      </button>
    </form>
  );
}

const inputStyle: CSSProperties = {
  width: "100%",
  borderRadius: 18,
  border: "1px solid rgba(255,255,255,0.12)",
  background: "rgba(255,255,255,0.04)",
  color: "#f6f0e9",
  padding: "14px 16px",
};
