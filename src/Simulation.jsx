import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, CircleStop, FastForward, Play, RotateCcw } from 'lucide-react';
import { tokenizeHTML } from './parser.js';
import { buildPda } from './pda.js';
import PdaDiagram from './PdaDiagram.jsx';

function location(source, offset) {
  const before = source.slice(0, Math.max(0, offset));
  return { line: before.split('\n').length, column: before.length - before.lastIndexOf('\n') };
}

function displayLexemes(source) {
  const parsed = tokenizeHTML(source); const rows = [];
  for (const token of parsed) {
    if (token.type === 'open') {
      const nameEnd = token.offset + 1 + token.name.length;
      rows.push({ lexeme: source.slice(token.offset, nameEnd), type: 'OPENING_TAG', offset: token.offset, endOffset: nameEnd, parserToken: token });
      for (const attr of token.attrs) rows.push({ lexeme: source.slice(attr.offset, attr.endOffset), type: 'ATTRIBUTE', offset: attr.offset, endOffset: attr.endOffset, parserToken: token });
      const endingStart = token.endOffset - (token.selfClosing ? 2 : 1);
      rows.push({ lexeme: source.slice(endingStart, token.endOffset), type: 'TAG_END', offset: endingStart, endOffset: token.endOffset, parserToken: token });
    } else {
      let type;
      if (token.type === 'close') type = 'CLOSING_TAG';
      else if (token.type === 'comment') type = 'COMMENT';
      else if (token.type === 'doctype') type = 'DOCTYPE';
      else type = token.value?.trim() ? 'TEXT' : 'WHITESPACE';
      rows.push({ lexeme: source.slice(token.offset, token.endOffset), type, offset: token.offset, endOffset: token.endOffset, parserToken: token });
    }
  }
  return rows;
}

function lexicalError(source) {
  try { return { rows: displayLexemes(source), error: null }; }
  catch (error) { return { rows: [], error: { ...location(source, error.offset), message: error.message } }; }
}

function SourcePreview({ source, token }) {
  if (!token || token.offset == null) return <pre className="sim-source">{source || 'Enter HTML in the editor, then validate it to start.'}</pre>;
  return <pre className="sim-source">{source.slice(0, token.offset)}<mark>{source.slice(token.offset, token.endOffset ?? token.offset + (token.lexeme?.length || 0)) || 'EOF'}</mark>{source.slice(token.endOffset ?? token.offset + (token.lexeme?.length || 0))}</pre>;
}

