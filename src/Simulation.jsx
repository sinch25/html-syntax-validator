import { useEffect, useMemo, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, CircleStop, FastForward, Play, RotateCcw } from 'lucide-react';
import { tokenizeHTML, VOID_TAGS } from './parser.js';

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

function buildPda(source, validation) {
  let tokens;
  try { tokens = tokenizeHTML(source); }
  catch (error) { const at = location(source, error.offset); return [{ type: 'initial', explanation: 'The scanner starts with an empty tag stack.' }, { type: 'error', offset: error.offset, lexeme: source.slice(error.offset, error.offset + 1) || 'EOF', explanation: `${error.message} (line ${at.line}, column ${at.column})`, stack: [] }, { type: 'reject', explanation: 'REJECTED · Tokenization failed before parsing could continue.', stack: [] }]; }
  const steps = [{ type: 'initial', explanation: 'The PDA starts in q₀ with an empty stack.' }]; const stack = []; let doctypeSeen = false; let rejected = false;
  const errorOffset = validation.errors[0] ? source.split('\n').slice(0, validation.errors[0].line - 1).reduce((n, line) => n + line.length + 1, 0) + validation.errors[0].column - 1 : Infinity;
  const addError = (token, message) => { steps.push({ type: 'error', offset: token.offset, endOffset: token.endOffset, lexeme: source.slice(token.offset, token.endOffset), explanation: message, stack: [...stack] }); rejected = true; };
  for (const token of tokens) {
    if (rejected) break;
    let action = 'NO OP'; let explanation = 'This token carries no tag-stack action.';
    const tokenIsFirstValidationError = !validation.valid && errorOffset >= token.offset && errorOffset < token.endOffset && !validation.errors[0].message.startsWith('Unclosed tag');
    if (tokenIsFirstValidationError && !(token.type === 'close' && stack.at(-1)?.name === token.name)) { addError(token, validation.errors[0].message); continue; }
    if (token.type === 'open' && VOID_TAGS.has(token.name)) explanation = `⟨${token.name}⟩ is a void element, so it does not enter the stack.`;
    else if (token.type === 'open' && token.selfClosing) { addError(token, `Self-closing syntax is not supported for <${token.name}>.`); continue; }
    else if (token.type === 'open') { stack.push({ name: token.name, offset: token.offset }); action = `PUSH <${token.name}>`; explanation = `Opening <${token.name}> must be matched later, so push it onto the stack.`; }
    else if (token.type === 'close') {
      if (VOID_TAGS.has(token.name)) { addError(token, `Void element <${token.name}> cannot be closed.`); continue; }
      if (!stack.length) { addError(token, `Unmatched </${token.name}>: the stack is empty.`); continue; }
      if (stack.at(-1).name !== token.name) { addError(token, `Mismatch: </${token.name}> cannot close <${stack.at(-1).name}> at the top of the stack.`); continue; }
      stack.pop(); action = `POP <${token.name}>`; explanation = `The top tag matches </${token.name}>, so it is popped.`;
    } else if (token.type === 'doctype') {
      if (doctypeSeen) { addError(token, 'The doctype may appear only once.'); continue; }
      doctypeSeen = true; explanation = 'A doctype declaration does not change the tag stack.';
    } else if (token.type === 'text' && token.value.trim() && stack.length === 0) {
      addError(token, 'Text appears outside an element while the tag stack is empty.'); continue;
    } else if (token.type === 'text') explanation = token.value.trim() ? 'Text is content inside the current element; the stack stays unchanged.' : 'Whitespace separates markup; the stack stays unchanged.';
    else if (token.type === 'comment') explanation = 'Comments are ignored by the PDA; the stack stays unchanged.';
    steps.push({ type: 'token', offset: token.offset, endOffset: token.endOffset, lexeme: source.slice(token.offset, token.endOffset), action, explanation, stack: [...stack] });
  }
  if (!rejected && !validation.valid) {
    const item = validation.errors[0];
    const offset = errorOffset;
    steps.push({ type: 'error', offset: source.length, endOffset: source.length, lexeme: 'EOF', explanation: item.message, stack: [...stack] }); rejected = true;
  }
  if (!rejected && stack.length) { const top = stack.at(-1); steps.push({ type: 'error', offset: source.length, lexeme: 'EOF', explanation: `Unclosed <${top.name}> remains on the stack.`, stack: [...stack] }); rejected = true; }
  if (!rejected) steps.push({ type: 'accept', offset: source.length, lexeme: 'EOF', explanation: 'ACCEPTED · All tags matched and the stack is empty.', stack: [] });
  if (rejected) steps.push({ type: 'reject', offset: source.length, endOffset: source.length, lexeme: 'EOF', explanation: 'REJECTED · The input does not satisfy the supported HTML grammar.', stack: [...(steps.at(-1)?.stack || [])] });
  return steps;
}

