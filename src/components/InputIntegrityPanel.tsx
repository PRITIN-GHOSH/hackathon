import { Cpu, ShieldCheck } from 'lucide-react';
import type { InputIntegrityRecord, OperationalMetrics } from '../shared/types.ts';
import { formatBytes, formatDurationSeconds } from '../utils/media.ts';

interface InputIntegrityPanelProps {
  integrityReport: InputIntegrityRecord[];
  metrics: OperationalMetrics;
}

function decisionTone(decision: InputIntegrityRecord['processingDecision']): string {
  switch (decision) {
    case 'included_in_fusion':
      return 'text-teal-800';
    case 'included_with_review_flag':
      return 'text-amber-800';
    case 'skipped_duplicate':
      return 'text-slate-600';
    case 'excluded_from_real_evidence':
    case 'rejected_pre_api':
      return 'text-red-700';
  }
}

export function InputIntegrityPanel({
  integrityReport,
  metrics,
}: InputIntegrityPanelProps) {
  return (
    <section
      id="input-integrity"
      aria-labelledby="integrity-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 pb-4 border-b border-slate-200">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <h2 id="integrity-heading" className="font-display text-lg font-bold text-slate-900">
              Universal Input Integrity Gate &amp; Operational Metrics
            </h2>
            <p className="text-xs text-slate-600">
              Four independent checks per input source. Missing EXIF metadata, AI-assisted drafting, or assistive speech never cause automatic rejection.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-slate-700 tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Cpu className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
            <span>API calls: {metrics.apiCallCount}</span>
          </span>
          <span>·</span>
          <span>Time: {metrics.processingTimeMs} ms</span>
          <span>·</span>
          <span>Duplicates skipped: {metrics.duplicateInputsSkipped}</span>
          {metrics.tokenUsage && (
            <>
              <span>·</span>
              <span>Tokens: {metrics.tokenUsage.totalTokens.toLocaleString()}</span>
            </>
          )}
        </div>
      </div>

      {/* Integrity Records Table */}
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 text-slate-600 uppercase font-mono">
              <th className="py-2 pr-3 font-semibold">Source</th>
              <th className="py-2 px-3 font-semibold">Technical Validity</th>
              <th className="py-2 px-3 font-semibold">Contextual Relevance</th>
              <th className="py-2 px-3 font-semibold">Provenance / Metadata</th>
              <th className="py-2 pl-3 font-semibold">Processing Decision</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {integrityReport.map((rec) => (
              <tr key={rec.sourceId} className="align-top">
                <td className="py-2.5 pr-3">
                  <div className="font-mono font-semibold text-slate-900">
                    {rec.sourceId} ({rec.modality})
                  </div>
                  <div className="text-slate-600 truncate max-w-[180px]">{rec.label}</div>
                  <div className="font-mono text-[11px] text-slate-500 tabular-nums">
                    {rec.sizeBytes ? formatBytes(rec.sizeBytes) : ''}
                    {rec.durationSeconds ? ` · ${formatDurationSeconds(rec.durationSeconds)}` : ''}
                    {rec.sha256 ? ` · sha256:${rec.sha256.slice(0, 8)}` : ''}
                  </div>
                </td>
                <td className="py-2.5 px-3 font-mono text-slate-800">
                  {rec.technicalValidity.replace(/_/g, ' ')}
                </td>
                <td className="py-2.5 px-3 font-mono text-slate-800">
                  {rec.contextualRelevance.replace(/_/g, ' ')}
                </td>
                <td className="py-2.5 px-3">
                  <div className="font-mono text-slate-800">
                    {rec.provenance.replace(/_/g, ' ')}
                  </div>
                  {rec.metadataSummary && (
                    <div className="text-slate-600 mt-0.5 max-w-xs">{rec.metadataSummary}</div>
                  )}
                </td>
                <td className={`py-2.5 pl-3 font-mono font-semibold ${decisionTone(rec.processingDecision)}`}>
                  <div>{rec.processingDecision.replace(/_/g, ' ')}</div>
                  {rec.notes.length > 0 && (
                    <div className="font-sans font-normal text-slate-600 mt-0.5 max-w-xs">
                      {rec.notes[rec.notes.length - 1]}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
