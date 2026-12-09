import { CheckCircle2, Info, ShieldCheck } from 'lucide-react';
import type { VerificationReport } from '../shared/types.ts';

interface VerificationPanelProps {
  verification: VerificationReport;
}

export function VerificationPanel({ verification }: VerificationPanelProps) {
  const { counts } = verification;

  return (
    <section
      id="verification"
      aria-labelledby="verification-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-slate-900">
            <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            <h2 id="verification-heading" className="font-display text-xl font-bold">
              6-Stage Multimodal Verification Pipeline
            </h2>
          </div>
          <p className="text-sm text-slate-600">
            Clearly distinguishes source-matched evidence, AI observations, AI inferences, human confirmations, items needing confirmation, and unsupported claims.
          </p>
        </div>

        <span className="font-mono text-xs font-semibold text-teal-800 sm:shrink-0">
          Real-world status: Unconfirmed by software
        </span>
      </div>

      {/* Verification Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-7 gap-3">
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-600">Source Matched</div>
          <div className="font-mono text-xl font-bold text-teal-800 mt-1 tabular-nums">
            {counts.evidenceMatched}
          </div>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-600">User Reviewed</div>
          <div className="font-mono text-xl font-bold text-slate-900 mt-1 tabular-nums">
            {counts.userConfirmed}
          </div>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-600">AI Observation</div>
          <div className="font-mono text-xl font-bold text-sky-800 mt-1 tabular-nums">
            {counts.aiObservation}
          </div>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-600">AI Inference</div>
          <div className="font-mono text-xl font-bold text-amber-800 mt-1 tabular-nums">
            {counts.aiInference}
          </div>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-600">Uncertain</div>
          <div className="font-mono text-xl font-bold text-amber-900 mt-1 tabular-nums">
            {counts.interpretationUncertain}
          </div>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-600">Needs Confirm</div>
          <div className="font-mono text-xl font-bold text-amber-900 mt-1 tabular-nums">
            {counts.needsConfirmation}
          </div>
        </div>
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-600">Rejected / Removed</div>
          <div className="font-mono text-xl font-bold text-slate-700 mt-1 tabular-nums">
            {counts.rejectedUnsupported}
          </div>
        </div>
      </div>

      {/* Pipeline Stages */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
        {verification.stagesCompleted.map((stage, idx) => (
          <div
            key={idx}
            className="flex items-center gap-2 text-slate-800 py-1.5 border-b border-slate-100"
          >
            <CheckCircle2 className="w-4 h-4 text-teal-700 shrink-0" aria-hidden="true" />
            <span className="font-medium">{stage}</span>
          </div>
        ))}
      </div>

      {/* Safety & Real-world Limits */}
      <div className="bg-[#0B172B] text-slate-100 rounded-lg p-4 space-y-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-teal-300">
          <Info className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Verification Scope &amp; Safety Guarantees</span>
        </div>
        <p className="text-xs text-slate-200">{verification.realWorldStatusNote}</p>
        <ul className="space-y-1 text-xs text-slate-300 pt-1">
          {verification.safetyBoundaries.map((b, i) => (
            <li key={i}>· {b}</li>
          ))}
        </ul>
      </div>
    </section>
  );
}
