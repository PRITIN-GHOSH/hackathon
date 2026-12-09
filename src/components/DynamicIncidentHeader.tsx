import { AlertTriangle, CheckCircle2, HelpCircle, Users } from 'lucide-react';
import type { MultimodalAnalysisResponse, SuggestedAttentionCategory } from '../shared/types.ts';

interface DynamicIncidentHeaderProps {
  analysis: MultimodalAnalysisResponse;
}

const ATTENTION_STYLES: Record<
  SuggestedAttentionCategory,
  { container: string; label: string; icon: 'urgent' | 'followup' | 'insufficient' | 'clear' }
> = {
  'Urgent attention suggested': {
    container: 'bg-red-50 border-red-200 text-red-950',
    label: 'text-red-700',
    icon: 'urgent',
  },
  'Follow-up recommended': {
    container: 'bg-amber-50 border-amber-200 text-amber-950',
    label: 'text-amber-800',
    icon: 'followup',
  },
  'Insufficient information': {
    container: 'bg-slate-100 border-slate-300 text-slate-900',
    label: 'text-slate-700',
    icon: 'insufficient',
  },
  'No explicit danger indicators detected': {
    container: 'bg-teal-50 border-teal-200 text-teal-950',
    label: 'text-teal-800',
    icon: 'clear',
  },
};

export function DynamicIncidentHeader({ analysis }: DynamicIncidentHeaderProps) {
  const { extraction, verification, submittedSources, simulationMode } = analysis;
  const attentionStyle = ATTENTION_STYLES[verification.effectiveAttentionCategory];

  return (
    <section
      aria-labelledby="incident-overview-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="space-y-1.5">
          <div className="text-xs text-slate-600 font-medium">
            {simulationMode && (
              <>
                <span className="font-mono font-bold text-amber-800 mr-1.5">
                  [SIMULATION]
                </span>
                {' '}
              </>
            )}
            Incident Status: <span className="font-mono font-semibold text-slate-900 uppercase">{verification.effectiveIncidentStatus}</span>
            {' · '}
            Sources: {submittedSources.map((s) => s.label).join(', ')}
            {' · '}
            Model: <span className="font-mono">{analysis.modelUsed}</span>
          </div>
          <h2 id="incident-overview-heading" className="font-display text-xl font-bold text-slate-900">
            {extraction.detectedIncidentCategories.length > 0
              ? extraction.detectedIncidentCategories.join(' · ')
              : 'Dynamic Contextual Analysis'}
          </h2>
          <p className="text-sm text-slate-700 leading-relaxed max-w-3xl">
            {extraction.contextualSummary}
          </p>
        </div>

        <div
          data-testid="attention-category-banner"
          className={`rounded-lg border px-4 py-3 shrink-0 flex items-center gap-2.5 ${attentionStyle.container}`}
        >
          {attentionStyle.icon === 'urgent' || attentionStyle.icon === 'followup' ? (
            <AlertTriangle className={`w-4 h-4 shrink-0 ${attentionStyle.label}`} aria-hidden="true" />
          ) : attentionStyle.icon === 'insufficient' ? (
            <HelpCircle className={`w-4 h-4 shrink-0 ${attentionStyle.label}`} aria-hidden="true" />
          ) : (
            <CheckCircle2 className={`w-4 h-4 shrink-0 ${attentionStyle.label}`} aria-hidden="true" />
          )}
          <div>
            <div className="text-[11px] font-medium opacity-80">Suggested Attention Category</div>
            <div className={`text-sm font-bold ${attentionStyle.label}`}>
              {verification.effectiveAttentionCategory}
            </div>
          </div>
        </div>
      </div>

      {(extraction.potentiallyAffectedIndividuals.length > 0 ||
        extraction.reportedVulnerabilities.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {extraction.potentiallyAffectedIndividuals.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 uppercase tracking-wide">
                <Users className="w-4 h-4 text-teal-700" aria-hidden="true" />
                <span>Potentially Affected Individuals</span>
              </div>
              <ul className="divide-y divide-slate-200 border-t border-slate-200">
                {extraction.potentiallyAffectedIndividuals.map((ind, idx) => (
                  <li key={idx} className="py-2.5 text-sm text-slate-800 flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 break-words">{ind.description}</span>
                    {ind.countEstimate && (
                      <span className="font-mono text-xs text-slate-600">
                        Est: {ind.countEstimate}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {extraction.reportedVulnerabilities.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-slate-700 uppercase tracking-wide">
                Reported Vulnerabilities
              </div>
              <ul className="divide-y divide-slate-200 border-t border-slate-200">
                {extraction.reportedVulnerabilities.map((v, idx) => (
                  <li key={idx} className="py-2.5 text-sm text-slate-800">
                    {v.vulnerability}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
