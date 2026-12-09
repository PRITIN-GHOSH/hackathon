import { AlertTriangle, Check, Edit3, HelpCircle, RotateCcw, ShieldAlert, X } from 'lucide-react';
import { useState } from 'react';
import type {
  HumanReviewDecision,
  HumanReviewMap,
  MissingInformationItem,
  RiskSeverityAssessment,
  VerificationReport,
  VerifiedRiskIndicator,
} from '../shared/types.ts';

interface RiskAndDetailsPanelProps {
  verification: VerificationReport;
  missingInfo: MissingInformationItem[];
  reviewMap: HumanReviewMap;
  onUpdateRiskReview: (riskId: string, decision: HumanReviewDecision) => void;
}

function getRiskRowStyle(risk: VerifiedRiskIndicator): {
  container: string;
  labelTone: string;
  isUrgentRed: boolean;
} {
  if (risk.humanReviewStatus === 'rejected') {
    return {
      container: 'bg-slate-100 border-slate-300 text-slate-500 opacity-75',
      labelTone: 'text-slate-600',
      isUrgentRed: false,
    };
  }
  if (risk.humanReviewStatus === 'unknown') {
    return {
      container: 'bg-amber-50/70 border-amber-300 text-amber-950',
      labelTone: 'text-amber-900',
      isUrgentRed: false,
    };
  }
  if (risk.nonActiveContext) {
    return {
      container: 'bg-amber-50/60 border-amber-200 text-amber-950',
      labelTone: 'text-amber-900',
      isUrgentRed: false,
    };
  }
  if (!risk.hasMatchedOrConfirmedEvidence) {
    return {
      container: 'bg-slate-50 border-slate-300 text-slate-800',
      labelTone: 'text-slate-700',
      isUrgentRed: false,
    };
  }
  if (risk.severityAssessment === 'critical' || risk.severityAssessment === 'high') {
    return {
      container: 'bg-red-50 border-red-200 text-red-950',
      labelTone: 'text-red-700',
      isUrgentRed: true,
    };
  }
  return {
    container: 'bg-slate-50 border-slate-200 text-slate-900',
    labelTone: 'text-slate-700',
    isUrgentRed: false,
  };
}

