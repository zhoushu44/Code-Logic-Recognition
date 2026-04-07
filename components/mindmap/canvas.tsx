"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addEdge,
  applyNodeChanges,
  Background,
  Controls,
  MarkerType,
  MiniMap,
  ReactFlow,
  type Edge,
  type Node,
  type NodeChange,
  type NodeTypes,
  type OnNodesChange,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { ProjectNode, ProjectRelation } from "@/lib/types/project-node";
import { NodeCard } from "@/components/mindmap/node-card";

const nodeTypes: NodeTypes = {
  projectNode: NodeCard as NodeTypes[string],
};

interface MindmapCanvasProps {
  nodes: Record<string, ProjectNode>;
  relations: ProjectRelation[];
  expandedNodeIds: string[];
  highlightedNodeIds: string[];
  selectedNodeId?: string;
  onToggleNode: (nodeId: string) => void;
  onOpenCode: (nodeId: string) => void;
  onSelectNode: (nodeId: string) => void;
}

interface PositionedVisibleNode {
  id: string;
  node: ProjectNode;
  depth: number;
  order: number;
  position: { x: number; y: number };
}

export function MindmapCanvas(props: MindmapCanvasProps) {
  const visibleLayout = useMemo(() => getVisibleLayout(props.nodes, props.expandedNodeIds), [props.nodes, props.expandedNodeIds]);
  const [flowNodes, setFlowNodes] = useState<Node[]>([]);
  const previousVisibleIds = useRef<string[]>([]);

  useEffect(() => {
    const visibleIdSet = new Set(visibleLayout.visibleIds);
    const previousVisibleIdSet = new Set(previousVisibleIds.current);

    setFlowNodes((current) => {
      const currentById = new Map(current.map((node) => [node.id, node]));
      const nextNodes = visibleLayout.layout.map((item) => {
        const existingNode = currentById.get(item.id);
        const isNewlyVisible = !previousVisibleIdSet.has(item.id);

        return {
          id: item.id,
          type: "projectNode",
          position: existingNode && !isNewlyVisible ? existingNode.position : item.position,
          draggable: true,
          data: {
            node: item.node,
            expanded: props.expandedNodeIds.includes(item.id) || item.node.type === "project",
            selected: props.selectedNodeId === item.id,
            highlighted: props.highlightedNodeIds.includes(item.id),
            onToggle: () => props.onToggleNode(item.id),
            onOpenCode: () => props.onOpenCode(item.id),
            onSelect: () => props.onSelectNode(item.id),
          },
        } satisfies Node;
      });

      return nextNodes.filter((node) => visibleIdSet.has(node.id));
    });

    previousVisibleIds.current = visibleLayout.visibleIds;
  }, [visibleLayout, props.expandedNodeIds, props.highlightedNodeIds, props.onOpenCode, props.onSelectNode, props.onToggleNode, props.selectedNodeId]);

  const onNodesChange = useCallback<OnNodesChange>((changes: NodeChange[]) => {
    setFlowNodes((current) => applyNodeChanges(changes, current));
  }, []);

  const flowEdges = useMemo<Edge[]>(() => {
    const visibleIds = new Set(visibleLayout.visibleIds);
    return props.relations
      .filter((relation) => visibleIds.has(relation.from) && visibleIds.has(relation.to))
      .map((relation) => ({
        id: relation.id,
        source: relation.from,
        target: relation.to,
        label: relation.type === "contains" ? undefined : relation.label ?? relation.type,
        animated: relation.type !== "contains",
        markerEnd: { type: MarkerType.ArrowClosed },
        style:
          relation.type === "calls"
            ? { stroke: "#ff7a59", strokeWidth: 1.6 }
            : relation.type === "dependsOn"
              ? { stroke: "#d7b375", strokeWidth: 1.2, strokeDasharray: "5 5" }
              : { stroke: "rgba(255,255,255,0.18)", strokeWidth: 1.1 },
      }));
  }, [props.relations, visibleLayout.visibleIds]);

  return (
    <div className="mindmap-shell">
      <div className="mindmap-shell__hintbar">
        <span>主线优先</span>
        <span>点击选中</span>
        <span>拖动整理</span>
        <strong>展开任意节点继续看子逻辑</strong>
      </div>
      <div className="mindmap-shell__canvas">
        <ReactFlow
          nodes={flowNodes}
          edges={flowEdges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          fitView
          fitViewOptions={{ padding: 0.2 }}
          panOnDrag
          panOnScroll
          selectionOnDrag={false}
          minZoom={0.35}
          maxZoom={1.6}
          proOptions={{ hideAttribution: true }}
        >
          <Background color="rgba(255,255,255,0.05)" gap={26} size={1} />
          <MiniMap pannable zoomable nodeColor="#ff7a59" maskColor="rgba(8,8,12,0.72)" />
          <Controls showInteractive={false} />
        </ReactFlow>
      </div>
    </div>
  );
}

function getVisibleLayout(nodeMap: Record<string, ProjectNode>, expandedNodeIds: string[]) {
  const expanded = new Set(expandedNodeIds);
  const visible = new Set<string>();
  const root = Object.values(nodeMap).find((node) => node.type === "project");
  if (!root) return { layout: [] as PositionedVisibleNode[], visibleIds: [] as string[] };

  const queue: Array<{ id: string; depth: number }> = [{ id: root.id, depth: 0 }];
  const orderByDepth = new Map<number, number>();
  const depthById = new Map<string, number>();

  while (queue.length) {
    const current = queue.shift();
    if (!current) continue;
    if (visible.has(current.id)) continue;

    visible.add(current.id);
    depthById.set(current.id, current.depth);
    const depthCount = orderByDepth.get(current.depth) ?? 0;
    orderByDepth.set(current.depth, depthCount + 1);

    const node = nodeMap[current.id];
    if (!node || (!expanded.has(current.id) && current.id !== root.id)) continue;

    node.children.forEach((childId) => {
      if (!visible.has(childId)) {
        queue.push({ id: childId, depth: current.depth + 1 });
      }
    });
  }

  const rowByDepth = new Map<number, number>();
  const layout = Array.from(visible).map((id) => {
    const node = nodeMap[id];
    const depth = depthById.get(id) ?? getDepth(nodeMap, root.id, id);
    const order = rowByDepth.get(depth) ?? 0;
    rowByDepth.set(depth, order + 1);

    return {
      id,
      node,
      depth,
      order,
      position: {
        x: depth * 380,
        y: order * 250 + (depth % 2 === 0 ? 24 : 96),
      },
    } satisfies PositionedVisibleNode;
  });

  return { layout, visibleIds: Array.from(visible) };
}

function getDepth(nodeMap: Record<string, ProjectNode>, rootId: string, targetId: string, depth = 0): number {
  if (rootId === targetId) return depth;
  const root = nodeMap[rootId];
  for (const childId of root?.children ?? []) {
    const result = getDepth(nodeMap, childId, targetId, depth + 1);
    if (result !== -1) return result;
  }
  return -1;
}
