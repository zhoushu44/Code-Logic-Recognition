"use client";

import { Settings2 } from "lucide-react";

interface ProjectRailProps {
  project: { id: string; name: string } | null;
  isHydratingProject: boolean;
  aiStatusLabel: string;
  onOpenSettings: () => void;
  children: React.ReactNode;
}

export function ProjectRail({ project, isHydratingProject, aiStatusLabel, onOpenSettings, children }: ProjectRailProps) {
  const panels = Array.isArray(children) ? children : [children];
  const [importPanel, overviewPanel] = panels;

  return (
    <section className="workflow-rail">
      <div className="workflow-rail__topline">
        <div className="rail-brand">
          <div className="rail-brand__eyebrow">Runtime Map</div>
          <h1 className="rail-brand__title">导入项目，先看主线，再逐层展开子逻辑。</h1>
        </div>

        <div className="rail-toolbar">
          <div className="rail-toolbar__meta">
            <div>
              <span>当前项目</span>
              <strong>{project?.name ?? "未导入"}</strong>
            </div>
            <div>
              <span>AI 状态</span>
              <strong>{aiStatusLabel}</strong>
            </div>
          </div>

          <div className="rail-toolbar__actions">
            <button type="button" className="ghost-button rail-toolbar__settings" onClick={onOpenSettings}>
              <Settings2 size={14} />
              AI 设置
            </button>
            <span className={`status-pill ${isHydratingProject ? "is-busy" : project ? "is-ready" : ""}`}>
              {isHydratingProject ? "解析中" : project ? "已载入" : "待导入"}
            </span>
          </div>
        </div>
      </div>

      <div className="workflow-rail__body">
        <div className="rail-import-card">{importPanel}</div>
        <div className="rail-overview-slot">{overviewPanel}</div>
      </div>
    </section>
  );
}
