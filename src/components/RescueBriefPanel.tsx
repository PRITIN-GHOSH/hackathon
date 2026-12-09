import {
  AlertTriangle,
  Check,
  ClipboardCopy,
  Download,
  ListChecks,
  Printer,
  RotateCcw,
  Share2,
} from 'lucide-react';
import { useState } from 'react';
import { formatRescueReportText } from '../shared/brief.ts';
import { UI_COPY } from '../shared/i18n.ts';
import type { MultimodalAnalysisResponse, UiLanguage } from '../shared/types.ts';

interface RescueBriefPanelProps {
  analysis: MultimodalAnalysisResponse;
  language: UiLanguage;
  lowBandwidth: boolean;
  onRequestResetAll: () => void;
}

export function RescueBriefPanel({
  analysis,
  language,
  lowBandwidth,
  onRequestResetAll,
}: RescueBriefPanelProps) {
  const t = UI_COPY[language];
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [shareStatus, setShareStatus] = useState<'idle' | 'shared' | 'copied' | 'error'>('idle');
  const [conciseMode, setConciseMode] = useState(lowBandwidth);

  const { rescueBrief } = analysis;

  const copyTextWithFallback = async (value: string): Promise<boolean> => {
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      } catch {
        return false;
      }
    }
  };

  const buildCurrentText = () =>
    formatRescueReportText(analysis, { concise: conciseMode, language });

  const handleCopyReport = async () => {
    const ok = await copyTextWithFallback(buildCurrentText());
    setCopyStatus(ok ? 'copied' : 'error');
    setTimeout(() => setCopyStatus('idle'), 2500);
  };

  const handleShareReport = async () => {
    const reportText = buildCurrentText();
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `RescueEcho Brief: ${rescueBrief.headline}`,
          text: reportText,
        });
        setShareStatus('shared');
        setTimeout(() => setShareStatus('idle'), 2500);
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
          return;
        }
      }
    }

    const ok = await copyTextWithFallback(reportText);
    setShareStatus(ok ? 'copied' : 'error');
    setTimeout(() => setShareStatus('idle'), 2500);
  };

  const handleDownloadTxt = () => {
    const reportText = buildCurrentText();
    const blob = new Blob([reportText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `rescueecho-${rescueBrief.simulationMode ? 'practice-' : ''}brief-${analysis.analyzedAt.slice(0, 10)}-${analysis.analysisId.slice(0, 8)}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <section
      id="rescue-brief"
      aria-labelledby="rescue-brief-heading"
      className="bg-white border border-slate-200 rounded-xl overflow-hidden print-only-clean"
    >
      {/* Simulation Warning Strip if simulated */}
      {rescueBrief.simulationMode && (
        <div className="bg-amber-100 border-b border-amber-300 px-6 py-2.5 text-xs font-semibold text-amber-950 flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-800 shrink-0" aria-hidden="true" />
          <span>SIMULATED TRAINING / DEMO BRIEF — Not an active real-world dispatch report</span>
        </div>
      )}

      {/* Navy Brief Header */}
      <div className="bg-[#0B172B] text-white p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-teal-300">
            {language === 'hi' ? 'RescueEcho Studio · घटना का सारांश' : 'RescueEcho Studio · Incident brief'}
          </div>
          <h2 id="rescue-brief-heading" className="font-display text-xl font-bold text-white">
            {rescueBrief.headline}
          </h2>
          <div className="text-xs text-slate-300">
            Status: {rescueBrief.incidentStatus} · Modalities: {rescueBrief.modalitiesIncluded.join(', ')} · Location: {rescueBrief.locationSummary}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
          <button
            type="button"
            onClick={() => setConciseMode((m) => !m)}
            aria-pressed={conciseMode}
            className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px] ${
              conciseMode
                ? 'bg-amber-600 text-white border-amber-500'
                : 'bg-[#13294B] text-slate-200 border-[#2A4B7C] hover:text-white'
            }`}
          >
            {conciseMode ? t.fullMode : t.conciseMode}
          </button>

          <button
            type="button"
            onClick={handleCopyReport}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            {copyStatus === 'copied' ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{t.copiedBrief}</span>
              </>
            ) : (
              <>
                <ClipboardCopy className="w-4 h-4" aria-hidden="true" />
                <span>{t.copyBrief}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleShareReport}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#13294B] hover:bg-[#193663] border border-[#2A4B7C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {shareStatus === 'shared'
                ? 'Shared'
                : shareStatus === 'copied'
                  ? t.copiedBrief
                  : t.shareBrief}
            </span>
          </button>

          <button
            type="button"
            onClick={handleDownloadTxt}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-[#13294B] hover:bg-[#193663] border border-[#2A4B7C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.downloadBrief}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-200 hover:text-white bg-[#13294B] hover:bg-[#193663] border border-[#2A4B7C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.printBrief}</span>
          </button>

          <button
            type="button"
            onClick={onRequestResetAll}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-transparent hover:bg-[#13294B] border border-[#2A4B7C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.resetAllButton}</span>
          </button>
        </div>
      </div>

      {/* Brief Body */}
      <div className="p-6 space-y-6">
        {conciseMode ? (
          <pre
            data-testid="concise-sms-brief"
            className="bg-slate-50 border border-slate-200 rounded-lg p-4 font-mono text-xs text-slate-900 whitespace-pre-wrap break-words leading-relaxed"
          >
            {buildCurrentText()}
          </pre>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-6 border-b border-slate-200">
            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">Contextual Summary</h3>
              <p className="text-sm text-slate-800 leading-relaxed">
                {rescueBrief.contextualSummary}
              </p>
              <div className="text-xs text-slate-700 leading-relaxed pt-2 border-t border-slate-100">
                <span className="font-semibold text-slate-900">Reassurance–Risk Gap: </span>
                {rescueBrief.reassuranceRiskGapSummary}
              </div>
              <div className="text-xs text-slate-700 leading-relaxed pt-2 border-t border-slate-100">
                <span className="font-semibold text-slate-900">Human Review Status: </span>
                {rescueBrief.humanConfirmationSummary}
              </div>
              {rescueBrief.uncertaintyBullets.length > 0 && (
                <div className="text-xs text-slate-700 pt-2 border-t border-slate-100">
                  <span className="font-semibold text-slate-900">Key Uncertainties: </span>
                  {rescueBrief.uncertaintyBullets.join(' · ')}
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <h3 className="text-sm font-bold text-slate-900">
                {language === 'hi' ? 'रिपोर्ट से मिले जोखिम' : 'Risks identified from reports'} ({rescueBrief.verifiedRiskBullets.length})
              </h3>
              <p className="mb-3 text-sm text-slate-600">{language === 'hi' ? 'स्रोत मिलान दिखाता है कि क्या कहा गया था। घटनास्थल की स्थिति की पुष्टि किसी व्यक्ति को करनी होगी।' : 'A source match shows what was reported. Conditions at the scene still need human confirmation.'}</p>
              {rescueBrief.verifiedRiskBullets.length > 0 ? (
                <ul className="space-y-1.5 text-xs text-slate-800">
                  {rescueBrief.verifiedRiskBullets.map((b, idx) => (
                    <li key={idx} className="leading-relaxed">
                      · {b}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-slate-600">
                  No active risk indicators currently included in the brief.
                </p>
              )}
              {rescueBrief.followupNotes.length > 0 && (
                <div className="pt-2 border-t border-slate-100 space-y-1 text-xs text-slate-700">
                  <div className="font-semibold text-slate-900">Follow-Up Updates:</div>
                  {rescueBrief.followupNotes.map((n, i) => (
                    <div key={i}>· {n}</div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Conservative Rule-Validated Safe Next Steps */}
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Safe Next Steps (Source-Backed Safety Rules)
              </h3>
            </div>
            <span className="text-xs text-slate-600">
              Conservative rule-validated guidance · No automated dispatch
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {rescueBrief.safeNextSteps.map((step) => {
              const isCritical = step.priority === 'critical';
              return (
                <div
                  key={step.ruleId}
                  className={`rounded-lg border p-4 space-y-2 ${
                    isCritical
                      ? 'bg-red-50/70 border-red-200 text-slate-900'
                      : 'bg-slate-50 border-slate-200 text-slate-900'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <span className="font-mono text-xs font-semibold text-slate-700 break-all">
                      {step.ruleId}
                    </span>
                    <span
                      className={`text-xs font-mono font-semibold uppercase ${
                        isCritical
                          ? 'text-red-700'
                          : step.priority === 'high'
                            ? 'text-amber-800'
                            : 'text-teal-800'
                      }`}
                    >
                      {step.priority} priority
                    </span>
                  </div>
                  <div className="text-sm font-bold text-slate-900">{step.title}</div>
                  <p className="text-sm text-slate-800 leading-relaxed">{step.action}</p>
                  <div className="text-xs text-slate-600 pt-1 border-t border-black/10">
                    Triggered by: {step.triggeredBy.join(', ')}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