export function RiskAndDetailsPanel({
  verification,
  missingInfo,
  reviewMap,
  onUpdateRiskReview,
}: RiskAndDetailsPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftSeverity, setDraftSeverity] = useState<RiskSeverityAssessment>('high');
  const [draftNote, setDraftNote] = useState('');

  const startEdit = (risk: VerifiedRiskIndicator) => {
    setEditingId(risk.id);
    setDraftTitle(risk.title);
    setDraftSeverity(risk.severityAssessment);
    setDraftNote(reviewMap[risk.id]?.correctedNote ?? '');
  };

  const saveEdit = (riskId: string) => {
    onUpdateRiskReview(riskId, {
      status: 'corrected',
      correctedTitle: draftTitle.trim() || undefined,
      correctedSeverity: draftSeverity,
      correctedNote: draftNote.trim() || undefined,
    });
    setEditingId(null);
  };

  return (
    <section
      aria-label="Dynamic Risk Indicators and Missing Information"
      className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch"
    >
      {/* Dynamic Risk Indicators (8 cols) */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-600 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Detected Risk Indicators &amp; Human Review
              </h2>
              <p className="text-xs text-slate-600">
                Confirm, edit, mark unknown, or reject findings to update the Evidence Graph and Rescue Brief live.
              </p>
            </div>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            {verification.verifiedRisks.length} dynamic finding{verification.verifiedRisks.length === 1 ? '' : 's'}
          </span>
        </div>

        {verification.verifiedRisks.length > 0 ? (
          <ul className="space-y-3">
            {verification.verifiedRisks.map((risk) => {
              const style = getRiskRowStyle(risk);
              const isEditing = editingId === risk.id;

              return (
                <li
                  key={risk.id}
                  data-testid={`risk-card-${risk.id}`}
                  className={`rounded-lg border p-4 space-y-3 ${style.container}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-sm">
                      {style.isUrgentRed && (
                        <AlertTriangle className="w-4 h-4 text-red-700 shrink-0" aria-hidden="true" />
                      )}
                      <span className={risk.humanReviewStatus === 'rejected' ? 'line-through' : ''}>
                        {risk.title}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs font-mono font-semibold">
                      <span className={style.labelTone}>
                        {risk.severityAssessment.toUpperCase()}
                      </span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-700 uppercase">{risk.status}</span>
                      <span className="text-slate-500">·</span>
                      <span className="text-slate-700">
                        {risk.isInferred ? 'AI Inference' : 'Direct Observation'}
                      </span>
                    </div>
                  </div>

                  <p className="text-sm opacity-90">{risk.description}</p>

                  {risk.isInferred && risk.inferenceRationale && (
                    <p className="text-xs text-slate-700 italic">
                      Inference rationale: {risk.inferenceRationale}
                    </p>
                  )}

                  {risk.humanReviewNote && (
                    <p className="text-xs font-medium text-teal-900">
                      Reviewer note: {risk.humanReviewNote}
                    </p>
                  )}

                  {/* Supporting Evidence List */}
                  <div className="space-y-1.5 pt-2 border-t border-black/10 text-xs">
                    {risk.evidence.map((ev, idx) => (
                      <div key={idx} className="flex flex-wrap items-center justify-between gap-2">
                        <span className="italic min-w-0 break-words">
                          [{ev.sourceId} · {ev.evidenceType.replace(/_/g, ' ')}
                          {ev.timestampRangeSeconds
                            ? ` · ${ev.timestampRangeSeconds.start.toFixed(1)}s–${ev.timestampRangeSeconds.end.toFixed(1)}s`
                            : ''}] "{ev.excerptOrObservation}"
                        </span>
                        <span className="font-mono text-slate-700 shrink-0">
                          {ev.verificationState.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Stage 6 Human Review Controls */}
                  {!isEditing ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-black/10">
                      <span className="font-mono text-xs text-slate-700">
                        Review state:{' '}
                        <strong className="uppercase">{risk.humanReviewStatus}</strong>
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRiskReview(risk.id, {
                              status: risk.humanReviewStatus === 'confirmed' ? 'pending' : 'confirmed',
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                            risk.humanReviewStatus === 'confirmed'
                              ? 'bg-teal-700 text-white border-teal-800'
                              : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{risk.humanReviewStatus === 'confirmed' ? 'Confirmed' : 'Confirm'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => startEdit(risk)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold bg-white text-slate-800 border border-slate-300 hover:bg-slate-100 cursor-pointer"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRiskReview(risk.id, {
                              status: risk.humanReviewStatus === 'unknown' ? 'pending' : 'unknown',
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                            risk.humanReviewStatus === 'unknown'
                              ? 'bg-amber-700 text-white border-amber-800'
                              : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{risk.humanReviewStatus === 'unknown' ? 'Marked Unknown' : 'Unknown'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            onUpdateRiskReview(risk.id, {
                              status: risk.humanReviewStatus === 'rejected' ? 'pending' : 'rejected',
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-xs font-semibold border cursor-pointer ${
                            risk.humanReviewStatus === 'rejected'
                              ? 'bg-slate-800 text-white border-slate-900'
                              : 'bg-white text-slate-800 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          <X className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{risk.humanReviewStatus === 'rejected' ? 'Rejected' : 'Reject'}</span>
                        </button>

                        {risk.humanReviewStatus !== 'pending' && (
                          <button
                            type="button"
                            onClick={() => onUpdateRiskReview(risk.id, { status: 'pending' })}
                            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                          >
                            <RotateCcw className="w-3 h-3" aria-hidden="true" />
                            <span>Reset</span>
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="bg-white border border-slate-300 rounded-lg p-3 space-y-2.5 text-xs text-slate-900">
                      <div className="font-semibold">Edit Finding &amp; Regenerate Brief</div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={draftTitle}
                          onChange={(e) => setDraftTitle(e.target.value)}
                          aria-label="Edited risk title"
                          className="sm:col-span-2 rounded border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                        />
                        <select
                          value={draftSeverity}
                          onChange={(e) => setDraftSeverity(e.target.value as RiskSeverityAssessment)}
                          aria-label="Edited risk severity"
                          className="rounded border border-slate-300 px-2 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                        >
                          <option value="critical">Critical</option>
                          <option value="high">High</option>
                          <option value="moderate">Moderate</option>
                          <option value="low">Low</option>
                          <option value="uncertain">Uncertain</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={draftNote}
                        onChange={(e) => setDraftNote(e.target.value)}
                        placeholder="Optional human reviewer note..."
                        aria-label="Reviewer note"
                        className="w-full rounded border border-slate-300 px-2.5 py-1.5 text-xs focus:border-teal-600 focus:outline-none"
                      />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => saveEdit(risk.id)}
                          className="px-3 py-1.5 rounded bg-teal-700 hover:bg-teal-600 text-white font-semibold cursor-pointer"
                        >
                          Save &amp; Update Brief
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="px-3 py-1.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-sm text-slate-600 py-4">
            No potential risk indicators were detected across the submitted inputs.
          </p>
        )}
      </div>

      {/* Missing Critical Information (4 cols) */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900">
              Missing Information
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            {missingInfo.length} gaps
          </span>
        </div>

        {missingInfo.length > 0 ? (
          <ul className="divide-y divide-slate-200">
            {missingInfo.map((item, idx) => (
              <li key={idx} className="py-3.5 first:pt-0 last:pb-0 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{item.item}</span>
                  <span
                    className={`text-xs font-mono font-semibold uppercase shrink-0 ${
                      item.priority === 'critical' ? 'text-amber-800' : 'text-slate-600'
                    }`}
                  >
                    {item.priority}
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed">{item.whyItMatters}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-slate-600 py-4">
            No critical information gaps identified.
          </p>
        )}
      </div>
    </section>
  );
}
