import {
  AlertOctagon,
  Check,
  HelpCircle,
  MessageSquareQuote,
  ShieldAlert,
  X,
} from 'lucide-react';
import type {
  HumanReviewMap,
  MultimodalGeminiExtraction,
  VerificationReport,
} from '../shared/types.ts';

interface ComparisonCardsProps {
  extraction: MultimodalGeminiExtraction;
  verification: VerificationReport;
  reviewMap: HumanReviewMap;
  onReviewContradiction: (
    contradictionId: string,
    status: 'confirmed' | 'rejected' | 'unknown' | 'pending',
  ) => void;
}

export function ComparisonCards({
  extraction,
  verification,
  reviewMap,
  onReviewContradiction,
}: ComparisonCardsProps) {
  const { expressedReassurance, explicitRequestsForAssistance, reassuranceRiskGap } = extraction;
  const activeGap = reassuranceRiskGap.gapDetected;

  return (
    <section id="comparison" aria-labelledby="comparison-heading" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h2 id="comparison-heading" className="font-display text-xl font-bold text-slate-900">
            Reassurance–Risk Gap &amp; Reality Comparison
          </h2>
          <p className="text-sm text-slate-600">
            Compares expressed reassurance across text, voice, and screenshots against verified physical circumstances; emergencies are still analyzed when reassurance is absent.
          </p>
        </div>
        <div className="font-mono text-xs text-slate-700">
          Gap Level: <span className="font-semibold uppercase">{reassuranceRiskGap.gapLevel}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Left: Expressed Reassurance & Help Requests */}
        <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2 text-teal-800 font-semibold text-sm">
              <MessageSquareQuote className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Expressed Reassurance &amp; Explicit Requests</span>
            </div>
            <span className="text-xs font-mono font-semibold text-teal-800">
              {expressedReassurance.present ? 'Reassurance present' : 'No reassurance expressed'}
            </span>
          </div>

          <div className="space-y-3 text-sm text-slate-800">
            {expressedReassurance.present ? (
              <p>{expressedReassurance.summary}</p>
            ) : (
              <p className="text-slate-600">
                No minimizing or reassuring statement was detected. Ordinary contextual emergency analysis continues normally.
              </p>
            )}

            {verification.verifiedReassuranceEvidence.length > 0 && (
              <ul className="divide-y divide-slate-200 border-t border-slate-200">
                {verification.verifiedReassuranceEvidence.map((ev, idx) => (
                  <li key={idx} className="py-2.5 flex flex-wrap items-start justify-between gap-2">
                    <span className="italic min-w-0 break-words">"{ev.excerptOrObservation}"</span>
                    <span className="font-mono text-xs text-teal-800 shrink-0">
                      {ev.sourceId} ·{' '}
                      {ev.verificationState === 'rejected_unsupported'
                        ? 'unsupported'
                        : ev.verificationState.replace(/_/g, ' ')}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            {explicitRequestsForAssistance.present && (
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <div className="text-xs font-semibold text-sky-900">
                  Explicit Request for Assistance
                </div>
                <p>{explicitRequestsForAssistance.summary}</p>
                {verification.verifiedAssistanceEvidence.map((ev, idx) => (
                  <div key={idx} className="text-xs text-slate-700 italic">
                    "{ev.excerptOrObservation}" ({ev.sourceId})
                  </div>
                ))}
              </div>
            )}
          </div>
        </article>

        {/* Right: Reassurance-Risk Gap Reality */}
        <article className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Observed Circumstances &amp; Gap Assessment</span>
            </div>
            <span
              className={`text-xs font-mono font-semibold ${
                activeGap ? 'text-red-700' : 'text-slate-700'
              }`}
            >
              {activeGap ? 'Gap Detected' : 'No Reassurance Gap'}
            </span>
          </div>

          <div className="space-y-3 text-sm text-slate-800 leading-relaxed">
            <div>
              <span className="font-semibold text-slate-900">Reported Reality: </span>
              {reassuranceRiskGap.realitySummary}
            </div>
            <div className="pt-2 border-t border-slate-200">
              <span className="font-semibold text-slate-900">Gap Analysis: </span>
              {reassuranceRiskGap.explanation}
            </div>
          </div>
        </article>
      </div>

      {/* Contradictions with Human Review */}
      {verification.verifiedContradictions.length > 0 && (
        <div
          className={`rounded-xl border p-5 sm:p-6 space-y-4 ${
            verification.effectiveAttentionCategory === 'Urgent attention suggested'
              ? 'bg-red-50 border-red-200 text-red-950'
              : 'bg-amber-50 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-center gap-2.5 font-display font-bold text-base">
            <AlertOctagon className="w-5 h-5 text-red-700 shrink-0" aria-hidden="true" />
            <span>Detected Contradictions Across Expressions &amp; Evidence</span>
          </div>

          <div className="divide-y divide-black/10">
            {verification.verifiedContradictions.map((c) => {
              const status = reviewMap[c.id]?.status ?? c.humanReviewStatus;
              return (
                <div key={c.id} className="py-3.5 first:pt-0 last:pb-0 space-y-2 text-sm text-slate-900">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold min-w-0 break-words">{c.description}</span>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-slate-700 uppercase">
                        {status === 'pending' ? (c.verified ? 'Source matched' : 'Partial match') : status}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewContradiction(c.id, status === 'confirmed' ? 'pending' : 'confirmed')
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                          status === 'confirmed'
                            ? 'bg-teal-700 text-white border-teal-800'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <Check className="w-3 h-3" aria-hidden="true" />
                        <span>{status === 'confirmed' ? 'Confirmed' : 'Confirm'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewContradiction(c.id, status === 'unknown' ? 'pending' : 'unknown')
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                          status === 'unknown'
                            ? 'bg-amber-700 text-white border-amber-800'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <HelpCircle className="w-3 h-3" aria-hidden="true" />
                        <span>{status === 'unknown' ? 'Unknown' : 'Unknown'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onReviewContradiction(c.id, status === 'rejected' ? 'pending' : 'rejected')
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                          status === 'rejected'
                            ? 'bg-slate-800 text-white border-slate-900'
                            : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                        }`}
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                        <span>{status === 'rejected' ? 'Rejected' : 'Reject'}</span>
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs text-slate-800">
                    <div>
                      <span className="font-semibold">Source A ({c.sourceA.sourceId}):</span>{' '}
                      <span className="italic">"{c.sourceA.excerptOrObservation}"</span>
                    </div>
                    <div>
                      <span className="font-semibold">Source B ({c.sourceB.sourceId}):</span>{' '}
                      <span className="italic">"{c.sourceB.excerptOrObservation}"</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
