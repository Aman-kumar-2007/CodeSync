import React from 'react';
import './CodeSyncLoader.css';
export default function CodeSyncLoader({label='Loading CodeSync', compact=false}) {
  return <div className={`cs-brand-loader${compact?' cs-brand-loader--compact':''}`} role="status" aria-live="polite">
    <div className="cs-brand-loader-mark"><img src="/codesync-logo.png" alt="" /></div>
    <strong>CodeSync</strong><span>{label}</span>
  </div>;
}
