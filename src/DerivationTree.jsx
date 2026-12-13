import { useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Move, Plus } from 'lucide-react';

function toDerivation(node) {
  if (node.type === 'document') return { label: 'DOCUMENT', kind: 'symbol', children: node.children.map(toDerivation) };
  if (node.type === 'doctype') return { label: '<!doctype html>', kind: 'terminal' };
  if (node.type === 'text') return { label: node.value.replace(/\s+/g, ' ').trim() || 'whitespace', kind: 'terminal' };
  if (node.type === 'comment') return { label: `<!-- ${node.value.trim()} -->`, kind: 'terminal' };
  if (node.type === 'attribute') return { label: node.value === null ? node.name : `${node.name}="${node.value}"`, kind: 'attribute' };
  const open = { label: `<${node.name}${node.attrs?.length ? ' …' : ''}>`, kind: 'terminal' };
  const contents = node.children.map(toDerivation);
  const attributes = { label: 'ATTRIBUTES', kind: 'symbol', children: node.attrs?.length ? node.attrs.map(toDerivation) : [{ label: 'ε', kind: 'terminal' }] };
  if (node.name && ['area','base','br','col','embed','hr','img','input','link','meta','param','source','track','wbr'].includes(node.name)) {
    return { label: 'ELEMENT', kind: 'symbol', children: [open, attributes] };
  }
  const content = { label: 'CONTENT', kind: 'symbol', children: contents.length ? contents : [{ label: 'ε', kind: 'terminal' }] };
  return { label: 'ELEMENT', kind: 'symbol', children: [open, attributes, content, { label: `</${node.name}>`, kind: 'terminal' }] };
}

function measure(node, depth = 0, cursor = { x: 0 }) {
  const children = node.children || [];
  const measuredChildren = children.map(child => measure(child, depth + 1, cursor));
  if (!measuredChildren.length) {
    const result = { ...node, x: cursor.x * 160 + 100, y: depth * 100 + 54, children: [] };
    cursor.x += 1;
    return result;
  }
  return { ...node, x: (measuredChildren[0].x + measuredChildren.at(-1).x) / 2, y: depth * 100 + 54, children: measuredChildren };
}

function nodeCount(node) { return 1 + (node.children || []).reduce((sum, child) => sum + nodeCount(child), 0); }
function leafCount(node) { return node.children?.length ? node.children.reduce((sum, child) => sum + leafCount(child), 0) : 1; }
function maxDepth(node, depth = 0) { return node.children?.length ? Math.max(...node.children.map(child => maxDepth(child, depth + 1))) : depth; }

function Branches({ node }) {
  return <>{node.children?.map((child, index) => <g key={`${node.label}-${index}`}>
    <path className="derivation-edge" d={`M ${node.x} ${node.y + 19} C ${node.x} ${node.y + 47}, ${child.x} ${child.y - 47}, ${child.x} ${child.y - 20}`} markerEnd="url(#derivation-arrow)" />
    <Branches node={child} />
  </g>)}</>;
}

function Nodes({ node }) {
  const width = Math.max(75, Math.min(190, node.label.length * 7.2 + 26));
  return <g className={`derivation-node derivation-${node.kind}`} transform={`translate(${node.x}, ${node.y})`}>
    <rect x={-width / 2} y="-19" width={width} height="38" rx="5" />
    <text textAnchor="middle" dominantBaseline="central">{node.label.length > 25 ? `${node.label.slice(0, 22)}…` : node.label}</text>
  </g>;
}

function AllNodes({ node }) {
  return <><Nodes node={node} />{node.children?.map((child, index) => <AllNodes key={`${child.label}-${index}`} node={child} />)}</>;
}

export default function DerivationTree({ tree, treeKey }) {
  const viewport = useRef(null); const [zoom, setZoom] = useState(1); const [pan, setPan] = useState({ x: 0, y: 0 }); const drag = useRef(null);
  const layout = useMemo(() => tree ? measure(toDerivation(tree)) : null, [tree, treeKey]);
  if (!layout) return null;
  const width = Math.max(leafCount(layout) * 160 + 80, 400); const height = (maxDepth(layout) + 1) * 100 + 35;
  const fitTree = () => { const bounds = viewport.current?.getBoundingClientRect(); if (!bounds) return; setZoom(Math.min(1, (bounds.width - 28) / width, (bounds.height - 28) / height)); setPan({ x: 0, y: 0 }); };
  const startDrag = event => { if (event.button !== 0) return; drag.current = { x: event.clientX - pan.x, y: event.clientY - pan.y }; event.currentTarget.setPointerCapture(event.pointerId); };
  const moveDrag = event => { if (drag.current) setPan({ x: event.clientX - drag.current.x, y: event.clientY - drag.current.y }); };
  return <div className="derivation-panel">
    <div className="derivation-toolbar"><div className="derivation-legend"><span><i className="derivation-key symbol-key" />Grammar symbol</span><span><i className="derivation-key terminal-key" />Terminal</span><span><i className="derivation-key attribute-key" />Attribute</span></div><div className="tree-controls"><button onClick={() => setZoom(z => Math.max(.2, z - .15))} aria-label="Zoom out" title="Zoom out"><Minus size={14} /></button><span>{Math.round(zoom * 100)}%</span><button onClick={() => setZoom(z => Math.min(2.5, z + .15))} aria-label="Zoom in" title="Zoom in"><Plus size={14} /></button><button onClick={fitTree} aria-label="Fit tree" title="Fit entire tree"><Maximize2 size={14} /></button></div></div>
    <div className="derivation-viewport" ref={viewport} onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }}>
      <div className="derivation-canvas" style={{ width, height, transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}><svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Traditional top-down derivation tree">
        <defs><marker id="derivation-arrow" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto"><path d="M0,0 L7,3.5 L0,7 z" fill="#8292a5" /></marker></defs>
        <Branches node={layout} /><AllNodes node={layout} />
      </svg></div>
      <div className="pan-hint"><Move size={12} /> Drag to pan</div>
    </div>
    <div className="derivation-caption">Generated from the submitted parse tree · {nodeCount(layout)} nodes</div>
  </div>;
}
