/** A deliberately small, deterministic HTML-like grammar for classroom demos.
 * Tags must be explicitly nested; quoted/unquoted attributes are accepted.
 * Implied browser tags, scripts, raw-text elements, and error recovery are not.
 */
export const VOID_TAGS = new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));

class SyntaxIssue extends Error {
  constructor(message, offset, suggestion) { super(message); this.offset = offset; this.suggestion = suggestion; }
}

function position(source, offset) {
  const before = source.slice(0, offset);
  const line = before.split('\n').length;
  return { line, column: before.length - before.lastIndexOf('\n') };
}

function fail(source, message, offset, suggestion) {
  const where = position(source, offset);
  throw new SyntaxIssue(message, offset, suggestion);
}

/** Tokenize tags, comments, declarations and text without relying on DOM parsing. */
export function tokenizeHTML(source) {
  const tokens = [];
  let i = 0;
  while (i < source.length) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      if (end < 0) fail(source, 'Unclosed comment.', i, 'Add --> to close this comment.');
      tokens.push({ type: 'comment', value: source.slice(i + 4, end), offset: i, endOffset: end + 3 }); i = end + 3; continue;
    }
    if (source[i] !== '<') {
      const start = i;
      while (i < source.length && source[i] !== '<') i++;
      tokens.push({ type: 'text', value: source.slice(start, i), offset: start, endOffset: i }); continue;
    }
    const start = i;
    if (/^<!doctype\b/i.test(source.slice(i))) {
      const end = source.indexOf('>', i + 2);
      if (end < 0) fail(source, 'Malformed doctype declaration.', start, 'Close the doctype with >.');
      const raw = source.slice(i + 2, end).trim();
      if (!/^doctype\s+html$/i.test(raw)) fail(source, 'Only <!doctype html> is supported.', start, 'Use <!doctype html> or remove this declaration.');
      tokens.push({ type: 'doctype', offset: start, endOffset: end + 1 }); i = end + 1; continue;
    }
    if (source.startsWith('</', i)) {
      i += 2; const nameStart = i;
      while (i < source.length && /[A-Za-z0-9:-]/.test(source[i])) i++;
      if (nameStart === i) fail(source, 'Malformed closing tag: expected a tag name after </.', start, 'Write a closing tag such as </div>.');
      const name = source.slice(nameStart, i).toLowerCase();
      while (/\s/.test(source[i] || '')) i++;
      if (source[i] !== '>') fail(source, `Malformed closing tag for <${name}>.`, start, 'A closing tag may only contain its name and >.');
      i++; tokens.push({ type: 'close', name, offset: start, endOffset: i }); continue;
    }
    i++;
    const nameStart = i;
    while (i < source.length && /[A-Za-z0-9:-]/.test(source[i])) i++;
    if (nameStart === i || !/[A-Za-z]/.test(source[nameStart] || ''))
      fail(source, 'Malformed opening tag: expected a tag name after <.', start, 'Write an opening tag such as <section>.');
    const name = source.slice(nameStart, i).toLowerCase();
    const attrs = []; const seen = new Set(); let selfClosing = false;
    while (i < source.length) {
      while (/\s/.test(source[i] || '')) i++;
      if (source.startsWith('/>', i)) { selfClosing = true; i += 2; break; }
      if (source[i] === '>') { i++; break; }
      if (i >= source.length) fail(source, `Unclosed opening tag <${name}>.`, start, 'Add > to finish the opening tag.');
      const attrOffset = i, attrStart = i;
      while (i < source.length && !/[\s=/>]/.test(source[i])) i++;
      if (i === attrStart) fail(source, `Malformed attribute in <${name}>.`, i, 'Check for an attribute name followed by = and a value.');
      const attrName = source.slice(attrStart, i);
      if (!/^[A-Za-z_:][A-Za-z0-9_.:-]*$/.test(attrName)) fail(source, `Invalid attribute name "${attrName}".`, attrOffset, 'Use letters, digits, hyphens, underscores, or colons in attribute names.');
      const normalized = attrName.toLowerCase();
      if (seen.has(normalized)) fail(source, `Duplicate attribute "${attrName}" on <${name}>.`, attrOffset, 'Keep only one occurrence of each attribute.');
      seen.add(normalized);
      while (/\s/.test(source[i] || '')) i++;
      let value = null;
      if (source[i] === '=') {
        i++; while (/\s/.test(source[i] || '')) i++;
        const quote = source[i];
        if (quote === '"' || quote === "'") {
          i++; const valueStart = i;
          while (i < source.length && source[i] !== quote) i++;
          if (i >= source.length) fail(source, `Unclosed quoted value for attribute "${attrName}".`, attrOffset, `Add a matching ${quote} quote.`);
          value = source.slice(valueStart, i); i++;
        } else {
          const valueStart = i;
          while (i < source.length && !/[\s>]/.test(source[i]) && !source.startsWith('/>', i)) i++;
          if (valueStart === i) fail(source, `Missing value for attribute "${attrName}".`, attrOffset, 'Add a value after =, for example name="value".');
          value = source.slice(valueStart, i);
          if (/["'<=`]/.test(value)) fail(source, `Malformed unquoted value for attribute "${attrName}".`, valueStart, 'Wrap values containing spaces or special characters in quotes.');
        }
      }
      attrs.push({ type: 'attribute', name: attrName, value, offset: attrOffset, endOffset: i, children: [] });
    }
    if (i > source.length || source[i - 1] !== '>') fail(source, `Unclosed opening tag <${name}>.`, start, 'Add > to finish the opening tag.');
    tokens.push({ type: 'open', name, attrs, selfClosing, offset: start, endOffset: i });
  }
  return tokens;
}

