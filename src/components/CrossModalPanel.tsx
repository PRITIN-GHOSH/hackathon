import { GitCompare, HelpCircle, UserCheck } from 'lucide-react';
import type { MultimodalGeminiExtraction, VerificationReport } from '../shared/types.ts';

interface CrossModalPanelProps {
  extraction: MultimodalGeminiExtraction;
  verification: VerificationReport;
}

export function CrossModalPanel({ extraction, verification }: CrossModalPanelProps) {
  const validRelations = verification.verifiedCrossModal.filter((r) => r.sourcesValid);

  return (
    <section
      aria-labelledby="cross-modal-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <GitCompare className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 id="cross-modal-heading" className="font-display text-lg font-bold text-slate-900">
              Cross-Modal Consistency, Uncertainties &amp; Review Prompts
            </h2>
            <p className="text-xs text-slate-600">
              Corroboration across inputs clarifies context, but never automatically proves real-world truth.
            </p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Cross-Modal Relationships */}
        <div className="space-y-2.5">
          <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
            Cross-Modal Relationships ({validRelations.length})
          </div>
          {validRelations.length > 0 ? (
            <ul className="divide-y divide-slate-200 border-t border-slate-200">
              {validRelations.map((rel) => (
                <li key={rel.id} className="py-3 space-y-1 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-teal-800 uppercase">
                      {rel.relationshipType}
                    </span>
                    <span className="font-mono text-xs text-slate-600">
                      {rel.involvedSourceIds.join(' + ')}
                    </span>
                  </div>
                  <div className="font-semibold text-slate-900">{rel.description}</div>
                  <p className="text-xs text-slate-600">{rel.explanation}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-600 pt-1">
              Single modality submitted or no cross-modal links identified.
            </p>
          )}
        </div>

        {/* Uncertainties */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase tracking-wide">
            <HelpCircle className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
            <span>Identified Uncertainties ({extraction.uncertainties.length})</span>
          </div>
          {extraction.uncertainties.length > 0 ? (
            <ul className="divide-y divide-slate-200 border-t border-slate-200">
              {extraction.uncertainties.map((u, idx) => (
                <li key={idx} className="py-3 space-y-1 text-sm">
                  <div className="font-semibold text-slate-900">{u.area}</div>
                  <p className="text-xs text-slate-700">{u.reason}</p>
                  <div className="font-mono text-[11px] text-slate-500">
                    Sources: {u.sourceIds.join(', ')}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-600 pt-1">No major interpretive uncertainties flagged.</p>
          )}
        </div>

        {/* Human Review Requirements */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 uppercase tracking-wide">
            <UserCheck className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
            <span>Human Review Prompts ({extraction.humanReviewRequirements.length})</span>
          </div>
          {extraction.humanReviewRequirements.length > 0 ? (
            <ul className="divide-y divide-slate-200 border-t border-slate-200">
              {extraction.humanReviewRequirements.map((req, idx) => (
                <li key={idx} className="py-3 space-y-1 text-sm">
                  <div className="font-semibold text-slate-900">{req.promptForReviewer}</div>
                  <p className="text-xs text-slate-600">
                    Target {req.targetId}: {req.reason}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-600 pt-1">
              Review matched evidence above before sharing externally.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
