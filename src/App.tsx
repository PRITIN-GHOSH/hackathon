import { openWorkedExample, exampleText } from './shared/example.ts';
import { IncidentTimeline } from './components/IncidentTimeline.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ComparisonCards } from './components/ComparisonCards.tsx';
import { CrossModalPanel } from './components/CrossModalPanel.tsx';
import { DynamicIncidentHeader } from './components/DynamicIncidentHeader.tsx';
import { EmergencyNoticeBanner } from './components/EmergencyNoticeBanner.tsx';
import { EvidenceGraphPanel } from './components/EvidenceGraphPanel.tsx';
import { HelpAboutModal } from './components/HelpAboutModal.tsx';
import { InputIntegrityPanel } from './components/InputIntegrityPanel.tsx';
import { InteractiveEvidenceExplorer } from './components/InteractiveEvidenceExplorer.tsx';
import { MultimodalIntakePanel } from './components/MultimodalIntakePanel.tsx';
import { NextBestQuestionPanel } from './components/NextBestQuestionPanel.tsx';
import { RescueBriefPanel } from './components/RescueBriefPanel.tsx';
import { RiskAndDetailsPanel } from './components/RiskAndDetailsPanel.tsx';
import { TopHeader } from './components/TopHeader.tsx';
import { VerificationPanel } from './components/VerificationPanel.tsx';
import { UI_COPY } from './shared/i18n.ts';
import type {
  AnalyzeRequestPayload,
  FollowUpRequestPayload,
  HumanReviewDecision,
  HumanReviewMap,
  LocationAttachment,
  MultimodalAnalysisResponse,
  UiLanguage,
} from './shared/types.ts';
import { applyHumanReviewToAnalysis } from './shared/verification.ts';
import type {
  ClientAudioAttachment,
  ClientImageAttachment,
  ClientVideoAttachment,
} from './utils/media.ts';

const MAX_TEXT_LENGTH = 6000;
const MIN_TEXT_LENGTH = 3;

interface AnalyzedSnapshot {
  text: string;
  images: ClientImageAttachment[];
  audios: ClientAudioAttachment[];
  videos: ClientVideoAttachment[];
  location: LocationAttachment | null;
  simulationMode: boolean;
  signature: string;
}

function buildInputSignature(
  text: string,
  images: ClientImageAttachment[],
  audios: ClientAudioAttachment[],
  videos: ClientVideoAttachment[],
  location: LocationAttachment | null,
  simulationMode: boolean,
): string {
  return JSON.stringify({
    text: text.trim(),
    images: images.map((i) => `${i.sourceId}:${i.sizeBytes}`),
    audios: audios.map((a) => `${a.sourceId}:${a.sizeBytes}`),
    videos: videos.map((v) => `${v.sourceId}:${v.sizeBytes}`),
    location,
    simulationMode,
  });
}