function SourcePreview({ source, token }) {
  if (!token || token.offset == null) return <pre className="sim-source">{source || 'Enter HTML in the editor, then validate it to start.'}</pre>;
  return <pre className="sim-source">{source.slice(0, token.offset)}<mark>{source.slice(token.offset, token.endOffset ?? token.offset + (token.lexeme?.length || 0)) || 'EOF'}</mark>{source.slice(token.endOffset ?? token.offset + (token.lexeme?.length || 0))}</pre>;
}

export default function Simulation({ source, validation }) {
  const lexing = useMemo(() => lexicalError(source), [source]);
  const steps = useMemo(() => buildPda(source, validation), [source, validation]);
  const [lexIndex, setLexIndex] = useState(0); const [stepIndex, setStepIndex] = useState(0); const [playing, setPlaying] = useState(false);
  useEffect(() => { setLexIndex(0); setStepIndex(0); setPlaying(false); }, [source, validation]);
  useEffect(() => { if (!playing) return undefined; const timer = window.setInterval(() => setStepIndex(index => { if (index >= steps.length - 1) { setPlaying(false); return index; } return index + 1; }), 900); return () => window.clearInterval(timer); }, [playing, steps.length]);
  const currentLex = lexing.rows[lexIndex]; const current = steps[stepIndex];
  const sourceToken = current?.offset == null ? (currentLex || lexing.rows[lexIndex - 1]) : { offset: current.offset, endOffset: current.endOffset, lexeme: current.lexeme };
  const start = () => { setStepIndex(steps.length > 1 ? 1 : 0); setPlaying(false); };
  return <div className="simulation-view">
    <section className="simulation-section"><div className="simulation-title"><span className="simulation-step-number">01</span><div><h3>Lexical analysis</h3><p>Watch the source get split into scanner tokens, from left to right.</p></div></div>
      <div className="sim-content-grid"><div className="sim-source-card"><div className="sim-card-heading"><span>INPUT SOURCE</span>{currentLex && <span>LEXEME {lexIndex + 1} / {lexing.rows.length}</span>}</div><SourcePreview source={source} token={currentLex} /><div className="lex-controls"><button onClick={() => setLexIndex(i => Math.max(0, i - 1))} disabled={!currentLex || lexIndex === 0}><ChevronLeft size={14} /> Previous</button><button onClick={() => setLexIndex(i => Math.min(lexing.rows.length - 1, i + 1))} disabled={!currentLex || lexIndex >= lexing.rows.length - 1}>Next lexeme <ChevronRight size={14} /></button></div></div>
        <div className="token-table-card"><div className="sim-card-heading"><span>TOKEN STREAM</span><span>{lexing.error ? 'SCAN ERROR' : `${lexing.rows.length} TOKENS`}</span></div>{lexing.error ? <div className="sim-lex-error">Line {lexing.error.line}, column {lexing.error.column}: {lexing.error.message}</div> : <div className="token-table-scroll"><table className="token-table"><thead><tr><th>Lexeme</th><th>Token type</th><th>Line</th></tr></thead><tbody>{lexing.rows.map((item, index) => <tr className={index === lexIndex ? 'token-active' : ''} key={`${item.offset}-${index}`} onClick={() => setLexIndex(index)}><td><code>{item.lexeme.replace(/\n/g, '↵').replace(/\t/g, '⇥')}</code></td><td><span className={`token-type token-${item.type.toLowerCase()}`}>{item.type}</span></td><td>{location(source, item.offset).line}</td></tr>)}</tbody></table>{!lexing.rows.length && <div className="token-empty">The submitted input has no tokens.</div>}</div>}</div></div>
      <div className="current-token-note"><span className="note-marker">↳</span>{currentLex ? <><strong>{currentLex.type}</strong> at line {location(source, currentLex.offset).line}: {currentLex.type === 'OPENING_TAG' ? 'begins an element and opens a scope.' : currentLex.type === 'CLOSING_TAG' ? 'closes the matching open element.' : currentLex.type === 'ATTRIBUTE' ? 'adds a name/value property to the opening element.' : currentLex.type === 'TAG_END' ? 'finishes the opening tag delimiter.' : currentLex.type === 'TEXT' ? 'is character content inside the document.' : currentLex.type === 'WHITESPACE' ? 'separates tokens in the source.' : 'is recognized as a markup token.'}</> : 'No token is selected.'}</div>
    </section>
    <section className="simulation-section pda-section"><div className="simulation-title"><span className="simulation-step-number">02</span><div><h3>PDA stack simulation</h3><p>Each parser token causes a stack action, a no-op, or a rejection.</p></div></div>
      <div className="pda-controls"><div className="pda-button-group"><button className="pda-start" onClick={start}><Play size={13} fill="currentColor" />Start simulation</button><button onClick={() => { setPlaying(false); setStepIndex(i => Math.min(steps.length - 1, i + 1)); }} disabled={stepIndex >= steps.length - 1}><ChevronRight size={14} />Next step</button><button onClick={() => { setPlaying(false); setStepIndex(i => Math.max(0, i - 1)); }} disabled={stepIndex === 0}><ChevronLeft size={14} />Previous</button></div><div className="pda-button-group"><button onClick={() => setPlaying(value => !value)} disabled={stepIndex >= steps.length - 1}>{playing ? <CircleStop size={14} /> : <FastForward size={14} />}{playing ? 'Pause' : 'Auto play'}</button><button onClick={() => { setPlaying(false); setStepIndex(0); }}><RotateCcw size={13} />Reset</button></div></div>
      <div className="pda-workspace"><div className="pda-left"><div className="pda-card"><div className="sim-card-heading"><span>PROCESSING INPUT</span><span>STEP {stepIndex} / {steps.length - 1}</span></div><SourcePreview source={source} token={sourceToken} /></div><div className={`pda-status status-${current?.type || 'initial'}`}><span className="pda-state-dot" /><div><strong>{current?.type === 'accept' ? 'ACCEPTED' : current?.type === 'reject' || current?.type === 'error' ? 'REJECTED' : current?.type === 'initial' ? 'READY' : 'PROCESSING'}</strong><span>{current?.action || current?.explanation}</span></div></div><div className="pda-explanation"><span className="explanation-label">WHY</span>{current?.explanation}</div></div>
        <div className="stack-card"><div className="sim-card-heading"><span>TAG STACK</span><span>TOP ↓</span></div><div className="stack-visual">{current?.stack?.length ? [...current.stack].reverse().map((entry, index) => <div className={`stack-item ${index === 0 ? 'stack-top' : ''}`} key={`${entry.name}-${entry.offset}`}><span className="stack-top-label">{index === 0 ? 'TOP' : ''}</span>&lt;{entry.name}&gt;</div>) : <div className="stack-empty">EMPTY</div>}</div><div className="stack-bottom-line" /><div className="stack-foot">BOTTOM OF STACK</div></div></div>
      <div className="pda-step-footer"><div><span className={`operation-chip operation-${current?.type}`}>{current?.action || current?.type?.toUpperCase()}</span><span className="operation-lexeme">{current?.lexeme || (current?.type === 'initial' ? 'q₀' : '—')}</span></div><span className="pda-cursor">{stepIndex + 1} of {steps.length}</span></div>
    </section>
  </div>;
}
