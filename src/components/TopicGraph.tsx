"use client";

import { useMemo } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  MiniMap,
  type Node,
  type Edge,
  type NodeProps,
  Handle,
  Position,
  useNodesState,
  useEdgesState,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";

interface TopicNode {
  intent_id: string;
  intent: string;
  intent_cluster: string;
  primary_keyword: { keyword: string; estimated_difficulty?: string };
  secondary_keywords: string[];
  strategic_layer: string;
  content_type: string;
  priority_score: number;
  parent_pillar: string | null;
  sibling_intents: string[];
  cross_cluster_links: string[];
}

interface TopicGraphProps {
  nodes: TopicNode[];
}

const LAYER_COLORS: Record<string, { bg: string; border: string; text: string }> = {
  L1_Pillar: { bg: "#1e3a5f", border: "#3b82f6", text: "#93c5fd" },
  L2_Support: { bg: "#1a3a2a", border: "#22c55e", text: "#86efac" },
  L3_Tool: { bg: "#3b2f1a", border: "#f59e0b", text: "#fcd34d" },
};

const DIFFICULTY_ICON: Record<string, string> = {
  easy: "🟢",
  medium: "🟡",
  hard: "🔴",
};

function TopicNodeComponent({ data }: NodeProps) {
  const d = data as unknown as {
    label: string;
    layer: string;
    difficulty?: string;
    score: number;
    type: string;
  };
  const colors = LAYER_COLORS[d.layer] || LAYER_COLORS.L1_Pillar;

  return (
    <div
      style={{
        background: colors.bg,
        borderColor: colors.border,
        color: colors.text,
        borderWidth: 1,
        borderStyle: "solid",
        borderRadius: 8,
        padding: "8px 12px",
        minWidth: 130,
        maxWidth: 190,
        boxShadow: "0 2px 8px rgba(0,0,0,0.3)",
      }}
    >
      <Handle type="target" position={Position.Top} style={{ background: "#6b7280", width: 6, height: 6 }} />
      <div style={{ fontSize: 11, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
        {d.label}
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 4 }}>
        <span style={{ fontSize: 9, opacity: 0.7 }}>{d.type}</span>
        {d.difficulty && <span style={{ fontSize: 9 }}>{DIFFICULTY_ICON[d.difficulty]}</span>}
        <span style={{ fontSize: 9, opacity: 0.5, marginLeft: "auto" }}>P{d.score}</span>
      </div>
      <Handle type="source" position={Position.Bottom} style={{ background: "#6b7280", width: 6, height: 6 }} />
    </div>
  );
}

const nodeTypes = { topicNode: TopicNodeComponent };

export default function TopicGraph({ nodes: topicNodes }: TopicGraphProps) {
  const { flowNodes, flowEdges } = useMemo(() => {
    const clusters = Array.from(new Set(topicNodes.map((n) => n.intent_cluster)));
    const clusterX: Record<string, number> = {};
    clusters.forEach((c, i) => {
      clusterX[c] = i * 320;
    });

    const clusterCount: Record<string, number> = {};

    const fNodes: Node[] = topicNodes.map((tn) => {
      const cluster = tn.intent_cluster;
      const idx = clusterCount[cluster] ?? 0;
      clusterCount[cluster] = idx + 1;

      const layerY =
        tn.strategic_layer === "L1_Pillar" ? 0 : tn.strategic_layer === "L2_Support" ? 160 : 320;

      return {
        id: tn.intent_id,
        type: "topicNode",
        position: {
          x: clusterX[cluster] + (idx % 2) * 210,
          y: layerY + Math.floor(idx / 2) * 120,
        },
        data: {
          label: tn.primary_keyword.keyword,
          layer: tn.strategic_layer,
          difficulty: tn.primary_keyword.estimated_difficulty,
          score: tn.priority_score,
          type: tn.content_type,
        },
      };
    });

    const nodeIds = new Set(fNodes.map((n) => n.id));
    const fEdges: Edge[] = [];

    for (const tn of topicNodes) {
      if (tn.parent_pillar && nodeIds.has(tn.parent_pillar) && tn.parent_pillar !== tn.intent_id) {
        fEdges.push({
          id: `parent-${tn.intent_id}`,
          source: tn.parent_pillar,
          target: tn.intent_id,
          type: "default",
          style: { stroke: "#6b7280", strokeWidth: 2 },
        });
      }

      for (const sib of tn.sibling_intents ?? []) {
        if (nodeIds.has(sib) && tn.intent_id < sib) {
          fEdges.push({
            id: `sibling-${tn.intent_id}-${sib}`,
            source: tn.intent_id,
            target: sib,
            type: "default",
            style: { stroke: "#4b5563", strokeWidth: 1, strokeDasharray: "5 5" },
          });
        }
      }

      for (const link of tn.cross_cluster_links ?? []) {
        if (nodeIds.has(link) && tn.intent_id < link) {
          fEdges.push({
            id: `cross-${tn.intent_id}-${link}`,
            source: tn.intent_id,
            target: link,
            type: "default",
            style: { stroke: "#7c3aed", strokeWidth: 1, strokeDasharray: "2 4" },
          });
        }
      }
    }

    return { flowNodes: fNodes, flowEdges: fEdges };
  }, [topicNodes]);

  const [nodes, , onNodesChange] = useNodesState(flowNodes);
  const [edges, , onEdgesChange] = useEdgesState(flowEdges);

  return (
    <div style={{ width: "100%", height: 450, borderRadius: 12, overflow: "hidden", border: "1px solid #383838", background: "#171717" }}>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        minZoom={0.3}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background color="#2f2f2f" gap={20} />
        <Controls
          style={{ background: "#2f2f2f", borderColor: "#383838", borderRadius: 8 }}
        />
        <MiniMap
          nodeColor={() => "#3f3f46"}
          maskColor="rgba(0,0,0,0.7)"
          style={{ background: "#171717", borderColor: "#383838" }}
        />
      </ReactFlow>
    </div>
  );
}
