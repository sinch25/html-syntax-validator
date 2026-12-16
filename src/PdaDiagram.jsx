import { useMemo } from 'react';

const STATE_POSITIONS = { q0: { x: 112, y: 0 }, q1: { x: 378, y: 0 }, q2: { x: 658, y: 0 }, q_error: { x: 378, y: 0 } };

function transitionGroups(steps) {
  const groups = new Map();
  for (const step of steps) {
    const item = step.transition;
    if (!item) continue;
    const edge = item.from === item.to ? `${item.from}-loop` : `${item.from}-${item.to}`;
    if (!groups.has(edge)) groups.set(edge, []);
    const group = groups.get(edge);
    if (!group.some(current => current.id === item.id)) group.push(item);
  }
  return groups;
}

function Label({ item, x, y, active }) {
  const width = Math.min(288, Math.max(106, item.label.length * 5.35 + 15));
  return <g className={`pda-transition-label ${active ? 'diagram-label-active' : ''}`} transform={`translate(${x}, ${y})`}>
    <title>{item.label}</title>
    <rect x={-width / 2} y="-9" width={width} height="18" rx="4" />
    <text textAnchor="middle" dominantBaseline="central">{item.label}</text>
  </g>;
}

function State({ name, x, y, active }) {
  return <g className={`pda-state ${active ? 'pda-state-active' : ''}`} transform={`translate(${x}, ${y})`}>
    {name === 'q2' && <circle className="state-accept-ring" r="49" />}
    <circle className="state-circle" r="42" />
    <text className="state-name" textAnchor="middle" dominantBaseline="central">{name}</text>
  </g>;
}

function TransitionPath({ id, d, active }) {
  return <path className={`pda-arrow ${active ? 'pda-arrow-active' : ''}`} d={d} markerEnd="url(#pda-arrowhead)"><title>{id}</title></path>;
}

export default function PdaDiagram({ steps, current }) {
  const groups = useMemo(() => transitionGroups(steps), [steps]);
  const q0Loops = groups.get('q0-loop') || [];
  const q1Loops = groups.get('q1-loop') || [];
  const topRows = Math.max(q0Loops.length, q1Loops.length, 1);
  const baseY = 125 + topRows * 23;
  const errorY = baseY + 180;
  const chartHeight = errorY + 68;
  const activeTransition = current?.transition?.id;
  const q0ToQ1 = groups.get('q0-q1') || [];
  const q1ToQ2 = groups.get('q1-q2') || [];
  const q0ToQ2 = groups.get('q0-q2') || [];
  const q0Errors = groups.get('q0-q_error') || [];
  const q1Errors = groups.get('q1-q_error') || [];
  const q0X = STATE_POSITIONS.q0.x; const q1X = STATE_POSITIONS.q1.x; const q2X = STATE_POSITIONS.q2.x; const errorX = STATE_POSITIONS.q_error.x;
  const errorLeftLabelY = errorY - 48;
  return <div className="pda-diagram-panel">
    <div className="pda-diagram-heading"><div><strong>PDA STATE MACHINE</strong><span>Runtime transitions from this input</span></div><span className="pda-generalized-note">Generalized tag-name stack · bottom marker Z0</span></div>
    <div className="pda-diagram-scroll"><svg className="pda-diagram" viewBox={`0 0 760 ${chartHeight}`} role="img" aria-label="Pushdown automaton state diagram for the current HTML validation">
      <defs><marker id="pda-arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 z" /></marker></defs>
      <TransitionPath id="start" d={`M 20 ${baseY} L ${q0X - 45} ${baseY}`} active={false} />
      <text className="diagram-start-label" x="18" y={baseY - 13}>START</text>

      {q0Loops.length > 0 && <TransitionPath id="q0-loop" d={`M ${q0X - 30} ${baseY - 31} C ${q0X - 89} ${baseY - 112}, ${q0X + 89} ${baseY - 112}, ${q0X + 30} ${baseY - 31}`} active={q0Loops.some(item => item.id === activeTransition)} />}
      {q0Loops.map((item, index) => <Label key={item.id} item={item} x={q0X} y={baseY - 130 - index * 22} active={item.id === activeTransition} />)}

      {q0ToQ1.length > 0 && <TransitionPath id="q0-q1" d={`M ${q0X + 43} ${baseY} Q 245 ${baseY - 13} ${q1X - 43} ${baseY}`} active={q0ToQ1.some(item => item.id === activeTransition)} />}
      {q0ToQ1.map((item, index) => <Label key={item.id} item={item} x={245} y={baseY - 31 - index * 21} active={item.id === activeTransition} />)}

      {q1Loops.length > 0 && <TransitionPath id="q1-loop" d={`M ${q1X - 30} ${baseY - 31} C ${q1X - 89} ${baseY - 112}, ${q1X + 89} ${baseY - 112}, ${q1X + 30} ${baseY - 31}`} active={q1Loops.some(item => item.id === activeTransition)} />}
      {q1Loops.map((item, index) => <Label key={item.id} item={item} x={q1X} y={baseY - 130 - index * 22} active={item.id === activeTransition} />)}

      {q1ToQ2.map((item, index) => <g key={item.id}><TransitionPath id={item.label} d={`M ${q1X + 44} ${baseY} Q 520 ${baseY - 13} ${q2X - 51} ${baseY}`} active={item.id === activeTransition} /><Label item={item} x={520} y={baseY - 29 - index * 21} active={item.id === activeTransition} /></g>)}
      {q0ToQ2.map((item, index) => <g key={item.id}><TransitionPath id={item.label} d={`M ${q0X + 34} ${baseY + 27} Q 335 ${baseY + 136} ${q2X - 52} ${baseY + 19}`} active={item.id === activeTransition} /><Label item={item} x={385} y={baseY + 78 + index * 22} active={item.id === activeTransition} /></g>)}

      {q0Errors.length > 0 && <TransitionPath id="q0-q_error" d={`M ${q0X + 19} ${baseY + 38} Q 210 ${baseY + 116} ${errorX - 42} ${errorY - 42}`} active={q0Errors.some(item => item.id === activeTransition)} />}
      {q0Errors.map((item, index) => <Label key={item.id} item={item} x={222} y={baseY + 82 + index * 22} active={item.id === activeTransition} />)}
      {q1Errors.length > 0 && <TransitionPath id="q1-q_error" d={`M ${q1X} ${baseY + 43} L ${errorX} ${errorY - 44}`} active={q1Errors.some(item => item.id === activeTransition)} />}
      {q1Errors.map((item, index) => <Label key={item.id} item={item} x={q1X + 118} y={errorLeftLabelY - index * 22} active={item.id === activeTransition} />)}

      <State name="q0" x={q0X} y={baseY} active={current?.state === 'q0'} />
      <State name="q1" x={q1X} y={baseY} active={current?.state === 'q1'} />
      <State name="q2" x={q2X} y={baseY} active={current?.state === 'q2'} />
      <State name="q_error" x={errorX} y={errorY} active={current?.state === 'q_error'} />
    </svg></div>
    <div className="pda-diagram-footer"><span>q0 reads tokens</span><span>q1 applies stack operations</span><span>q2 accepts with Z0</span><span>q_error rejects</span></div>
  </div>;
}