export function validateHTML(source) {
  if (!source.trim()) return { valid: false, errors: [{ line: 1, column: 1, message: 'The editor is empty.', suggestion: 'Enter an HTML snippet, or choose a sample to get started.' }], tree: null };
  try {
    const tokens = tokenizeHTML(source);
    const root = { type: 'document', name: 'Document', children: [] };
    const stack = [root]; let sawDoctype = false;
    for (const token of tokens) {
      const parent = stack[stack.length - 1];
      if (token.type === 'doctype') {
        if (sawDoctype || parent !== root) fail(source, 'The doctype may only appear once at the document level.', token.offset, 'Move <!doctype html> to the beginning of the document.');
        sawDoctype = true; root.children.push({ type: 'doctype', name: 'DOCTYPE html', children: [], offset: token.offset }); continue;
      }
      if (token.type === 'text') {
        if (parent === root && token.value.trim()) fail(source, 'Text content cannot appear outside the document element.', token.offset, 'Place text inside an element such as <p>.');
        if (token.value) parent.children.push({ type: 'text', value: token.value, children: [], offset: token.offset }); continue;
      }
      if (token.type === 'comment') { parent.children.push({ type: 'comment', value: token.value, children: [], offset: token.offset }); continue; }
      if (token.type === 'close') {
        if (VOID_TAGS.has(token.name)) fail(source, `Void element <${token.name}> cannot have a closing tag.`, token.offset, `Remove </${token.name}>; void elements do not need a closing tag.`);
        if (parent === root) fail(source, `Unmatched closing tag </${token.name}>.`, token.offset, `Add a matching <${token.name}> opening tag or remove this closing tag.`);
        if (parent.name !== token.name) fail(source, `Incorrect nesting: </${token.name}> appears while <${parent.name}> is still open.`, token.offset, `Close <${parent.name}> before closing <${token.name}>.`);
        stack.pop(); continue;
      }
      const element = { type: 'element', name: token.name, attrs: token.attrs, children: [], offset: token.offset };
      parent.children.push(element);
      if (VOID_TAGS.has(token.name) && token.selfClosing) { /* Both <br> and <br/> are valid void elements. */ }
      else if (VOID_TAGS.has(token.name)) { /* HTML void elements are complete at the opening tag. */ }
      else if (token.selfClosing) fail(source, `Self-closing syntax is not supported for non-void element <${token.name}>.`, token.offset, `Write <${token.name}>...</${token.name}> instead.`);
      else stack.push(element);
    }
    if (stack.length > 1) {
      const unclosed = stack[stack.length - 1];
      fail(source, `Unclosed tag <${unclosed.name}>.`, unclosed.offset, `Add </${unclosed.name}> to close this element.`);
    }
    return { valid: true, errors: [], tree: root };
  } catch (error) {
    if (!(error instanceof SyntaxIssue)) throw error;
    const where = position(source, error.offset);
    return { valid: false, tree: null, errors: [{ ...where, message: error.message, suggestion: error.suggestion }] };
  }
}
