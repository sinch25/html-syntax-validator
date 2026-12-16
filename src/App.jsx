import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Code2,
  Copy,
  FileCode2,
  FolderTree,
  Info,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { validateHTML } from "./parser.js";
import DerivationTree from "./DerivationTree.jsx";
import Simulation from "./Simulation.jsx";
import PdaPage from "./PdaPage.jsx";

const samples = {
  "Basic page":
    '<!doctype html>\n<html lang="en">\n  <head>\n    <title>My first page</title>\n  </head>\n  <body>\n    <h1>Hello, world!</h1>\n    <p>A small, valid HTML document.</p>\n  </body>\n</html>',
  "Nested elements":
    '<main class="content">\n  <section id="intro">\n    <h1>Explore the web</h1>\n    <p>Markup gives content <strong>structure</strong>.</p>\n    <a href="https://example.com" target="_blank">Learn more</a>\n  </section>\n  <img src="mountains.jpg" alt="A mountain landscape">\n</main>',
  "List & image":
    '<article>\n  <h2>Today\'s checklist</h2>\n  <ul>\n    <li>Read the assignment</li>\n    <li>Write the parser</li>\n    <li>Check the output</li>\n  </ul>\n  <img src="checklist.png" alt="Checklist illustration" />\n</article>',
};

