"use client";

import type { CSSProperties } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { ArrowBigLeft, ArrowRight, ChevronDown, ChevronRight, Move } from "lucide-react";
import type { ProjectNode } from "@/lib/types/project-node";

type NodeCardData = {
  node: ProjectNode;
  expanded: boolean;
  selected: boolean;
  highlighted: boolean;
  onToggle: () => void;
  onOpenCode: () => void;
  onSelect: () => void;
};

type MindmapFlowNode = Node<NodeCardData, "projectNode">;

const accents: Record<string, string> = {
  project: "#ff7a59",
  entry: "#ffd166",
  service: "#7cc6fe",
  helper: "#79d7b4",
  query: "#b197fc",
  branch: "#ff9f68",
  runtime: "#d7b375",
};

export function NodeCard({ data }: NodeProps<MindmapFlowNode>) {
  const accent = accents[data.node.kind ?? data.node.type] || "#ff7a59";
  const isExpandable = data.node.children.length > 0 || data.node.hasMore;
  const canOpenCode = Boolean(data.node.codeRange || data.node.sourceNodeIds?.length || data.node.metadata.sourceNodeIds?.length);

  return (
    <div
      className={`logic-node-card ${data.selected ? "is-selected" : ""} ${data.highlighted ? "is-highlighted" : ""}`}
      style={{ ["--node-accent" as string]: accent } as CSSProperties}
      onClick={data.onSelect}
    >
      <div className="logic-node-card__accent" />
      <Handle type="target" position={Position.Left} style={{ background: accent, border: 0 }} />

      <div className="logic-node-card__head">
        <div>
          <div className="logic-node-card__kind">{data.node.kind ?? data.node.type}</div>
          <h3>{data.node.title}</h3>
        </div>
        <div className="logic-node-card__move">
          <Move size={14} />
          <span>拖动</span>
        </div>
      </div>

      <div className="logic-node-card__io">
        <section>
          <div className="logic-node-card__label">
            <ArrowRight size={12} />
            <span>输入</span>
          </div>
          <p>{data.node.inputSummary ?? "承接上游输入"}</p>
        </section>
        <section>
          <div className="logic-node-card__label">
            <ChevronDown size={12} />
            <span>逻辑</span>
          </div>
          <p>{data.node.logicSummary ?? "执行当前步骤"}</p>
        </section>
        <section>
          <div className="logic-node-card__label">
            <ArrowBigLeft size={12} />
            <span>输出</span>
          </div>
          <p>{data.node.outputSummary ?? "把结果交给下游"}</p>
        </section>
      </div>

      <div className="logic-node-card__path">{data.node.path}</div>

      <div className="logic-node-card__actions">
        {isExpandable ? (
          <button
            className="nodrag nopan logic-node-card__button is-primary"
            onClick={(event) => {
              event.stopPropagation();
              data.onToggle();
            }}
            type="button"
          >
            <ChevronRight size={14} style={{ transform: data.expanded ? "rotate(90deg)" : "rotate(0deg)", transition: "transform 160ms ease" }} />
            {data.expanded ? "收起" : "展开子逻辑"}
          </button>
        ) : null}
      </div>

      <Handle type="source" position={Position.Right} style={{ background: accent, border: 0 }} />
    </div>
  );
}
