import {
  ArrowRight,
  GitFork,
  List,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useMemo, useState, type MouseEvent } from 'react';
import type {
  EvidenceGraphData,
  EvidenceGraphEdge,
  EvidenceGraphNode,
} from '../shared/types.ts';

interface EvidenceGraphPanelProps {
  graph: EvidenceGraphData;
  lowBandwidth: boolean;
  onSelectSource?: (sourceId: string) => void;
}

const NODE_COLORS: Record<
  EvidenceGraphNode['type'],
  { fill: string; stroke: string; badge: string }
> = {
  source: { fill: '#0F203B', stroke: '#0D9488', badge: 'SOURCE' },
  followup: { fill: '#0F203B', stroke: '#0284C7', badge: 'FOLLOW-UP' },
  statement: { fill: '#F8FAFC', stroke: '#64748B', badge: 'QUOTE' },
  transcript_segment: { fill: '#F8FAFC', stroke: '#0D9488', badge: 'SPEECH' },
  visual_observation: { fill: '#F8FAFC', stroke: '#0284C7', badge: 'MEDIA' },
  reassurance: { fill: '#F0FDFA', stroke: '#0F766E', badge: 'REASSURANCE' },
  hazard: { fill: '#FEF2F2', stroke: '#DC2626', badge: 'RISK' },
  contradiction: { fill: '#FFFBEB', stroke: '#D97706', badge: 'CONFLICT' },
  uncertainty: { fill: '#FFFBEB', stroke: '#B45309', badge: 'UNCERTAIN' },
  missing_info: { fill: '#F1F5F9', stroke: '#475569', badge: 'GAP' },
};

const EDGE_COLORS: Record<EvidenceGraphEdge['label'], string> = {
  Supports: '#0D9488',
  Contradicts: '#DC2626',
  'Derived from': '#64748B',
  'Requires confirmation': '#D97706',
};

interface PositionedNode extends EvidenceGraphNode {
  x: number;
  y: number;
}

const COL_X = [36, 336, 656];
const NODE_W = 228;
const NODE_H = 66;
const ROW_GAP = 86;