function highlightLine(line) {
  const parts = [];
  let cursor = 0;
  const re =
    /<!--[\s\S]*?-->|<\/?[A-Za-z][^>]*>|&(?:#\d+|#x[\da-fA-F]+|[A-Za-z][\w]+);/g;
  let match;
  while ((match = re.exec(line))) {
    if (match.index > cursor)
      parts.push(
        <span key={`t${cursor}`}>{line.slice(cursor, match.index)}</span>,
      );
    const value = match[0];
    if (value.startsWith("<!--"))
      parts.push(
        <span className="syntax-comment" key={match.index}>
          {value}
        </span>,
      );
    else if (value.startsWith("&"))
      parts.push(
        <span className="syntax-entity" key={match.index}>
          {value}
        </span>,
      );
    else {
      const segs = [];
      let pos = 0;
      const name = /^<\/?([\w:-]+)/.exec(value);
      if (name) {
        segs.push(
          <span className="syntax-punctuation" key="p">
            {value.slice(0, name[0].length - name[1].length)}
          </span>,
          <span className="syntax-tag" key="n">
            {name[1]}
          </span>,
        );
        pos = name[0].length;
      }
      const attrs = /([\w:-]+)(\s*=\s*)("[^"]*"|'[^']*'|[^\s>]+)/g;
      attrs.lastIndex = pos;
      let a;
      while ((a = attrs.exec(value))) {
        if (a.index > pos)
          segs.push(
            <span className="syntax-punctuation" key={`pun${pos}`}>
              {value.slice(pos, a.index)}
            </span>,
          );
        segs.push(
          <span className="syntax-attr" key={`a${a.index}`}>
            {a[1]}
          </span>,
          <span className="syntax-punctuation" key={`eq${a.index}`}>
            {a[2]}
          </span>,
          <span className="syntax-string" key={`v${a.index}`}>
            {a[3]}
          </span>,
        );
        pos = attrs.lastIndex;
      }
      if (pos < value.length)
        segs.push(
          <span className="syntax-punctuation" key="end">
            {value.slice(pos)}
          </span>,
        );
      parts.push(<span key={match.index}>{segs}</span>);
    }
    cursor = re.lastIndex;
  }
  if (cursor < line.length)
    parts.push(<span key={`tail${cursor}`}>{line.slice(cursor)}</span>);
  return parts.length ? parts : " ";
}

function Editor({ value, onChange, errorLine }) {
  const textarea = useRef(null);
  const pre = useRef(null);
  const lines = value.split("\n");
  const sync = (event) => {
    if (pre.current) {
      pre.current.scrollTop = event.target.scrollTop;
      pre.current.scrollLeft = event.target.scrollLeft;
    }
  };
  return (
    <div className="editor-shell">
      <div className="line-gutter" aria-hidden="true">
        {lines.map((_, i) => (
          <div
            className={`line-number ${errorLine === i + 1 ? "line-error" : ""}`}
            key={i}
          >
            {errorLine === i + 1 ? <span className="error-dot" /> : null}
            {String(i + 1).padStart(2, "0")}
          </div>
        ))}
      </div>
      <div className="code-wrap">
        <pre className="highlight-layer" ref={pre} aria-hidden="true">
          {lines.map((line, i) => (
            <div className="code-line" key={i}>
              {highlightLine(line)}
            </div>
          ))}
        </pre>
        <textarea
          ref={textarea}
          className="code-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onScroll={sync}
          spellCheck="false"
          autoCapitalize="off"
          autoComplete="off"
          autoCorrect="off"
          aria-label="HTML code editor"
        />
      </div>
    </div>
  );
}

function TreeNode({ node, depth = 0, initiallyOpen = true }) {
  const [open, setOpen] = useState(initiallyOpen);
  const canExpand =
    (node.children?.length || 0) + (node.attrs?.length || 0) > 0;
  const label =
    node.type === "text"
      ? node.value.replace(/\s+/g, " ").trim()
      : node.type === "comment"
        ? `<!-- ${node.value.trim()} -->`
        : node.name;
  const icons = {
    document: "document",
    doctype: "doctype",
    element: "element",
    attribute: "attribute",
    text: "text",
    comment: "comment",
  };
  return (
    <div className="tree-branch" style={{ "--depth": depth }}>
      <div className={`tree-row node-${node.type}`}>
        <button
          className={`tree-toggle ${canExpand ? "" : "toggle-hidden"}`}
          onClick={() => setOpen(!open)}
          aria-label={open ? "Collapse node" : "Expand node"}
        >
          {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>
        <span className={`node-badge badge-${node.type}`}>
          {icons[node.type]}
        </span>
        <span className="tree-label" title={label}>
          {label}
        </span>
        {node.type === "attribute" && node.value !== null && (
          <span className="tree-value">{`="${node.value}"`}</span>
        )}
        {canExpand && (
          <span className="child-count">
            {(node.children?.length || 0) + (node.attrs?.length || 0)}
          </span>
        )}
      </div>
      {canExpand && open && (
        <div className="tree-children">
          {node.attrs?.map((attr, i) => (
            <TreeNode
              node={attr}
              depth={depth + 1}
              initiallyOpen
              key={`a${i}`}
            />
          ))}
          {node.children?.map((child, i) => (
            <TreeNode
              node={child}
              depth={depth + 1}
              initiallyOpen={depth < 2}
              key={i}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function Results({
  result,
  activeTab,
  setActiveTab,
  hasRun,
  onValidate,
  treeKey,
  source,
}) {
  return (
    <section className="right-column">
      <div className="panel result-panel">
        <div className="panel-heading result-heading">
          <div>
            <h2>Output</h2>
            <p>Validation feedback and parse structure</p>
          </div>
          {hasRun && (
            <span
              className={`status-pill ${result.valid ? "status-valid" : "status-invalid"}`}
            >
              <span className="status-dot" />
              {result.valid ? "Valid HTML" : "Invalid HTML"}
            </span>
          )}
        </div>
        <div className="tabs" role="tablist">
          <button
            onClick={() => setActiveTab("validation")}
            className={`tab ${activeTab === "validation" ? "tab-active" : ""}`}
          >
            <ShieldCheck size={14} />
            Validation results
            {hasRun && !result.valid && (
              <span className="tab-count">{result.errors.length}</span>
            )}
          </button>
          <button
            onClick={() => setActiveTab("tree")}
            className={`tab ${activeTab === "tree" ? "tab-active" : ""}`}
          >
            <FolderTree size={14} />
            Parse tree
          </button>
          <button
            onClick={() => setActiveTab("derivation")}
            className={`tab ${activeTab === "derivation" ? "tab-active" : ""}`}
          >
            <FolderTree size={14} />
            Derivation tree
          </button>
          <button
            onClick={() => setActiveTab("simulation")}
            className={`tab ${activeTab === "simulation" ? "tab-active" : ""}`}
          >
            <Play size={13} />
            Parsing simulation
          </button>
        </div>
        <div className="output-body">
          {activeTab === "validation" && !hasRun && (
            <div className="empty-state">
              <div className="empty-icon">
                <Play size={18} />
              </div>
              <h3>Ready to validate</h3>
              <p>
                Run the parser to check your markup and generate a structural
                analysis.
              </p>
              <button className="text-action" onClick={onValidate}>
                Validate HTML <span>→</span>
              </button>
            </div>
          )}
          {activeTab === "validation" && hasRun && result.valid && (
            <div className="success-state">
              <div className="success-icon">
                <Check size={18} />
              </div>
              <div>
                <h3>Structure looks good</h3>
                <p>
                  All tags are properly nested and every attribute follows the
                  supported syntax.
                </p>
                <div className="success-meta">
                  <span>
                    <Check size={12} /> Tag balance verified
                  </span>
                  <span>
                    <Check size={12} /> Parse tree generated
                  </span>
                </div>
              </div>
            </div>
          )}
          {activeTab === "validation" && hasRun && !result.valid && (
            <div className="errors-list">
              {result.errors.map((error, i) => (
                <div className="error-card" key={i}>
                  <div className="error-marker">
                    <AlertCircle size={16} />
                  </div>
                  <div className="error-detail">
                    <div className="error-title">{error.message}</div>
                    <div className="error-location">
                      Line {error.line}, column {error.column}
                    </div>
                    <div className="error-suggestion">
                      <span>Suggestion</span>
                      {error.suggestion}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {activeTab === "tree" && hasRun && result.valid && (
            <div className="tree-container" key={treeKey}>
              <div className="tree-legend">
                <span>
                  <i className="legend-dot element-dot" />
                  Element
                </span>
                <span>
                  <i className="legend-dot attr-dot" />
                  Attribute
                </span>
                <span>
                  <i className="legend-dot text-dot" />
                  Text
                </span>
              </div>
              <div className="tree-root">
                <TreeNode node={result.tree} />
              </div>
            </div>
          )}
          {activeTab === "tree" && (!hasRun || !result.valid) && (
            <div className="empty-state">
              <div className="empty-icon muted-icon">
                <FolderTree size={18} />
              </div>
              <h3>{hasRun ? "Tree unavailable" : "No parse tree yet"}</h3>
              <p>
                {hasRun
                  ? "A tree is generated only when the full structure passes validation."
                  : "Validate a correct HTML snippet to explore its parse tree."}
              </p>
            </div>
          )}
          {activeTab === "derivation" && hasRun && result.valid && (
            <DerivationTree tree={result.tree} treeKey={treeKey} />
          )}
          {activeTab === "derivation" && (!hasRun || !result.valid) && (
            <div className="empty-state">
              <div className="empty-icon muted-icon">
                <FolderTree size={18} />
              </div>
              <h3>Derivation tree unavailable</h3>
              <p>
                Submit valid HTML to generate a top-down tree from the parser
                output.
              </p>
            </div>
          )}
          {activeTab === "simulation" && hasRun && (
            <Simulation source={source} validation={result} />
          )}
          {activeTab === "simulation" && !hasRun && (
            <div className="empty-state">
              <div className="empty-icon muted-icon">
                <Play size={18} />
              </div>
              <h3>Simulation is ready</h3>
              <p>
                Validate the current editor content to inspect its token stream
                and PDA stack steps.
              </p>
              <button className="text-action" onClick={onValidate}>
                Validate and simulate <span>→</span>
              </button>
            </div>
          )}
        </div>
        <div className="panel-foot">
          <div className="foot-indicator">
            <span
              className={`mini-status ${hasRun ? (result.valid ? "mini-valid" : "mini-invalid") : ""}`}
            />
            {!hasRun
              ? "Awaiting input"
              : result.valid
                ? "Parsing complete"
                : "Parsing stopped at first error"}
          </div>
          <span>
            Client-side processing <span className="local-lock">◆</span>
          </span>
        </div>
      </div>
      <div className="grammar-note">
        <Info size={14} />
        <div>
          <strong>Supported syntax</strong>
          <span>
            Explicitly nested tags, comments, a single HTML doctype, quoted or
            unquoted attributes, and standard void elements. Implied browser
            tags and script/style raw text are outside this grammar.
          </span>
        </div>
      </div>
    </section>
  );
}

export default function App() {
  const [activePage, setActivePage] = useState("workspace");
  const [code, setCode] = useState(samples["Basic page"]);
  const [submittedSource, setSubmittedSource] = useState("");
  const [result, setResult] = useState({
    valid: false,
    errors: [],
    tree: null,
  });
  const [hasRun, setHasRun] = useState(false);
  const [activeTab, setActiveTab] = useState("validation");
  const [sample, setSample] = useState("Basic page");
  const [copied, setCopied] = useState(false);
  const [treeKey, setTreeKey] = useState(0);
  const lineCount = useMemo(() => code.split("\n").length, [code]);
  const runValidation = () => {
    setSubmittedSource(code);
    const next = validateHTML(code);
    setResult(next);
    setHasRun(true);
    setActiveTab(next.valid ? "tree" : "validation");
    setTreeKey((k) => k + 1);
  };
  useEffect(() => {
    const handleKey = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
        event.preventDefault();
        runValidation();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  });
  const clear = () => {
    setCode("");
    setSample("");
    setHasRun(false);
    setResult({ valid: false, errors: [], tree: null });
    setActiveTab("validation");
  };
  const chooseSample = (e) => {
    const name = e.target.value;
    setSample(name);
    if (samples[name]) {
      setCode(samples[name]);
      setHasRun(false);
      setActiveTab("validation");
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  const errorLine = hasRun && !result.valid ? result.errors[0]?.line : null;
  const navigateTo = (page) => {
    setActivePage(page);
    window.history.pushState(null, "", page === "pda" ? "#pda-machine" : "#workspace");
  };
  useEffect(() => {
    const syncPage = () => setActivePage(window.location.hash === "#pda-machine" ? "pda" : "workspace");
    window.addEventListener("popstate", syncPage);
    syncPage();
    return () => window.removeEventListener("popstate", syncPage);
  }, []);
  return (
    <div className="app-shell">
      <header className="topbar app-topbar">
        <a className="brand" href="#workspace" onClick={(event) => { event.preventDefault(); navigateTo("workspace"); }} aria-label="Return to workspace"><div className="brand-mark"><Code2 size={18} /></div><div className="brand-copy"><span className="brand-name">syntax<span>lab</span></span><span className="brand-context">THEORY OF COMPUTATION</span></div></a>
        <nav className="app-page-nav" aria-label="Application pages"><button className={activePage === "workspace" ? "page-nav-active" : ""} onClick={() => navigateTo("workspace")}>HTML workspace</button><button className={activePage === "pda" ? "page-nav-active" : ""} onClick={() => navigateTo("pda")}>PDA state machine</button></nav>
      </header>
      {activePage === "pda" ? (
        <PdaPage source={submittedSource} validation={result} hasRun={hasRun} onBack={() => navigateTo("workspace")} />
      ) : (
      <main id="top" className="main-content">
        <div className="page-heading">
          <div>
            <h1>
              HTML syntax validator <span>&amp;</span> parse tree generator
            </h1>
            <p className="page-subtitle">
              Explore how a pushdown automaton reads and validates markup
              structure.
            </p>
          </div>
          <div className="grammar-chip">
            <span className="grammar-dot" />
            DETERMINISTIC GRAMMAR
          </div>
        </div>
        <div className="workspace">
          <section className="panel editor-panel">
            <div className="panel-heading editor-heading">
              <div className="editor-title">
                <div className="file-icon">
                  <FileCode2 size={16} />
                </div>
                <div>
                  <h2>HTML editor</h2>
                  <p>
                    <span className="live-dot" /> Unsaved snippet
                  </p>
                </div>
              </div>
              <div className="editor-actions">
                <label className="sample-select">
                  <span>Examples</span>
                  <select
                    value={sample}
                    onChange={chooseSample}
                    aria-label="Load sample HTML"
                  >
                    <option value="" disabled>
                      Choose a sample
                    </option>
                    {Object.keys(samples).map((name) => (
                      <option key={name}>{name}</option>
                    ))}
                  </select>
                  <ChevronDown size={13} />
                </label>
                <button
                  className="icon-button"
                  onClick={copy}
                  title="Copy code"
                  aria-label="Copy code"
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                </button>
                <button
                  className="icon-button"
                  onClick={clear}
                  title="Clear editor"
                  aria-label="Clear editor"
                >
                  <RotateCcw size={15} />
                </button>
              </div>
            </div>
            <div className="editor-toolbar">
              <div className="file-tab">
                <span className="html-mark">&lt;/&gt;</span> index.html{" "}
                <span className="tab-unsaved" />
              </div>
              <div className="editor-meta">
                HTML <span>·</span> {lineCount} lines <span>·</span> UTF-8
              </div>
            </div>
            <Editor
              value={code}
              onChange={(v) => {
                setCode(v);
                if (hasRun) setHasRun(false);
              }}
              errorLine={hasRun ? errorLine : null}
            />
            <div className="editor-footer">
              <span>
                <span className="keyboard-key">⌘</span>{" "}
                <span className="keyboard-key">↵</span> to validate
              </span>
              <span>UTF-8</span>
            </div>
            <div className="editor-bottom">
              <div className="stack-hint">
                <span className="stack-icon">▤</span>
                <span>Stack-based parsing</span>
                <span className="hint-separator">·</span>
                <span>First error reporting</span>
              </div>
              <button className="validate-button" onClick={runValidation}>
                <Play size={14} fill="currentColor" /> Validate HTML{" "}
                <span className="button-shortcut">⌘ ↵</span>
              </button>
            </div>
          </section>
          <Results
            result={result}
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            hasRun={hasRun}
            onValidate={runValidation}
            treeKey={treeKey}
            source={code}
          />
        </div>
        <footer className="page-footer">
          <span>
            <span className="footer-mark">λ</span> A visual companion to formal
            language theory
          </span>
          <span>
            GRAMMAR CLASS <b>G</b> <span className="footer-separator">·</span>{" "}
            Pushdown Automaton
          </span>
        </footer>
      </main>
      )}
    </div>
  );
}
