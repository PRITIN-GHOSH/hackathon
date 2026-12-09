import { HelpCircle, Loader2, MessageSquarePlus, Send, SkipForward } from 'lucide-react';
import { useState } from 'react';
import type { FollowUpRecord, NextBestQuestion, UiLanguage } from '../shared/types.ts';

interface NextBestQuestionPanelProps {
  question: NextBestQuestion | null;
  history: FollowUpRecord[];
  language: UiLanguage;
  isSubmitting: boolean;
  stale: boolean;
  error: string | null;
  onSubmitFollowUp: (
    status: 'answered' | 'skipped' | 'unknown',
    answerText?: string,
  ) => Promise<boolean | undefined>;
}

export function NextBestQuestionPanel({
  question,
  history,
  language,
  isSubmitting,
  stale,
  error,
  onSubmitFollowUp,
}: NextBestQuestionPanelProps) {
  const [answerDraft, setAnswerDraft] = useState('');
  const isHi = language === 'hi';

  if (!question && history.length === 0) {
    return null;
  }

  const handleSubmit = async () => {
    const trimmed = answerDraft.trim();
    if (!trimmed) return;
    if (await onSubmitFollowUp('answered', trimmed)) setAnswerDraft('');
  };

  return (
    <section
      id="next-best-question"
      aria-labelledby="nbq-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-2">
          <MessageSquarePlus className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
          <div>
            <h2 id="nbq-heading" className="font-display text-lg font-bold text-slate-900">
              {isHi ? 'अगला सबसे महत्वपूर्ण प्रश्न' : 'Next Best Clarifying Question'}
            </h2>
            <p className="text-xs text-slate-600">
              {isHi
                ? 'अस्पष्टता कम करने हेतु एक लक्षित प्रश्न। गंभीर आपातकाल में पहले 112 पर कॉल करें।'
                : 'Targets the single highest-value unresolved gap without re-uploading large media. Never delay calling 112 for follow-up questions.'}
            </p>
          </div>
        </div>

        {question && (
          <span className="font-mono text-xs text-amber-800 shrink-0">
            Gap: {question.targetGap}
          </span>
        )}
      </div>

      {question ? (
        <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
          <div className="space-y-1">
            <div className="text-sm sm:text-base font-bold text-slate-900">
              {question.question}
            </div>
            <p className="text-xs text-slate-600">{question.whyItMatters}</p>
          </div>

          {stale && <p role="status">{isHi ? 'आगे बढ़ने से पहले बदली हुई रिपोर्ट का विश्लेषण करें।' : 'Analyze the edited report before answering this question.'}</p>}
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              maxLength={1500}
              value={answerDraft}
              onChange={(e) => setAnswerDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && answerDraft.trim() && !isSubmitting) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              disabled={stale || isSubmitting}
              placeholder={
                isHi
                  ? 'प्राप्त जानकारी यहाँ लिखें...'
                  : 'Enter confirmed answer or observed detail...'
              }
              aria-label="Answer to clarifying question"
              className="flex-1 min-w-0 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={stale || isSubmitting || !answerDraft.trim()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{isHi ? 'जवाब भेजें' : 'Submit Answer'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSubmitFollowUp('unknown')}
                disabled={stale || isSubmitting}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isHi ? 'अज्ञात' : 'Unknown'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSubmitFollowUp('skipped')}
                disabled={stale || isSubmitting}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg cursor-pointer disabled:opacity-50"
              >
                <SkipForward className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isHi ? 'छोड़ें' : 'Skip'}</span>
              </button>
            </div>
          </div>

          {error && (
            <div role="alert" className="text-xs text-red-700 font-medium">
              {error}
            </div>
          )}
        </div>
      ) : (
        <div className="text-xs text-teal-800 font-medium">
          {isHi
            ? 'मुख्य अस्पष्टताएँ सुलझा ली गई हैं या रिकॉर्ड कर ली गई हैं।'
            : 'No additional high-priority follow-up question pending.'}
        </div>
      )}

      {history.length > 0 && (
        <div className="space-y-1.5 pt-2 border-t border-slate-100">
          <div className="text-xs font-mono font-semibold text-slate-600 uppercase">
            Recorded Follow-Up Updates ({history.length})
          </div>
          <ul className="space-y-1.5 text-xs">
            {history.map((item, idx) => (
              <li
                key={`${item.questionId}-${idx}`}
                className="bg-slate-50 border border-slate-200 rounded px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <span className="text-slate-800">
                  <strong>Q:</strong> {item.question}{' '}
                  {item.responseStatus === 'answered' ? (
                    <>
                      → <strong>A:</strong> {item.answerText}
                    </>
                  ) : (
                    <span className="font-mono text-slate-600">
                      ({item.responseStatus.toUpperCase()})
                    </span>
                  )}
                </span>
                <span className="font-mono text-[11px] text-slate-500">
                  followup-{idx + 1}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