export default function Simulation({ source, validation, pdaOnly = false }) {
  const lexing = useMemo(() => lexicalError(source), [source]);
  const steps = useMemo(() => buildPda(source, validation), [source, validation]);
  const [lexIndex, setLexIndex] = useState(0); const [stepIndex, setStepIndex] = useState(0); const [playing, setPlaying] = useState(false);
  useEffect(() => { setLexIndex(0); setStepIndex(0); setPlaying(false); }, [source, validation]);
  useEffect(() => { if (!playing) return undefined; const timer = window.setInterval(() => setStepIndex(index => { if (index >= steps.length - 1) { setPlaying(false); return index; } return index + 1; }), 900); return () => window.clearInterval(timer); }, [playing, steps.length]);
  const currentLex = lexing.rows[lexIndex]; const current = steps[stepIndex];
  const sourceToken = current?.offset == null ? (currentLex || lexing.rows[lexIndex - 1]) : { offset: current.offset, endOffset: current.endOffset, lexeme: current.lexeme };
  const start = () => { setStepIndex(steps.length > 1 ? 1 : 0); setPlaying(false); };
  return <div className="simulation-view">
    {!pdaOnly && <section className="simulation-section"><div className="simulation-title"><span className="simulation-step-number">01</span><div><h3>Lexical analysis</h3><p>Watch the source get split into scanner tokens, from left to right.</p></div></div>
      <div className="sim-content-grid"><div className="sim-source-card"><div className="sim-card-heading"><span>INPUT SOURCE</span>{currentLex && <span>LEXEME {lexIndex + 1} / {lexing.rows.length}</span>}</div><SourcePreview source={source} token={currentLex} /><div className="lex-controls"><button onClick={() => setLexIndex(i => Math.max(0, i - 1))} disabled={!currentLex || lexIndex === 0}><ChevronLeft size={14} /> Previous</button><button onClick={() => setLexIndex(i => Math.min(lexing.rows.length - 1, i + 1))} disabled={!currentLex || lexIndex >= lexing.rows.length - 1}>Next lexeme <ChevronRight size={14} /></button></div></div>
        <div className="token-table-card"><div className="sim-card-heading"><span>TOKEN STREAM</span><span>{lexing.error ? 'SCAN ERROR' : `${lexing.rows.length} TOKENS`}</span></div>{lexing.error ? <div className="sim-lex-error">Line {lexing.error.line}, column {lexing.error.column}: {lexing.error.message}</div> : <div className="token-table-scroll"><table className="token-table"><thead><tr><th>Lexeme</th><th>Token type</th><th>Line</th></tr></thead><tbody>{lexing.rows.map((item, index) => <tr className={index === lexIndex ? 'token-active' : ''} key={`${item.offset}-${index}`} onClick={() => setLexIndex(index)}><td><code>{item.lexeme.replace(/\n/g, '↵').replace(/\t/g, '⇥')}</code></td><td><span className={`token-type token-${item.type.toLowerCase()}`}>{item.type}</span></td><td>{location(source, item.offset).line}</td></tr>)}</tbody></table>{!lexing.rows.length && <div className="token-empty">The submitted input has no tokens.</div>}</div>}</div></div>
      <div className="current-token-note"><span className="note-marker">↳</span>{currentLex ? <><strong>{currentLex.type}</strong> at line {location(source, currentLex.offset).line}: {currentLex.type === 'OPENING_TAG' ? 'begins an element and opens a scope.' : currentLex.type === 'CLOSING_TAG' ? 'closes the matching open element.' : currentLex.type === 'ATTRIBUTE' ? 'adds a name/value property to the opening element.' : currentLex.type === 'TAG_END' ? 'finishes the opening tag delimiter.' : currentLex.type === 'TEXT' ? 'is character content inside the document.' : currentLex.type === 'WHITESPACE' ? 'separates tokens in the source.' : 'is recognized as a markup token.'}</> : 'No token is selected.'}</div>
    </section>}
    <section className="simulation-section pda-section"><div className="simulation-title"><span className="simulation-step-number">02</span><div><h3>PDA stack simulation</h3><p>Each parser token causes a stack action, a no-op, or a rejection.</p></div></div>
      <PdaDiagram steps={steps} current={current} />
      <div className="pda-controls"><div className="pda-button-group"><button className="pda-start" onClick={start}><Play size={13} fill="currentColor" />Start simulation</button><button onClick={() => { setPlaying(false); setStepIndex(i => Math.min(steps.length - 1, i + 1)); }} disabled={stepIndex >= steps.length - 1}><ChevronRight size={14} />Next step</button><button onClick={() => { setPlaying(false); setStepIndex(i => Math.max(0, i - 1)); }} disabled={stepIndex === 0}><ChevronLeft size={14} />Previous</button></div><div className="pda-button-group"><button onClick={() => setPlaying(value => !value)} disabled={stepIndex >= steps.length - 1}>{playing ? <CircleStop size={14} /> : <FastForward size={14} />}{playing ? 'Pause' : 'Auto play'}</button><button onClick={() => { setPlaying(false); setStepIndex(0); }}><RotateCcw size={13} />Reset</button></div></div>
      <div className="pda-workspace"><div className="pda-left"><div className="pda-card"><div className="sim-card-heading"><span>PROCESSING INPUT</span><span>STEP {stepIndex} / {steps.length - 1}</span></div><SourcePreview source={source} token={sourceToken} /></div><div className={`pda-status status-${current?.type || 'initial'}`}><span className="pda-state-dot" /><div><strong>{current?.type === 'accept' ? 'ACCEPTED' : current?.type === 'reject' || current?.type === 'error' ? 'REJECTED' : current?.type === 'initial' ? 'READY' : 'PROCESSING'}</strong><span>{current?.action || current?.explanation}</span></div><span className="current-state-chip">{current?.state || 'q0'}</span></div><div className="pda-explanation"><span className="explanation-label">WHY</span>{current?.explanation}</div></div>
        <div className="stack-card"><div className="sim-card-heading"><span>TAG STACK</span><span>TOP</span></div><div className="stack-visual">{[...(current?.stack || [])].reverse().map((entry, index) => <div className={`stack-item ${index === 0 ? 'stack-top' : ''}`} key={`${entry.name}-${entry.offset}`}><span className="stack-top-label">{index === 0 ? 'TOP' : ''}</span>&lt;{entry.name}&gt;</div>)}<div className={`stack-item stack-bottom-marker ${!current?.stack?.length ? 'stack-top' : ''}`}><span className="stack-top-label">{!current?.stack?.length ? 'TOP' : ''}</span>Z0</div></div><div className="stack-bottom-line" /><div className="stack-foot">BOTTOM OF STACK</div></div></div>      <div className="pda-step-footer"><div><span className={`operation-chip operation-${current?.type}`}>{current?.action || current?.type?.toUpperCase()}</span><code className="formal-transition">{current?.transition?.label || 'Initial configuration: q0, Z0'}</code></div><span className="pda-cursor">{stepIndex + 1} of {steps.length}</span></div>
    </section>
  </div>;
}
