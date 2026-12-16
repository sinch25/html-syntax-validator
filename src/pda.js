import { tokenizeHTML, VOID_TAGS } from './parser.js';

function location(source, offset) {
  const before = source.slice(0, Math.max(0, offset));
  return { line: before.split('\n').length, column: before.length - before.lastIndexOf('\n') };
}

export function buildPda(source, validation) {
  let tokens;
  try {
    tokens = tokenizeHTML(source);
  } catch (error) {
    const at = location(source, error.offset);
    const initial = { type: 'initial', state: 'q0', explanation: 'The PDA starts in q0 with the bottom marker Z0.', stack: [] };
    const label = 'LEXICAL_ERROR, Z0 ; Z0';
    const transition = { id: `q0>q_error:${label}`, from: 'q0', to: 'q_error', label };
    return [initial,
      { type: 'error', state: 'q_error', from: 'q0', to: 'q_error', transition, offset: error.offset, endOffset: error.offset + 1, lexeme: source.slice(error.offset, error.offset + 1) || 'EOF', action: 'REJECT', explanation: `${error.message} (line ${at.line}, column ${at.column})`, stack: [] },
      { type: 'reject', state: 'q_error', offset: source.length, endOffset: source.length, lexeme: 'EOF', action: 'REJECT', explanation: 'Tokenization failed before parsing could continue.', stack: [] }];
  }

  const steps = [{ type: 'initial', state: 'q0', explanation: 'The PDA starts in q0 with the bottom marker Z0.', stack: [] }];
  const stack = [];
  let state = 'q0'; let doctypeSeen = false; let rejected = false;
  const errorOffset = validation.errors[0]
    ? source.split('\n').slice(0, validation.errors[0].line - 1).reduce((n, line) => n + line.length + 1, 0) + validation.errors[0].column - 1
    : Infinity;
  const stackTop = () => stack.at(-1)?.name || 'Z0';
  const inputSymbol = token => token.type === 'open' ? `OPEN(${token.name})`
    : token.type === 'close' ? `CLOSE(${token.name})`
      : token.type === 'text' ? (token.value.trim() ? 'TEXT' : 'WHITESPACE')
        : token.type.toUpperCase();

  const rejectAt = (token, input, message) => {
    const from = state; const to = 'q_error'; const label = `${input}, ${stackTop()} ; -`;
    const transition = { id: `${from}>${to}:${label}`, from, to, label };
    state = to;
    steps.push({ type: 'error', state, from, to, transition, offset: token.offset, endOffset: token.endOffset, lexeme: source.slice(token.offset, token.endOffset), action: 'REJECT', explanation: message, stack: [...stack] });
    rejected = true;
  };
  const consume = (token, symbol, action, replacement, nextStack, explanation) => {
    const from = state;
    const to = from === 'q0' && token.type === 'open' ? 'q1' : from;
    const label = `${symbol}, ${stackTop()} ; ${replacement}`;
    const transition = { id: `${from}>${to}:${label}`, from, to, label };
    stack.splice(0, stack.length, ...nextStack);
    state = to;
    steps.push({ type: 'token', state, from, to, transition, offset: token.offset, endOffset: token.endOffset, lexeme: source.slice(token.offset, token.endOffset), action, explanation, stack: [...stack] });
  };

  for (const token of tokens) {
    if (rejected) break;
    const symbol = inputSymbol(token);
    const validationErrorOnToken = !validation.valid && errorOffset >= token.offset && errorOffset < token.endOffset
      && !validation.errors[0].message.startsWith('Unclosed tag');
    if (validationErrorOnToken && !(token.type === 'close' && stack.at(-1)?.name === token.name)) {
      rejectAt(token, symbol, validation.errors[0].message);
      continue;
    }

    const top = stackTop();
    if (token.type === 'open' && VOID_TAGS.has(token.name)) {
      consume(token, symbol, 'NO CHANGE', top, stack, `<${token.name}> is void, so it is consumed without a stack push.`);
    } else if (token.type === 'open' && token.selfClosing) {
      rejectAt(token, symbol, `Self-closing syntax is not supported for <${token.name}>.`);
    } else if (token.type === 'open') {
      consume(token, symbol, `PUSH ${token.name}`, `${token.name} ${top}`, [...stack, { name: token.name, offset: token.offset }], `Push <${token.name}> above ${top} so a later closing tag can match it.`);
    } else if (token.type === 'close') {
      if (VOID_TAGS.has(token.name)) rejectAt(token, symbol, `Void element <${token.name}> cannot be closed.`);
      else if (!stack.length) rejectAt(token, symbol, `Unmatched </${token.name}>: the stack contains only Z0.`);
      else if (stack.at(-1).name !== token.name) rejectAt(token, symbol, `Mismatch: </${token.name}> cannot close <${stack.at(-1).name}> at the top of the stack.`);
      else consume(token, symbol, `POP ${token.name}`, '\u03bb', stack.slice(0, -1), `The top tag <${token.name}> matches, so pop it and expose ${stack.length > 1 ? stack.at(-2).name : 'Z0'}.`);
    } else if (token.type === 'doctype') {
      if (doctypeSeen) rejectAt(token, symbol, 'The doctype may appear only once.');
      else { doctypeSeen = true; consume(token, symbol, 'NO CHANGE', top, stack, 'A doctype is consumed without changing the tag stack.'); }
    } else if (token.type === 'text' && token.value.trim() && stack.length === 0) {
      rejectAt(token, symbol, 'Text appears outside an element while the tag stack contains only Z0.');
    } else if (token.type === 'text') {
      consume(token, symbol, 'NO CHANGE', top, stack, token.value.trim() ? 'Text is element content; the stack stays unchanged.' : 'Whitespace separates markup; the stack stays unchanged.');
    } else if (token.type === 'comment') {
      consume(token, symbol, 'NO CHANGE', top, stack, 'A comment is consumed without changing the tag stack.');
    }
  }

  if (!rejected && !validation.valid) rejectAt({ offset: source.length, endOffset: source.length }, 'PARSER_ERROR', validation.errors[0].message);
  if (!rejected && stack.length) rejectAt({ offset: source.length, endOffset: source.length }, 'EOF', `Unclosed <${stack.at(-1).name}> remains above Z0 at end of input.`);
  if (!rejected) {
    const from = state; const label = 'EOF, Z0 ; Z0';
    const transition = { id: `${from}>q2:${label}`, from, to: 'q2', label };
    steps.push({ type: 'accept', state: 'q2', from, to: 'q2', transition, offset: source.length, endOffset: source.length, lexeme: 'EOF', action: 'ACCEPT', explanation: 'All input is consumed and only Z0 remains, so the PDA accepts.', stack: [] });
  } else {
    steps.push({ type: 'reject', state: 'q_error', offset: source.length, endOffset: source.length, lexeme: 'EOF', action: 'REJECT', explanation: 'The input does not satisfy the supported HTML grammar.', stack: [...(steps.at(-1)?.stack || [])] });
  }
  return steps;
}