export function EvidenceGraphPanel({
  graph,
  lowBandwidth,
  onSelectSource,
}: EvidenceGraphPanelProps) {
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(
    graph.nodes[0]?.id ?? null,
  );
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [viewMode, setViewMode] = useState<'graph' | 'table'>(lowBandwidth ? 'table' : 'graph');

  const layout = useMemo(() => {
    const columns: EvidenceGraphNode[][] = [[], [], []];
    for (const node of graph.nodes) {
      const c = Math.max(0, Math.min(2, node.column));
      columns[c].push(node);
    }

    const positioned: PositionedNode[] = [];
    let maxRows = 1;

    columns.forEach((colNodes, colIdx) => {
      if (colNodes.length > maxRows) maxRows = colNodes.length;
      colNodes.forEach((node, rowIdx) => {
        positioned.push({
          ...node,
          x: COL_X[colIdx],
          y: 30 + rowIdx * ROW_GAP,
        });
      });
    });

    const nodeMap = new Map(positioned.map((n) => [n.id, n]));
    const height = Math.max(300, maxRows * ROW_GAP + 50);
    return {
      nodes: positioned,
      nodeMap,
      width: 920,
      height,
    };
  }, [graph]);

  const selectedNode =
    layout.nodes.find((n) => n.id === selectedNodeId) ?? layout.nodes[0] ?? null;

  const connectedEdges = selectedNode
    ? graph.edges.filter((e) => e.from === selectedNode.id || e.to === selectedNode.id)
    : [];

  const handleMouseDown = (e: MouseEvent<SVGSVGElement>) => {
    if ((e.target as Element).closest('[data-graph-node="true"]')) return;
    setDragging({
      startX: e.clientX,
      startY: e.clientY,
      origX: pan.x,
      origY: pan.y,
    });
  };

  const handleMouseMove = (e: MouseEvent<SVGSVGElement>) => {
    if (!dragging) return;
    setPan({
      x: dragging.origX + (e.clientX - dragging.startX),
      y: dragging.origY + (e.clientY - dragging.startY),
    });
  };

  const handleMouseUp = () => setDragging(null);

  const handleFit = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <section
      id="evidence-graph"
      aria-labelledby="evidence-graph-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="flex items-start gap-2.5">
          <GitFork className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 id="evidence-graph-heading" className="font-display text-xl font-bold text-slate-900">
              Evidence Intelligence Graph
            </h2>
            <p className="text-xs text-slate-600">
              Interactive trace linking submitted sources, matched excerpts, and dynamic risk conclusions. Updates live with Human Review.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {viewMode === 'graph' && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
                aria-label="Zoom out evidence graph"
                className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ZoomOut className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="font-mono text-xs text-slate-600 w-11 text-center tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                aria-label="Zoom in evidence graph"
                className="p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <ZoomIn className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={handleFit}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Fit</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setViewMode((m) => (m === 'graph' ? 'table' : 'graph'))}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 cursor-pointer"
          >
            <List className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{viewMode === 'graph' ? 'Accessible List View' : 'Interactive Graph View'}</span>
          </button>
        </div>
      </div>

      {/* Edge Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700">
        {(['Derived from', 'Supports', 'Contradicts', 'Requires confirmation'] as const).map((label) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block w-4 h-0.5"
              style={{ backgroundColor: EDGE_COLORS[label] }}
              aria-hidden="true"
            />
            <span>{label}</span>
          </span>
        ))}
        <span className="font-mono text-slate-500 ml-auto tabular-nums">
          {graph.nodes.length} nodes · {graph.edges.length} edges
        </span>
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-x-auto border border-slate-200 rounded-lg">
          <table className="w-full text-left border-collapse text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-mono">
              <tr>
                <th className="py-2.5 px-3">From</th>
                <th className="py-2.5 px-3">Relationship</th>
                <th className="py-2.5 px-3">To</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {graph.edges.map((edge) => {
                const fromN = layout.nodeMap.get(edge.from);
                const toN = layout.nodeMap.get(edge.to);
                return (
                  <tr key={edge.id}>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {fromN?.label ?? edge.from}
                    </td>
                    <td className="py-2.5 px-3 font-mono" style={{ color: EDGE_COLORS[edge.label] }}>
                      {edge.label}
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-900">
                      {toN?.label ?? edge.to}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Interactive SVG Canvas */}
          <div className="lg:col-span-8 border border-slate-200 rounded-lg bg-[#F8FAFC] overflow-x-auto">
            <svg
              viewBox={`0 0 ${layout.width} ${layout.height}`}
              className="w-full min-w-[640px] select-none cursor-grab active:cursor-grabbing"
              style={{ height: Math.min(540, Math.max(320, layout.height)) }}
              role="img"
              aria-label="Evidence Intelligence Graph diagram"
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            >
              <defs>
                {Object.entries(EDGE_COLORS).map(([label, color]) => (
                  <marker
                    key={label}
                    id={`arrow-${label.replace(/\s+/g, '-')}`}
                    viewBox="0 0 10 10"
                    refX="9"
                    refY="5"
                    markerWidth="6"
                    markerHeight="6"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 1 L 10 5 L 0 9 z" fill={color} />
                  </marker>
                ))}
              </defs>

              <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                {/* Edges */}
                {graph.edges.map((edge) => {
                  const fromN = layout.nodeMap.get(edge.from);
                  const toN = layout.nodeMap.get(edge.to);
                  if (!fromN || !toN) return null;
                  const x1 = fromN.x + NODE_W;
                  const y1 = fromN.y + NODE_H / 2;
                  const x2 = toN.x;
                  const y2 = toN.y + NODE_H / 2;
                  const cx = (x1 + x2) / 2;
                  const isHighlighted =
                    selectedNode && (edge.from === selectedNode.id || edge.to === selectedNode.id);
                  const color = EDGE_COLORS[edge.label];

                  return (
                    <g key={edge.id} opacity={selectedNode && !isHighlighted ? 0.35 : 0.95}>
                      <path
                        d={`M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}`}
                        fill="none"
                        stroke={color}
                        strokeWidth={isHighlighted ? 2.4 : 1.5}
                        strokeDasharray={edge.label === 'Requires confirmation' ? '4 3' : undefined}
                        markerEnd={`url(#arrow-${edge.label.replace(/\s+/g, '-')})`}
                      />
                    </g>
                  );
                })}

                {/* Nodes */}
                {layout.nodes.map((node) => {
                  const theme = NODE_COLORS[node.type];
                  const isDark = node.type === 'source' || node.type === 'followup';
                  const isSelected = selectedNode?.id === node.id;
                  const isRejected = node.verificationState === 'human_rejected';

                  return (
                    <g
                      key={node.id}
                      data-graph-node="true"
                      transform={`translate(${node.x}, ${node.y})`}
                      role="button"
                      tabIndex={0}
                      aria-label={`${theme.badge}: ${node.label}`}
                      onClick={() => setSelectedNodeId(node.id)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedNodeId(node.id);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                      opacity={isRejected ? 0.5 : 1}
                    >
                      <rect
                        width={NODE_W}
                        height={NODE_H}
                        rx={8}
                        fill={theme.fill}
                        stroke={isSelected ? '#0F172A' : theme.stroke}
                        strokeWidth={isSelected ? 2.5 : 1.4}
                      />
                      <text
                        x={10}
                        y={18}
                        fontSize={9.5}
                        fontFamily="JetBrains Mono, monospace"
                        fontWeight={600}
                        fill={isDark ? '#5EEAD4' : theme.stroke}
                      >
                        {theme.badge}
                      </text>
                      <text
                        x={10}
                        y={36}
                        fontSize={11.5}
                        fontFamily="DM Sans, sans-serif"
                        fontWeight={600}
                        fill={isDark ? '#FFFFFF' : '#0F172A'}
                      >
                        {node.label.length > 29 ? `${node.label.slice(0, 28)}…` : node.label}
                      </text>
                      <text
                        x={10}
                        y={53}
                        fontSize={9.5}
                        fontFamily="JetBrains Mono, monospace"
                        fill={isDark ? '#CBD5E1' : '#475569'}
                      >
                        {(node.subtitle ?? '').slice(0, 32)}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          </div>

          {/* Selected Node Inspector */}
          <div className="lg:col-span-4 border border-slate-200 rounded-lg bg-slate-50 p-4 space-y-3">
            <div className="text-xs font-mono font-semibold text-slate-600 uppercase">
              Selected Node Inspector
            </div>
            {selectedNode ? (
              <div className="space-y-3 text-xs">
                <div>
                  <span className="font-mono font-semibold text-teal-800 uppercase">
                    {selectedNode.type.replace(/_/g, ' ')}
                  </span>
                  <h3 className="text-sm font-bold text-slate-900 mt-0.5 break-words">
                    {selectedNode.label}
                  </h3>
                  {selectedNode.subtitle && (
                    <div className="font-mono text-slate-600 mt-0.5">
                      {selectedNode.subtitle}
                    </div>
                  )}
                </div>

                {selectedNode.excerptOrObservation && (
                  <p className="text-slate-800 leading-relaxed bg-white border border-slate-200 rounded p-2.5">
                    {selectedNode.excerptOrObservation}
                  </p>
                )}

                {selectedNode.timestampRangeSeconds && (
                  <div className="font-mono text-slate-700">
                    Timestamp: {selectedNode.timestampRangeSeconds.start.toFixed(1)}s –{' '}
                    {selectedNode.timestampRangeSeconds.end.toFixed(1)}s
                  </div>
                )}

                {connectedEdges.length > 0 && (
                  <div className="space-y-1 pt-2 border-t border-slate-200">
                    <div className="font-semibold text-slate-700">Connected Links ({connectedEdges.length})</div>
                    <ul className="space-y-1">
                      {connectedEdges.slice(0, 5).map((e) => {
                        const otherId = e.from === selectedNode.id ? e.to : e.from;
                        const other = layout.nodeMap.get(otherId);
                        return (
                          <li key={e.id} className="text-slate-700 truncate">
                            <span className="font-mono font-semibold">{e.label}</span> →{' '}
                            {other?.label ?? otherId}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}

                {selectedNode.sourceId && onSelectSource && (
                  <button
                    type="button"
                    onClick={() => onSelectSource(selectedNode.sourceId!)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 hover:bg-teal-600 text-white font-semibold cursor-pointer"
                  >
                    <span>Inspect Source ({selectedNode.sourceId})</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-600">Select a node in the graph to inspect links and provenance.</p>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
