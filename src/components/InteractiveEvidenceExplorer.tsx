import {
  AlertCircle,
  CheckCircle2,
  FileAudio,
  Film,
  Image as ImageIcon,
  MapPin,
  MessageSquareText,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { buildHighlightSegments, type HighlightKind } from '../shared/highlight.ts';
import type {
  LocationAttachment,
  MultimodalAnalysisResponse,
  VerifiedEvidenceItem,
} from '../shared/types.ts';
import type {
  ClientAudioAttachment,
  ClientImageAttachment,
  ClientVideoAttachment,
} from '../utils/media.ts';

interface InteractiveEvidenceExplorerProps {
  sourceText: string;
  images: ClientImageAttachment[];
  audios: ClientAudioAttachment[];
  videos: ClientVideoAttachment[];
  location: LocationAttachment | null;
  analysis: MultimodalAnalysisResponse;
  focusedSourceId?: string | null;
}

const SEGMENT_STYLES: Record<HighlightKind, string> = {
  plain: '',
  'urgent-risk': 'bg-red-50 text-red-900 border-b-2 border-red-600 px-0.5 rounded-sm font-medium',
  risk: 'bg-amber-50 text-amber-950 border-b-2 border-amber-600 px-0.5 rounded-sm font-medium',
  reassurance: 'bg-teal-50 text-teal-950 border-b-2 border-teal-600 px-0.5 rounded-sm font-medium',
  assistance: 'bg-sky-50 text-sky-950 border-b-2 border-sky-600 px-0.5 rounded-sm font-medium',
  location: 'bg-sky-50 text-sky-950 border-b-2 border-sky-600 px-0.5 rounded-sm font-medium',
  'uncertain-speech': 'bg-amber-50 text-amber-950 border-b border-dashed border-amber-700 px-0.5 rounded-sm',
  'non-active': 'bg-slate-100 text-slate-700 border-b border-dashed border-slate-500 px-0.5 rounded-sm',
};

const STATE_LABELS: Record<
  VerifiedEvidenceItem['verificationState'],
  { text: string; tone: string }
> = {
  evidence_matched: { text: 'Source matched', tone: 'text-teal-800' },
  user_confirmed: { text: 'User confirmed', tone: 'text-teal-900 font-bold' },
  ai_observation: { text: 'AI observation (unconfirmed)', tone: 'text-amber-800' },
  ai_inference: { text: 'AI inference (requires review)', tone: 'text-amber-800' },
  interpretation_uncertain: { text: 'Interpretation uncertain', tone: 'text-amber-900' },
  needs_confirmation: { text: 'Needs human confirmation', tone: 'text-amber-900' },
  rejected_unsupported: { text: 'Unsupported / excluded', tone: 'text-red-700' },
};

type FilterTab = 'all' | 'text' | 'audio' | 'image' | 'video' | 'location';

export function InteractiveEvidenceExplorer({
  sourceText,
  images,
  audios,
  videos,
  location,
  analysis,
  focusedSourceId,
}: InteractiveEvidenceExplorerProps) {
  const [activeTab, setActiveTab] = useState<FilterTab>('all');
  const { extraction, verification } = analysis;

  useEffect(() => {
    if (!focusedSourceId) return;
    if (focusedSourceId.startsWith('text')) setActiveTab('text');
    else if (focusedSourceId.startsWith('aud')) setActiveTab('audio');
    else if (focusedSourceId.startsWith('img') || focusedSourceId.startsWith('image')) setActiveTab('image');
    else if (focusedSourceId.startsWith('vid')) setActiveTab('video');
    else if (focusedSourceId.startsWith('loc')) setActiveTab('location');
    else setActiveTab('all');
  }, [focusedSourceId]);

  const hasText = sourceText.trim().length > 0;
  const hasAudio = Boolean(audios.length > 0 || extraction.transcript.available);
  const hasImages = images.length > 0;
  const hasVideos = videos.length > 0;
  const hasLocation = Boolean(
    location || extraction.reportedLocationInformation.providedInContent,
  );

  const textSegments = hasText
    ? buildHighlightSegments(sourceText, verification.textEvidenceSpans)
    : [];

  const transcriptSegments = extraction.transcript.text
    ? buildHighlightSegments(extraction.transcript.text, verification.transcriptEvidenceSpans)
    : [];

  const allVisualObservations = verification.verifiedRisks.flatMap((risk) =>
    risk.evidence
      .filter((ev) => ev.evidenceType === 'visual_observation')
      .map((ev) => ({ riskTitle: risk.title, isInferred: risk.isInferred, ev })),
  );

  const allVideoObservations = verification.verifiedRisks.flatMap((risk) =>
    risk.evidence
      .filter((ev) => ev.evidenceType === 'video_observation')
      .map((ev) => ({ riskTitle: risk.title, isInferred: risk.isInferred, ev })),
  );

  const tabs: Array<{ id: FilterTab; label: string; available: boolean }> = [
    { id: 'all', label: 'All Sources', available: true },
    { id: 'text', label: 'Text', available: hasText },
    { id: 'audio', label: `Audio (${audios.length})`, available: hasAudio },
    { id: 'image', label: `Images (${images.length})`, available: hasImages },
    { id: 'video', label: `Video (${videos.length})`, available: hasVideos },
    { id: 'location', label: 'Location', available: hasLocation },
  ];

  return (
    <section
      id="evidence-explorer"
      aria-labelledby="evidence-explorer-heading"
      className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <h2 id="evidence-explorer-heading" className="font-display text-xl font-bold text-slate-900">
            Interactive Evidence Explorer
          </h2>
          <p className="text-sm text-slate-600">
            Inspect verbatim text spans, voice transcripts, visual &amp; video observations, and verification states across submitted sources.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Filter evidence by input modality"
          className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg max-w-full sm:shrink-0"
        >
          {tabs
            .filter((t) => t.available)
            .map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 bg-red-100 border-b-2 border-red-600" aria-hidden="true" />
          <span>Critical / High Risk</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 bg-amber-100 border-b-2 border-amber-600" aria-hidden="true" />
          <span>Moderate Risk</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 bg-teal-100 border-b-2 border-teal-600" aria-hidden="true" />
          <span>Reassurance</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 bg-sky-100 border-b-2 border-sky-600" aria-hidden="true" />
          <span>Help Request / Location</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 bg-amber-50 border-b border-dashed border-amber-700" aria-hidden="true" />
          <span>Unclear Speech</span>
        </span>
      </div>

      <div className="space-y-6">
        {/* TEXT EVIDENCE */}
        {hasText && (activeTab === 'all' || activeTab === 'text') && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <MessageSquareText className="w-4 h-4 text-teal-700" aria-hidden="true" />
                <span>Original Text Input (sourceId: text-1)</span>
              </span>
              <span className="font-mono text-slate-600 tabular-nums">
                {verification.textEvidenceSpans.length} highlighted spans
              </span>
            </div>
            <div
              data-testid="highlighted-source-message"
              className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-base text-slate-900 leading-8 whitespace-pre-wrap break-words"
            >
              {textSegments.map((seg, idx) =>
                seg.kind === 'plain' ? (
                  <span key={idx}>{seg.text}</span>
                ) : (
                  <mark key={idx} title={seg.label} className={SEGMENT_STYLES[seg.kind]}>
                    {seg.text}
                  </mark>
                ),
              )}
            </div>
          </div>
        )}

        {/* AUDIO & TRANSCRIPT */}
        {hasAudio && (activeTab === 'all' || activeTab === 'audio') && (
          <div className="space-y-3 pt-2 border-t border-slate-200 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                <FileAudio className="w-4 h-4 text-teal-700" aria-hidden="true" />
                <span>Voice Audio &amp; Reviewable Transcript</span>
              </span>
              {extraction.transcript.language && (
                <span className="text-xs text-slate-600">
                  Spoken language: {extraction.transcript.language}
                </span>
              )}
            </div>

            {audios.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {audios.map((clip) => (
                  <div
                    key={clip.sourceId}
                    className={`border rounded-lg p-3 bg-slate-50 space-y-1.5 ${
                      focusedSourceId === clip.sourceId ? 'border-teal-600 ring-1 ring-teal-500' : 'border-slate-200'
                    }`}
                  >
                    <div className="font-mono text-xs font-semibold text-slate-800">
                      {clip.sourceId} · {clip.fileName}
                    </div>
                    <audio
                      controls
                      src={clip.previewUrl}
                      className="w-full"
                      aria-label={`Playback ${clip.fileName}`}
                    />
                  </div>
                ))}
              </div>
            )}

            {extraction.transcript.text ? (
              <div
                data-testid="reviewable-transcript"
                className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm sm:text-base text-slate-900 leading-7 whitespace-pre-wrap"
              >
                {transcriptSegments.map((seg, idx) =>
                  seg.kind === 'plain' ? (
                    <span key={idx}>{seg.text}</span>
                  ) : (
                    <mark key={idx} title={seg.label} className={SEGMENT_STYLES[seg.kind]}>
                      {seg.text}
                    </mark>
                  ),
                )}
              </div>
            ) : (
              <p className="text-sm text-slate-600">
                No intelligible spoken transcript could be extracted from the audio clip.
              </p>
            )}

            {extraction.transcript.uncertaintyFlags.length > 0 && (
              <div className="rounded-lg bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-1">
                <div className="font-semibold inline-flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 text-amber-700" aria-hidden="true" />
                  <span>Unclear Speech / Transcription Uncertainty</span>
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {extraction.transcript.uncertaintyFlags.map((f, idx) => (
                    <li key={idx}>
                      <span className="font-semibold">"{f.segment}"</span> — {f.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {extraction.transcript.toneDisclaimerNote && (
              <p className="text-xs text-slate-600 italic">
                Note: {extraction.transcript.toneDisclaimerNote}
              </p>
            )}
          </div>
        )}

        {/* IMAGES */}
        {hasImages && (activeTab === 'all' || activeTab === 'image') && (
          <div className="space-y-3 pt-2 border-t border-slate-200 first:border-t-0 first:pt-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <ImageIcon className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Visual Evidence &amp; Direct Observations</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {images.map((img) => {
                const relatedObs = allVisualObservations.filter(
                  (obs) => obs.ev.sourceId === img.sourceId,
                );
                return (
                  <div
                    key={img.sourceId}
                    className={`border rounded-lg overflow-hidden bg-slate-50 flex flex-col ${
                      focusedSourceId === img.sourceId ? 'border-teal-600 ring-2 ring-teal-500/40' : 'border-slate-200'
                    }`}
                  >
                    <img
                      src={img.previewUrl}
                      alt={`Submitted evidence ${img.sourceId}: ${img.fileName}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-44 object-cover bg-slate-200"
                    />
                    <div className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 font-mono text-slate-700">
                        <span className="font-semibold">{img.sourceId}</span>
                        <span className="truncate">{img.fileName}</span>
                      </div>

                      {relatedObs.length > 0 ? (
                        <ul className="space-y-2 border-t border-slate-200 pt-2">
                          {relatedObs.map((item, idx) => {
                            const stateMeta = STATE_LABELS[item.ev.verificationState];
                            return (
                              <li key={idx} className="space-y-0.5">
                                <div className="font-semibold text-slate-900">
                                  {item.ev.isDirectObservation
                                    ? 'AI Observation'
                                    : 'AI Inference'}
                                  {' · '}
                                  <span className={stateMeta.tone}>{stateMeta.text}</span>
                                </div>
                                <p className="text-slate-700">{item.ev.excerptOrObservation}</p>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-slate-600 border-t border-slate-200 pt-2">
                          Reviewed alongside overall context; no separate hazard observation attached.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* VIDEOS */}
        {hasVideos && (activeTab === 'all' || activeTab === 'video') && (
          <div className="space-y-3 pt-2 border-t border-slate-200 first:border-t-0 first:pt-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <Film className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Short Video Clips &amp; Timestamped Observations</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {videos.map((vid) => {
                const relatedVidObs = allVideoObservations.filter(
                  (obs) => obs.ev.sourceId === vid.sourceId,
                );
                return (
                  <div
                    key={vid.sourceId}
                    className={`border rounded-lg overflow-hidden bg-slate-50 flex flex-col ${
                      focusedSourceId === vid.sourceId ? 'border-teal-600 ring-2 ring-teal-500/40' : 'border-slate-200'
                    }`}
                  >
                    <video
                      controls
                      preload="metadata"
                      src={vid.previewUrl}
                      className="w-full max-h-56 bg-black"
                      aria-label={`Submitted video ${vid.sourceId}: ${vid.fileName}`}
                    />
                    <div className="p-3.5 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2 font-mono text-slate-700">
                        <span className="font-semibold">{vid.sourceId}</span>
                        <span className="truncate">{vid.fileName}</span>
                      </div>

                      {relatedVidObs.length > 0 ? (
                        <ul className="space-y-2 border-t border-slate-200 pt-2">
                          {relatedVidObs.map((item, idx) => {
                            const stateMeta = STATE_LABELS[item.ev.verificationState];
                            return (
                              <li key={idx} className="space-y-0.5">
                                <div className="font-semibold text-slate-900">
                                  <span className={stateMeta.tone}>{stateMeta.text}</span>
                                  {item.ev.timestampRangeSeconds && (
                                    <span className="font-mono text-slate-600 ml-1.5">
                                      [{item.ev.timestampRangeSeconds.start.toFixed(1)}s–
                                      {item.ev.timestampRangeSeconds.end.toFixed(1)}s]
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-700">{item.ev.excerptOrObservation}</p>
                              </li>
                            );
                          })}
                        </ul>
                      ) : (
                        <p className="text-slate-600 border-t border-slate-200 pt-2">
                          Reviewed alongside audio/text context.
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* LOCATION */}
        {hasLocation && (activeTab === 'all' || activeTab === 'location') && (
          <div className="space-y-2 pt-2 border-t border-slate-200 first:border-t-0 first:pt-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
              <MapPin className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>Location Context</span>
            </div>
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 text-sm text-slate-800 space-y-1.5">
              <div>
                <span className="font-semibold">Extracted / Reported Location: </span>
                {extraction.reportedLocationInformation.description ??
                  'None identified in message/media'}
                {' · '}
                <span className="font-mono text-xs text-slate-600">
                  Precision: {extraction.reportedLocationInformation.precision}
                </span>
              </div>
              {location && (
                <div className="text-xs text-slate-700">
                  <span className="font-semibold">User Attachment: </span>
                  {location.mode === 'gps'
                    ? `GPS ${location.latitude}, ${location.longitude}`
                    : location.manualText}
                  {' · '}
                  <span>
                    Incident site status:{' '}
                    {extraction.reportedLocationInformation.deviceLocationMatchesIncident}
                  </span>
                </div>
              )}
              {verification.verifiedLocationEvidence.length > 0 && (
                <div className="flex flex-wrap gap-3 text-xs pt-1">
                  {verification.verifiedLocationEvidence.map((ev, i) => (
                    <span key={i} className="inline-flex items-center gap-1 text-teal-800 font-mono">
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {ev.sourceId}: "{ev.excerptOrObservation}"
                      </span>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