export default function App() {
  const [text, setText] = useState('');
  const [images, setImages] = useState<ClientImageAttachment[]>([]);
  const [audios, setAudios] = useState<ClientAudioAttachment[]>([]);
  const [videos, setVideos] = useState<ClientVideoAttachment[]>([]);
  const [location, setLocation] = useState<LocationAttachment | null>(null);

  const [simulationMode, setSimulationMode] = useState(false);
  const [language, setLanguage] = useState<UiLanguage>('en');
  const [lowBandwidth, setLowBandwidth] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resetSignal, setResetSignal] = useState(0);

  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isSubmittingFollowUp, setIsSubmittingFollowUp] = useState(false);
  const [followUpError, setFollowUpError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [focusedSourceId, setFocusedSourceId] = useState<string | null>(null);

  const [baseAnalysis, setBaseAnalysis] = useState<MultimodalAnalysisResponse | null>(null);
  const [analyzedSnapshot, setAnalyzedSnapshot] = useState<AnalyzedSnapshot | null>(null);
  const [reviewMap, setReviewMap] = useState<HumanReviewMap>({});

  const resultsRef = useRef<HTMLDivElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const requestSeqRef = useRef(0);

  const imagesRef = useRef(images);
  imagesRef.current = images;
  const audiosRef = useRef(audios);
  audiosRef.current = audios;
  const videosRef = useRef(videos);
  videosRef.current = videos;

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      imagesRef.current.forEach((img) => URL.revokeObjectURL(img.previewUrl));
      audiosRef.current.forEach((a) => URL.revokeObjectURL(a.previewUrl));
      videosRef.current.forEach((v) => URL.revokeObjectURL(v.previewUrl));
    };
  }, []);

  useEffect(() => { document.documentElement.lang = language; }, [language]);

  const currentSignature = useMemo(
    () => buildInputSignature(text, images, audios, videos, location, simulationMode),
    [text, images, audios, videos, location, simulationMode],
  );

  const hasStaleResults = Boolean(
    baseAnalysis && analyzedSnapshot && analyzedSnapshot.signature !== currentSignature,
  );

  const isWorkspaceNonEmpty = Boolean(
    text.trim().length > 0 ||
      images.length > 0 ||
      audios.length > 0 ||
      videos.length > 0 ||
      location !== null ||
      baseAnalysis !== null,
  );

  const reviewedAnalysis = useMemo(() => {
    if (!baseAnalysis) return null;
    return applyHumanReviewToAnalysis(
      baseAnalysis,
      analyzedSnapshot?.text.trim() ? analyzedSnapshot.text.trim() : null,
      reviewMap,
    );
  }, [baseAnalysis, analyzedSnapshot, reviewMap]);

  const handleTextChange = (value: string) => {
    setText(value);
    if (validationError) setValidationError(null);
    if (apiError) setApiError(null);
  };

  const handleClearResults = () => {
    abortControllerRef.current?.abort();
    requestSeqRef.current += 1;
    setBaseAnalysis(null);
    setAnalyzedSnapshot(null);
    setReviewMap({});
    setValidationError(null);
    setApiError(null);
    setFollowUpError(null);
    setFocusedSourceId(null);
    setIsAnalyzing(false);
    setIsSubmittingFollowUp(false);
  };

  const performFullReset = () => {
    abortControllerRef.current?.abort();
    requestSeqRef.current += 1;
    images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    audios.forEach((a) => URL.revokeObjectURL(a.previewUrl));
    videos.forEach((v) => URL.revokeObjectURL(v.previewUrl));
    setText('');
    setImages([]);
    setAudios([]);
    setVideos([]);
    setLocation(null);
    setValidationError(null);
    setApiError(null);
    setFollowUpError(null);
    setFocusedSourceId(null);
    setBaseAnalysis(null);
    setAnalyzedSnapshot(null);
    setReviewMap({});
    setIsAnalyzing(false);
    setIsSubmittingFollowUp(false);
    setConfirmResetOpen(false);
    setResetSignal((s) => s + 1);
  };

  const handleRequestResetAll = () => {
    if (!isWorkspaceNonEmpty) {
      performFullReset();
      return;
    }
    setConfirmResetOpen(true);
  };

  const handleJumpToSourceFromGraph = (sourceId: string) => {
    setFocusedSourceId(sourceId);
    const el = document.getElementById('evidence-explorer');
    el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleUpdateRiskReview = (riskId: string, decision: HumanReviewDecision) => {
    setReviewMap((prev) => ({
      ...prev,
      [riskId]: decision,
    }));
  };

  const handleReviewContradiction = (
    contradictionId: string,
    status: 'confirmed' | 'rejected' | 'unknown' | 'pending',
  ) => {
    setReviewMap((prev) => ({
      ...prev,
      [contradictionId]: { status },
    }));
  };

  const handleAbortAnalyze = () => {
    abortControllerRef.current?.abort();
    requestSeqRef.current += 1;
    setIsAnalyzing(false);
  };

  const handleAnalyze = async () => {
    const trimmedText = text.trim();
    const hasMedia = images.length > 0 || audios.length > 0 || videos.length > 0;

    if (trimmedText.length > MAX_TEXT_LENGTH) {
      setValidationError(
        language === 'hi'
          ? `टेक्स्ट ${MAX_TEXT_LENGTH.toLocaleString()} अक्षरों की सीमा से अधिक है।`
          : `Text exceeds the ${MAX_TEXT_LENGTH.toLocaleString()}-character limit.`,
      );
      return;
    }

    if (trimmedText.length > 0 && trimmedText.length < MIN_TEXT_LENGTH && !hasMedia) {
      setValidationError(
        language === 'hi'
          ? `कृपया कम से कम ${MIN_TEXT_LENGTH} अक्षर लिखें, या ऑडियो, चित्र या वीडियो संलग्न करें।`
          : `Please enter at least ${MIN_TEXT_LENGTH} characters of text, or attach audio, image, or video.`,
      );
      return;
    }

    if (trimmedText.length === 0 && !hasMedia) {
      setValidationError(
        language === 'hi'
          ? 'विश्लेषण के लिए कृपया संदेश लिखें, आवाज़ रिकॉर्ड/अपलोड करें, चित्र या छोटा वीडियो संलग्न करें।'
          : 'Please enter a message, record or upload voice audio, attach an image, or upload a short video to analyze.',
      );
      return;
    }

    if (!window.confirm(language === 'hi'
      ? 'यह रिपोर्ट, संलग्न मीडिया और स्थान सहित, विश्लेषण के लिए Google Gemini को भेजें?'
      : 'Send this report, including any attached media and location, to Google Gemini for analysis?')) return;

    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const seqId = ++requestSeqRef.current;

    setBaseAnalysis(null);
    setAnalyzedSnapshot(null);
    setReviewMap({});
    setValidationError(null);
    setApiError(null);
    setFollowUpError(null);
    setFocusedSourceId(null);
    setIsSubmittingFollowUp(false);
    setIsAnalyzing(true);

    const payload: AnalyzeRequestPayload = {
      text: trimmedText.length > 0 ? trimmedText : undefined,
      images:
        images.length > 0
          ? images.map((img) => ({
              sourceId: img.sourceId,
              fileName: img.fileName,
              mimeType: img.mimeType,
              base64Data: img.base64Data,
              sha256: img.sha256,
            }))
          : undefined,
      audios:
        audios.length > 0
          ? audios.map((aud) => ({
              sourceId: aud.sourceId,
              fileName: aud.fileName,
              mimeType: aud.mimeType,
              base64Data: aud.base64Data,
              durationSeconds: aud.durationSeconds,
              sha256: aud.sha256,
            }))
          : undefined,
      videos:
        videos.length > 0
          ? videos.map((vid) => ({
              sourceId: vid.sourceId,
              fileName: vid.fileName,
              mimeType: vid.mimeType,
              base64Data: vid.base64Data,
              durationSeconds: vid.durationSeconds,
              sha256: vid.sha256,
            }))
          : undefined,
      location: location ?? undefined,
      simulationMode,
      uiLanguage: language,
    };

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const data = (await response.json().catch(() => null)) as
        | MultimodalAnalysisResponse
        | { error?: string }
        | null;

      if (seqId !== requestSeqRef.current) return;

      if (!response.ok) {
        const message =
          data && 'error' in data && typeof data.error === 'string'
            ? data.error
            : `Analysis failed (HTTP ${response.status}).`;
        setApiError(message);
        return;
      }

      if (!data || !('extraction' in data) || !('verification' in data)) {
        setApiError(
          language === 'hi'
            ? 'सर्वर से अनपेक्षित प्रतिक्रिया प्राप्त हुई।'
            : 'Server returned an unexpected response structure.',
        );
        return;
      }

      setAnalyzedSnapshot({
        text: trimmedText,
        images: [...images],
        audios: [...audios],
        videos: [...videos],
        location,
        simulationMode,
        signature: currentSignature,
      });
      setBaseAnalysis(data);

      requestAnimationFrame(() => {
        resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch (err) {
      if (seqId !== requestSeqRef.current) return;
      if (err instanceof Error && err.name === 'AbortError') return;
      setApiError(
        language === 'hi'
          ? 'RescueEcho विश्लेषण सेवा से संपर्क करने में नेटवर्क त्रुटि। कृपया पुनः प्रयास करें।'
          : 'Network error while contacting RescueEcho analysis service. Please try again.',
      );
    } finally {
      if (seqId === requestSeqRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const handleFollowUpSubmit = async (
    status: 'answered' | 'skipped' | 'unknown',
    answerText?: string,
  ): Promise<boolean> => {
    if (hasStaleResults || isSubmittingFollowUp || !baseAnalysis?.extraction.nextBestQuestion) return false;
    if (!window.confirm(language === 'hi'
      ? 'रिपोर्ट का संदर्भ और यह फ़ॉलो-अप Google Gemini को भेजें?'
      : 'Send the report context and this follow-up to Google Gemini?')) return false;

    const question = baseAnalysis.extraction.nextBestQuestion;
    abortControllerRef.current?.abort();
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const seqId = ++requestSeqRef.current;

    setFollowUpError(null);
    setIsSubmittingFollowUp(true);

    const payload: FollowUpRequestPayload = {
      previousAnalysis: baseAnalysis,
      rawText: analyzedSnapshot?.text.trim() ? analyzedSnapshot.text.trim() : null,
      questionId: question.id,
      question: question.question,
      responseStatus: status,
      answerText,
      reviewMap,
      uiLanguage: language,
    };

    try {
      const response = await fetch('/api/followup', {
        signal: controller.signal,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = (await response.json().catch(() => null)) as
        | MultimodalAnalysisResponse
        | { error?: string }
        | null;

      if (seqId !== requestSeqRef.current) return false;

      if (!response.ok || !data || !('extraction' in data)) {
        const message =
          data && 'error' in data && typeof data.error === 'string'
            ? data.error
            : `Follow-up update failed (HTTP ${response.status}).`;
        setFollowUpError(message);
        return false;
      }

      setBaseAnalysis(data);
      return true;
    } catch {
      if (seqId === requestSeqRef.current) {
        setFollowUpError(
          language === 'hi'
            ? 'फ़ॉलो-अप प्रश्न अपडेट करने में नेटवर्क त्रुटि।'
            : 'Network error updating follow-up question.',
        );
      }
      return false;
    } finally {
      if (seqId === requestSeqRef.current) {
        setIsSubmittingFollowUp(false);
      }
    }
  };

  const t = UI_COPY[language];

  return (
    <div
      className={`min-h-screen flex flex-col bg-[#F4F7FA] text-slate-900 ${
        lowBandwidth ? 'low-bandwidth' : ''
      }`}
    >
      <TopHeader
        hasAnalysis={Boolean(reviewedAnalysis)}
        language={language}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6 sm:space-y-8">
        <MultimodalIntakePanel
          text={text}
          maxTextLength={MAX_TEXT_LENGTH}
          images={images}
          audios={audios}
          videos={videos}
          location={location}
          simulationMode={simulationMode}
          language={language}
          lowBandwidth={lowBandwidth}
          isAnalyzing={isAnalyzing}
          hasResultsOrError={Boolean(reviewedAnalysis || apiError || validationError)}
          hasStaleResults={hasStaleResults}
          validationError={validationError}
          apiError={apiError}
          resetSignal={resetSignal}
          onOpenExample={() => {
            const example = openWorkedExample();
            setText(exampleText);
            setSimulationMode(true);
            setAnalyzedSnapshot({ text: exampleText, images: [], audios: [], videos: [], location: null,
              simulationMode: true, signature: buildInputSignature(exampleText, [], [], [], null, true) });
            setBaseAnalysis(example);
            requestAnimationFrame(() => resultsRef.current?.scrollIntoView({ behavior: 'smooth' }));
          }}
          onTextChange={handleTextChange}
          onImagesChange={setImages}
          onAudiosChange={setAudios}
          onVideosChange={setVideos}
          onLocationChange={setLocation}
          onSimulationModeChange={setSimulationMode}
          onLanguageChange={setLanguage}
          onLowBandwidthChange={setLowBandwidth}
          onOpenHelp={() => setHelpOpen(true)}
          onLocalError={setValidationError}
          onAnalyze={handleAnalyze}
          onAbortAnalyze={handleAbortAnalyze}
          onClearResults={handleClearResults}
          onRequestResetAll={handleRequestResetAll}
        />

        {isAnalyzing && (
          <section
            aria-live="polite"
            aria-label="Analyzing multimodal inputs"
            className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="font-display text-base font-bold text-slate-900">
                  {language === 'hi' ? 'आपका सारांश तैयार हो रहा है…' : 'Preparing your summary…'}
                </div>
                <p className="text-sm text-slate-600">
                  {language === 'hi'
                    ? 'आपके संदेश और संलग्न फ़ाइलों की समीक्षा की जा रही है।'
                    : 'Reviewing your message and any files you added.'}
                </p>
              </div>
              <div className="w-8 h-8 rounded-full border-2 border-slate-200 border-t-teal-600 animate-spin shrink-0" />
            </div>

            {!lowBandwidth && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
                <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
                <div className="h-24 rounded-lg bg-slate-100 animate-pulse" />
              </div>
            )}
          </section>
        )}

        {!isAnalyzing && reviewedAnalysis && analyzedSnapshot && (
          <div data-report-results ref={resultsRef} className="space-y-6 sm:space-y-8">
            <DynamicIncidentHeader analysis={reviewedAnalysis} />

            <InputIntegrityPanel
              integrityReport={reviewedAnalysis.integrityReport}
              metrics={reviewedAnalysis.metrics}
            />

            <NextBestQuestionPanel
              question={reviewedAnalysis.extraction.nextBestQuestion}
              history={reviewedAnalysis.followUpHistory}
              language={language}
              isSubmitting={isSubmittingFollowUp}
              stale={hasStaleResults}
              error={followUpError}
              onSubmitFollowUp={handleFollowUpSubmit}
            />

            <InteractiveEvidenceExplorer
              sourceText={analyzedSnapshot.text}
              images={analyzedSnapshot.images}
              audios={analyzedSnapshot.audios}
              videos={analyzedSnapshot.videos}
              location={analyzedSnapshot.location}
              analysis={reviewedAnalysis}
              focusedSourceId={focusedSourceId}
            />

            <EvidenceGraphPanel
              graph={reviewedAnalysis.evidenceGraph}
              lowBandwidth={lowBandwidth}
              onSelectSource={handleJumpToSourceFromGraph}
            />

            <ComparisonCards
              extraction={reviewedAnalysis.extraction}
              verification={reviewedAnalysis.verification}
              reviewMap={reviewMap}
              onReviewContradiction={handleReviewContradiction}
            />

            <RiskAndDetailsPanel
              verification={reviewedAnalysis.verification}
              missingInfo={reviewedAnalysis.extraction.missingCriticalInformation}
              reviewMap={reviewMap}
              onUpdateRiskReview={handleUpdateRiskReview}
            />

            <CrossModalPanel
              extraction={reviewedAnalysis.extraction}
              verification={reviewedAnalysis.verification}
            />

            <VerificationPanel verification={reviewedAnalysis.verification} />

            {hasStaleResults ? <p role="status" className="rounded-lg bg-amber-50 p-4 text-amber-950">{language === 'hi' ? 'सारांश साझा करने से पहले बदली हुई रिपोर्ट का विश्लेषण करें।' : 'Analyze the edited report to export an up-to-date brief.'}</p> : <RescueBriefPanel
              analysis={reviewedAnalysis}
              language={language}
              lowBandwidth={lowBandwidth}
              onRequestResetAll={handleRequestResetAll}
            />}
          </div>
        )}

        <EmergencyNoticeBanner language={language} />
        <IncidentTimeline key={resetSignal} language={language} />
      </main>

      <footer className="border-t border-slate-200 bg-white mt-8 print:hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            RescueEcho
          </div>
          <div>
            {language === 'hi'
              ? 'आपातकालीन हेल्पलाइन (भारत): 112 (ERSS, गृह मंत्रालय)'
              : 'Emergency Helpline (India): 112 (ERSS, Ministry of Home Affairs)'}
          </div>
        </div>
      </footer>

      <HelpAboutModal
        open={helpOpen}
        language={language}
        onClose={() => setHelpOpen(false)}
      />

      {/* Reset All Confirmation Modal */}
      {confirmResetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-confirm-title"
          className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
          onClick={() => setConfirmResetOpen(false)}
        >
          <div
            className="bg-white text-slate-900 border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="reset-confirm-title" className="font-display text-lg font-bold text-slate-900">
              {t.confirmResetTitle}
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">{t.confirmResetBody}</p>
            <div className="flex flex-wrap items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
              >
                {t.cancelAction}
              </button>
              <button
                type="button"
                onClick={performFullReset}
                className="px-4 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-600 rounded-lg cursor-pointer"
              >
                {t.confirmResetAction}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
