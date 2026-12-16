import { ArrowLeft, Braces, Play, ShieldCheck } from 'lucide-react';
import Simulation from './Simulation.jsx';

export default function PdaPage({ source, validation, hasRun, onBack }) {
  return <main className="main-content pda-page">
    <div className="page-heading">
      <div><div className="eyebrow"><ShieldCheck size={12} /> THEORY OF COMPUTATION · PDA</div><h1>HTML tag nesting <span>state machine</span></h1><p className="page-subtitle">Step through the transitions that validate this submitted HTML.</p></div>
      <button className="back-workspace-button" onClick={onBack}><ArrowLeft size={14} />Back to workspace</button>
    </div>
    {!hasRun ? <section className="pda-page-empty"><div className="pda-page-empty-icon"><Braces size={21} /></div><h2>Submit HTML to start the PDA</h2><p>Go to the workspace, enter or choose an example, then select Validate HTML. The submitted input will appear here.</p><button className="validate-button" onClick={onBack}><Play size={13} fill="currentColor" /> Open HTML editor</button></section> : <>
      <div className="pda-page-source"><div><span className="pda-page-source-label">SUBMITTED HTML</span><span className={`pda-page-result ${validation.valid ? 'source-valid' : 'source-invalid'}`}>{validation.valid ? 'Accepted by validator' : 'Rejected by validator'}</span></div><pre>{source || '(empty input)'}</pre></div>
      <div className="pda-page-simulation"><Simulation source={source} validation={validation} pdaOnly /></div>
    </>}
    <footer className="page-footer"><span><span className="footer-mark">λ</span> Runtime stack behavior for the submitted source</span><span>GENERALIZED PDA-STYLE VALIDATOR</span></footer>
  </main>;
}
