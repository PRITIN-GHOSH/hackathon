import { CaseOverview } from './CaseOverview';
import {
  AlertTriangle,
  Camera,
  Eraser,
  FileAudio,
  Film,
  HelpCircle,
  ImagePlus,
  Languages,
  Loader2,
  MapPin,
  Mic,
  RotateCcw,
  SearchCheck,
  ShieldAlert,
  Square,
  Trash2,
  Wifi,
  X,
} from 'lucide-react';
import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { UI_COPY } from '../shared/i18n.ts';
import type { LocationAttachment, UiLanguage } from '../shared/types.ts';
import {
  ALLOWED_AUDIO_MIME_TYPES,
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_VIDEO_MIME_TYPES,
  CLIENT_MAX_AUDIOS,
  CLIENT_MAX_AUDIO_BYTES,
  CLIENT_MAX_AUDIO_SECONDS,
  CLIENT_MAX_IMAGES,
  CLIENT_MAX_IMAGE_BYTES,
  CLIENT_MAX_VIDEOS,
  CLIENT_MAX_VIDEO_BYTES,
  CLIENT_MAX_VIDEO_SECONDS,
  computeSha256Hex,
  createStableSourceId,
  formatBytes,
  formatDurationSeconds,
  normalizeBaseMime,
  readAudioDurationFromUrl,
  readBlobAsBase64,
  readVideoDurationFromUrl,
  type ClientAudioAttachment,
  type ClientImageAttachment,
  type ClientVideoAttachment,
} from '../utils/media.ts';

interface MultimodalIntakePanelProps {
  text: string;
  maxTextLength: number;
  images: ClientImageAttachment[];
  audios: ClientAudioAttachment[];
  videos: ClientVideoAttachment[];
  location: LocationAttachment | null;
  simulationMode: boolean;
  language: UiLanguage;
  lowBandwidth: boolean;
  isAnalyzing: boolean;
  hasResultsOrError: boolean;
  hasStaleResults: boolean;
  validationError: string | null;
  apiError: string | null;
  resetSignal: number;
  onTextChange: (value: string) => void;
  onImagesChange: (next: ClientImageAttachment[]) => void;
  onAudiosChange: (next: ClientAudioAttachment[]) => void;
  onVideosChange: (next: ClientVideoAttachment[]) => void;
  onLocationChange: (next: LocationAttachment | null) => void;
  onSimulationModeChange: (next: boolean) => void;
  onLanguageChange: (next: UiLanguage) => void;
  onLowBandwidthChange: (next: boolean) => void;
  onOpenExample: () => void;
  onOpenHelp: () => void;
  onLocalError: (message: string | null) => void;
  onAnalyze: () => void;
  onAbortAnalyze: () => void;
  onClearResults: () => void;
  onRequestResetAll: () => void;
}

export function MultimodalIntakePanel({
  text,
  maxTextLength,
  images,
  audios,
  videos,
  location,
  simulationMode,
  language,
  lowBandwidth,
  isAnalyzing,
  hasResultsOrError,
  hasStaleResults,
  validationError,
  apiError,
  resetSignal,
  onTextChange,
  onImagesChange,
  onAudiosChange,
  onVideosChange,
  onLocationChange,
  onSimulationModeChange,
  onLanguageChange,
  onLowBandwidthChange,
  onOpenExample,
  onOpenHelp,
  onLocalError,
  onAnalyze,
  onAbortAnalyze,
  onClearResults,
  onRequestResetAll,
}: MultimodalIntakePanelProps) {
  const t = UI_COPY[language];

  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [micPermissionPrompted, setMicPermissionPrompted] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [manualLocationDraft, setManualLocationDraft] = useState('');
  const [showManualLocation, setShowManualLocation] = useState(false);
  const [dragZone, setDragZone] = useState<'image' | 'audio' | 'video' | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordingStartRef = useRef<number>(0);
  const audiosRef = useRef(audios);
  audiosRef.current = audios;

  const imageUploadRef = useRef<HTMLInputElement | null>(null);
  const cameraCaptureRef = useRef<HTMLInputElement | null>(null);
  const audioUploadRef = useRef<HTMLInputElement | null>(null);
  const videoUploadRef = useRef<HTMLInputElement | null>(null);

  const clearNativeInputs = () => {
    if (imageUploadRef.current) imageUploadRef.current.value = '';
    if (cameraCaptureRef.current) cameraCaptureRef.current.value = '';
    if (audioUploadRef.current) audioUploadRef.current.value = '';
    if (videoUploadRef.current) videoUploadRef.current.value = '';
  };

  const stopStreamAndTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    mediaStreamRef.current = null;
    setIsRecording(false);
  };

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
    };
  }, []);

  useEffect(() => {
    if (resetSignal > 0) {
      if (timerRef.current) clearInterval(timerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      mediaStreamRef.current = null;
      setIsRecording(false);
      setRecordingSeconds(0);
      setManualLocationDraft('');
      setShowManualLocation(false);
      clearNativeInputs();
    }
  }, [resetSignal]);

  const handleStartRecording = async () => {
    onLocalError(null);
    if (audios.length >= CLIENT_MAX_AUDIOS) {
      onLocalError(`You can attach up to ${CLIENT_MAX_AUDIOS} audio clips per analysis.`);
      return;
    }
    if (
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      onLocalError(
        'Browser microphone recording is not supported in this environment. You can upload an audio file instead.',
      );
      return;
    }

    try {
      setMicPermissionPrompted(true);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg'];
      const supportedMime = preferredTypes.find((mt) => MediaRecorder.isTypeSupported(mt));
      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;
      recordingStartRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          chunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        mediaStreamRef.current = null;
        const elapsedSeconds = Math.max(
          1,
          Math.round((Date.now() - recordingStartRef.current) / 1000),
        );
        const rawMime = recorder.mimeType || 'audio/webm';
        const baseMime = normalizeBaseMime(rawMime);
        const blob = new Blob(chunksRef.current, { type: baseMime });

        if (blob.size < 64) {
          onLocalError('Recorded audio clip was too short or empty.');
          return;
        }
        if (blob.size > CLIENT_MAX_AUDIO_BYTES) {
          onLocalError('Recorded audio exceeds the 8 MB limit. Try a shorter clip.');
          return;
        }

        try {
          const [base64Data, sha256] = await Promise.all([
            readBlobAsBase64(blob),
            computeSha256Hex(blob),
          ]);
          const previewUrl = URL.createObjectURL(blob);
          const nextClip: ClientAudioAttachment = {
            sourceId: createStableSourceId('aud'),
            fileName: `voice-note-${audiosRef.current.length + 1}.${baseMime.split('/')[1] || 'webm'}`,
            mimeType: baseMime,
            base64Data,
            previewUrl,
            sizeBytes: blob.size,
            durationSeconds: Math.min(elapsedSeconds, CLIENT_MAX_AUDIO_SECONDS),
            sha256,
          };
          onAudiosChange([...audiosRef.current, nextClip].slice(0, CLIENT_MAX_AUDIOS));
        } catch {
          onLocalError('Unable to process recorded audio.');
        }
      };

      recorder.start(250);
      timerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setRecordingSeconds(secs);
        if (secs >= CLIENT_MAX_AUDIO_SECONDS) {
          stopStreamAndTimer();
        }
      }, 500);
    } catch {
      setIsRecording(false);
      onLocalError(
        'Microphone permission was denied or unavailable. You can still upload an audio file.',
      );
    }
  };

  const processAudioFiles = async (files: File[]) => {
    onLocalError(null);
    if (files.length === 0) return;
    if (audios.length + files.length > CLIENT_MAX_AUDIOS) {
      onLocalError(`You can attach up to ${CLIENT_MAX_AUDIOS} audio clips per analysis.`);
      return;
    }

    const additions: ClientAudioAttachment[] = [];
    for (const file of files) {
      const baseMime = normalizeBaseMime(file.type);
      if (!ALLOWED_AUDIO_MIME_TYPES.includes(baseMime)) {
        onLocalError(
          `Unsupported audio type "${file.type || file.name}". Allowed: WebM, WAV, MP3, OGG, MP4, AAC, FLAC.`,
        );
        return;
      }
      if (file.size > CLIENT_MAX_AUDIO_BYTES) {
        onLocalError(`Audio file "${file.name}" exceeds the 8 MB limit.`);
        return;
      }

      const previewUrl = URL.createObjectURL(file);
      const durationSeconds = await readAudioDurationFromUrl(previewUrl);
      if (durationSeconds !== undefined && durationSeconds > CLIENT_MAX_AUDIO_SECONDS) {
        URL.revokeObjectURL(previewUrl);
        onLocalError(
          `Audio duration (${Math.round(durationSeconds)}s) exceeds the ${CLIENT_MAX_AUDIO_SECONDS}-second limit.`,
        );
        return;
      }

      try {
        const [base64Data, sha256] = await Promise.all([
          readBlobAsBase64(file),
          computeSha256Hex(file),
        ]);
        additions.push({
          sourceId: createStableSourceId('aud'),
          fileName: file.name,
          mimeType: baseMime,
          base64Data,
          previewUrl,
          sizeBytes: file.size,
          durationSeconds,
          sha256,
        });
      } catch {
        URL.revokeObjectURL(previewUrl);
        onLocalError(`Unable to read audio file "${file.name}".`);
        return;
      }
    }

    onAudiosChange([...audios, ...additions]);
  };

  const handleAudioFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    await processAudioFiles(files);
  };

  const handleRemoveAudio = (sourceId: string) => {
    const target = audios.find((a) => a.sourceId === sourceId);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    onAudiosChange(audios.filter((a) => a.sourceId !== sourceId));
  };

  const handleClearAllAudios = () => {
    if (isRecording) stopStreamAndTimer();
    audios.forEach((a) => URL.revokeObjectURL(a.previewUrl));
    if (audioUploadRef.current) audioUploadRef.current.value = '';
    onAudiosChange([]);
  };

  const processImageFiles = async (files: File[]) => {
    onLocalError(null);
    if (files.length === 0) return;

    if (images.length + files.length > CLIENT_MAX_IMAGES) {
      onLocalError(`You can attach up to ${CLIENT_MAX_IMAGES} images per analysis.`);
      return;
    }

    const additions: ClientImageAttachment[] = [];
    for (const file of files) {
      const baseMime = normalizeBaseMime(file.type);
      if (!ALLOWED_IMAGE_MIME_TYPES.includes(baseMime)) {
        onLocalError(
          `Unsupported image format "${file.name}". Please upload JPEG, PNG, or WebP.`,
        );
        return;
      }
      if (file.size > CLIENT_MAX_IMAGE_BYTES) {
        onLocalError(`"${file.name}" exceeds the 4 MB per-image limit.`);
        return;
      }
      try {
        const [base64Data, sha256] = await Promise.all([
          readBlobAsBase64(file),
          computeSha256Hex(file),
        ]);
        const previewUrl = URL.createObjectURL(file);
        additions.push({
          sourceId: createStableSourceId('img'),
          fileName: file.name,
          mimeType: baseMime,
          base64Data,
          previewUrl,
          sizeBytes: file.size,
          sha256,
        });
      } catch {
        onLocalError(`Could not read image "${file.name}".`);
        return;
      }
    }

    // Keep stable source IDs without re-indexing earlier items
    onImagesChange([...images, ...additions]);
  };

  const handleImageSelection = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    await processImageFiles(files);
  };

  const handleRemoveImage = (sourceId: string) => {
    const target = images.find((img) => img.sourceId === sourceId);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    onImagesChange(images.filter((img) => img.sourceId !== sourceId));
  };

  const handleClearAllImages = () => {
    images.forEach((img) => URL.revokeObjectURL(img.previewUrl));
    if (imageUploadRef.current) imageUploadRef.current.value = '';
    if (cameraCaptureRef.current) cameraCaptureRef.current.value = '';
    onImagesChange([]);
  };

  const processVideoFiles = async (files: File[]) => {
    onLocalError(null);
    if (files.length === 0) return;

    if (videos.length + files.length > CLIENT_MAX_VIDEOS) {
      onLocalError(`You can attach up to ${CLIENT_MAX_VIDEOS} short videos per analysis.`);
      return;
    }

    const additions: ClientVideoAttachment[] = [];
    for (const file of files) {
      const baseMime = normalizeBaseMime(file.type);
      if (!ALLOWED_VIDEO_MIME_TYPES.includes(baseMime)) {
        onLocalError(
          `Unsupported video format "${file.type || file.name}". Allowed: MP4, WebM, MOV.`,
        );
        return;
      }
      if (file.size > CLIENT_MAX_VIDEO_BYTES) {
        onLocalError(`Video "${file.name}" exceeds the 12 MB size limit.`);
        return;
      }

      const previewUrl = URL.createObjectURL(file);
      const durationSeconds = await readVideoDurationFromUrl(previewUrl);
      if (durationSeconds !== undefined && durationSeconds > CLIENT_MAX_VIDEO_SECONDS) {
        URL.revokeObjectURL(previewUrl);
        onLocalError(
          `Video duration (${Math.round(durationSeconds)}s) exceeds the ${CLIENT_MAX_VIDEO_SECONDS}-second limit.`,
        );
        return;
      }

      try {
        const [base64Data, sha256] = await Promise.all([
          readBlobAsBase64(file),
          computeSha256Hex(file),
        ]);
        additions.push({
          sourceId: createStableSourceId('vid'),
          fileName: file.name,
          mimeType: baseMime,
          base64Data,
          previewUrl,
          sizeBytes: file.size,
          durationSeconds,
          sha256,
        });
      } catch {
        URL.revokeObjectURL(previewUrl);
        onLocalError(`Could not read video "${file.name}".`);
        return;
      }
    }

    onVideosChange([...videos, ...additions]);
  };

  const handleVideoSelection = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    await processVideoFiles(files);
  };

  const handleRemoveVideo = (sourceId: string) => {
    const target = videos.find((v) => v.sourceId === sourceId);
    if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
    onVideosChange(videos.filter((v) => v.sourceId !== sourceId));
  };

  const handleClearAllVideos = () => {
    videos.forEach((v) => URL.revokeObjectURL(v.previewUrl));
    if (videoUploadRef.current) videoUploadRef.current.value = '';
    onVideosChange([]);
  };

  const handleDropZone = async (
    e: DragEvent<HTMLDivElement>,
    kind: 'image' | 'audio' | 'video',
  ) => {
    e.preventDefault();
    setDragZone(null);
    if (isAnalyzing) return;
    const files = Array.from(e.dataTransfer.files ?? []);
    if (kind === 'image') await processImageFiles(files);
    if (kind === 'audio') await processAudioFiles(files);
    if (kind === 'video') await processVideoFiles(files);
  };

  const handleRequestGps = () => {
    onLocalError(null);
    if (!navigator.geolocation) {
      onLocalError(
        'Browser geolocation is unavailable. You can enter a location manually instead.',
      );
      return;
    }

    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setIsLocating(false);
        setShowManualLocation(false);
        onLocationChange({
          mode: 'gps',
          latitude: Number(pos.coords.latitude.toFixed(6)),
          longitude: Number(pos.coords.longitude.toFixed(6)),
          accuracyMeters: Math.round(pos.coords.accuracy),
          treatAsEmergencyLocation: false,
        });
      },
      () => {
        setIsLocating(false);
        onLocalError(
          'Location permission denied or GPS signal unavailable. You can still enter a location manually.',
        );
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 60_000 },
    );
  };

  const handleSaveManualLocation = () => {
    const cleaned = manualLocationDraft.trim();
    if (cleaned.length < 2) {
      onLocalError('Enter at least 2 characters for manual location, or cancel.');
      return;
    }
    onLocalError(null);
    onLocationChange({
      mode: 'manual',
      manualText: cleaned,
      treatAsEmergencyLocation: false,
    });
    setShowManualLocation(false);
  };

  const activeModalitiesCount =
    (text.trim().length > 0 ? 1 : 0) +
    images.length +
    audios.length +
    videos.length +
    (location ? 1 : 0);

  return (
    <section
      id="intake"
      aria-labelledby="intake-heading"
      className="bg-[#0B172B] text-white border border-[#1E3354] rounded-xl p-5 sm:p-8 print:hidden"
    >
      <CaseOverview
        onOpenExample={onOpenExample}
        language={language}
        onPractice={activeModalitiesCount === 0 && !isAnalyzing && !hasResultsOrError ? (message, audio) => {
          if (audio) onAudiosChange([audio]);
          onSimulationModeChange(true);
          onTextChange(message);
          document.getElementById('emergency-message-input')?.focus();
        } : undefined}
      />
      <details className="report-settings">
        <summary>{language === 'hi' ? 'भाषा और विकल्प' : 'Language and settings'}</summary>
      {/* Top Workspace Control Strip (inside Intake, keeping top <header> minimal) */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 mb-5 border-b border-[#1E3354]">
        <div className="flex flex-wrap items-center gap-2">
          {/* Assistance vs Simulation Mode */}
          <div
            role="group"
            aria-label="Operating mode"
            className="inline-flex rounded-lg bg-[#071020] border border-[#24406A] p-0.5"
          >
            <button
              type="button"
              onClick={() => onSimulationModeChange(false)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                !simulationMode
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.realModeLabel}
            </button>
            <button
              type="button"
              onClick={() => onSimulationModeChange(true)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                simulationMode
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.simulationModeLabel}
            </button>
          </div>

          {/* Language EN / HI */}
          <button
            type="button"
            onClick={() => onLanguageChange(language === 'en' ? 'hi' : 'en')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0F203B] hover:bg-[#162C4F] border border-[#24406A] rounded-lg text-slate-200 cursor-pointer"
            aria-label="Switch UI language between English and Hindi"
          >
            <Languages className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
            <span>{language === 'en' ? 'EN · हिंदी' : 'हिंदी · EN'}</span>
          </button>

          {/* Low-Bandwidth Mode */}
          <button
            type="button"
            onClick={() => onLowBandwidthChange(!lowBandwidth)}
            aria-pressed={lowBandwidth}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold border rounded-lg cursor-pointer transition-colors ${
              lowBandwidth
                ? 'bg-teal-900/70 border-teal-500 text-teal-200'
                : 'bg-[#0F203B] hover:bg-[#162C4F] border-[#24406A] text-slate-200'
            }`}
          >
            <Wifi className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
            <span>{t.lightweightModeLabel}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenHelp}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-teal-200 hover:text-white bg-[#0F203B] hover:bg-[#162C4F] border border-[#24406A] rounded-lg cursor-pointer"
        >
          <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.helpAboutButton}</span>
        </button>
      </div>

      </details>
      {/* Simulation Banner */}
      {simulationMode && (
        <div
          role="status"
          data-testid="simulation-mode-banner"
          className="mb-5 rounded-lg bg-amber-950/70 border border-amber-500/70 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t.simulationBanner}</span>
        </div>
      )}

      {/* Multimodal Input Workspace */}
      <div className="report-form space-y-6">
        {/* 1. Text Input */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label htmlFor="emergency-message-input" className="text-sm font-semibold text-white">
              {t.textSectionTitle}
            </label>
            <div className="flex items-center gap-3">
              {text.length > 0 && (
                <button
                  type="button"
                  onClick={() => onTextChange('')}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-1 text-xs text-slate-300 hover:text-white cursor-pointer disabled:opacity-50"
                >
                  <Eraser className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.clearTextButton}</span>
                </button>
              )}
              <span
                className={`font-mono text-xs tabular-nums shrink-0 whitespace-nowrap ${
                  text.length > maxTextLength ? 'text-red-300' : 'text-slate-300'
                }`}
              >
                {text.length.toLocaleString()} / {maxTextLength.toLocaleString()} chars
              </span>
            </div>
          </div>

          <textarea
            id="emergency-message-input"
            name="message"
            rows={4}
            value={text}
            onChange={(e) => onTextChange(e.target.value)}
            maxLength={maxTextLength + 200}
            placeholder={
              language === 'hi'
                ? 'किसी भी भाषा, बोली या अनौपचारिक शैली में संदेश टाइप या पेस्ट करें...'
                : 'For example: Water is coming through the front door. We are upstairs with our neighbour.'
            }
            aria-invalid={Boolean(validationError || apiError)}
            aria-describedby="intake-untrusted-note"
            className="w-full rounded-lg bg-[#071020] border border-[#26416B] focus:border-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-400/30 px-4 py-3.5 text-sm sm:text-base text-white placeholder:text-slate-400 leading-relaxed resize-y min-h-[115px]"
          />

          <p id="intake-untrusted-note" className="text-xs text-slate-300">
            {language === 'hi' ? 'सारांश बनाने पर आपका संदेश और फ़ाइलें Google Gemini को भेजी जाती हैं।' : 'When you create a summary, your message and attachments are sent to Google Gemini.'}
          </p>
        </div>

        <details className="report-attachments">
          <summary>{language === 'hi' ? 'फ़ोटो, आवाज़, वीडियो या स्थान जोड़ें' : 'Add photos, audio, video or a location'} <small>({language === 'hi' ? 'वैकल्पिक' : 'optional'})</small>
            {Boolean(images.length || audios.length || videos.length || location) && <strong> · {images.length + audios.length + videos.length + Number(Boolean(location))} {language === 'hi' ? 'जोड़े गए' : 'added'}</strong>}
          </summary>
        {/* 2–5: Audio, Images, Short Video & Location Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 pt-2 border-t border-[#1E3354]">
          {/* Audio Card */}
          <div id="source-audio" tabIndex={-1}
            onDragOver={(e) => {
              e.preventDefault();
              setDragZone('audio');
            }}
            onDragLeave={() => setDragZone(null)}
            onDrop={(e) => handleDropZone(e, 'audio')}
            className={`bg-[#0F203B] border rounded-lg p-4 space-y-3 transition-colors ${
              dragZone === 'audio' ? 'border-teal-400 bg-[#142B4F]' : 'border-[#233E68]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">{t.audioSectionTitle}</span>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {audios.length}/{CLIENT_MAX_AUDIOS} · 8 MB
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Record or drop audio clips. Vocal tone is never used to infer deception or safety.
            </p>

            <div className="flex flex-wrap gap-2">
              {!isRecording ? (
                <button
                  type="button"
                  onClick={handleStartRecording}
                  disabled={isAnalyzing || audios.length >= CLIENT_MAX_AUDIOS}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15315A] hover:bg-[#1B3E72] border border-[#2C528A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
                >
                  <Mic className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                  <span>{micPermissionPrompted ? 'Record' : 'Record Voice'}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopStreamAndTimer}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-red-700 hover:bg-red-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                >
                  <Square className="w-3.5 h-3.5" aria-hidden="true" />
                  <span className="font-mono tabular-nums">
                    Stop ({formatDurationSeconds(recordingSeconds)})
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => audioUploadRef.current?.click()}
                disabled={isAnalyzing || isRecording || audios.length >= CLIENT_MAX_AUDIOS}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0A1629] hover:bg-[#13294B] border border-[#25406A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
              >
                <FileAudio className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Upload</span>
              </button>

              {audios.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllAudios}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-slate-300 hover:text-red-300 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.clearAudioButton}</span>
                </button>
              )}

              <input
                ref={audioUploadRef}
                type="file"
                accept="audio/webm,audio/wav,audio/mp3,audio/mpeg,audio/ogg,audio/mp4,audio/aac,audio/flac"
                multiple
                onChange={handleAudioFileUpload}
                className="hidden"
                aria-label="Upload audio files"
              />
            </div>

            {audios.length > 0 && (
              <div className="space-y-2 pt-1">
                {audios.map((clip) => (
                  <div
                    key={clip.sourceId}
                    className="bg-[#071020] border border-[#24406A] rounded-lg p-2.5 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-teal-200 truncate">
                        {clip.sourceId} · {clip.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveAudio(clip.sourceId)}
                        disabled={isAnalyzing}
                        aria-label={`Remove audio ${clip.fileName}`}
                        className="text-slate-300 hover:text-red-300 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <audio
                      controls
                      src={clip.previewUrl}
                      className="w-full h-8"
                      aria-label={`Playback ${clip.fileName}`}
                    />
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatBytes(clip.sizeBytes)}
                      {clip.durationSeconds ? ` · ${formatDurationSeconds(clip.durationSeconds)}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Images Card */}
          <div id="source-images" tabIndex={-1}
            onDragOver={(e) => {
              e.preventDefault();
              setDragZone('image');
            }}
            onDragLeave={() => setDragZone(null)}
            onDrop={(e) => handleDropZone(e, 'image')}
            className={`bg-[#0F203B] border rounded-lg p-4 space-y-3 transition-colors ${
              dragZone === 'image' ? 'border-teal-400 bg-[#142B4F]' : 'border-[#233E68]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">{t.imageSectionTitle}</span>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {images.length}/{CLIENT_MAX_IMAGES} · 4 MB
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Drop or upload JPEG, PNG, or WebP photos and screenshots, or use mobile camera capture.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => imageUploadRef.current?.click()}
                disabled={isAnalyzing || images.length >= CLIENT_MAX_IMAGES}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15315A] hover:bg-[#1B3E72] border border-[#2C528A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
              >
                <ImagePlus className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Upload</span>
              </button>

              <button
                type="button"
                onClick={() => cameraCaptureRef.current?.click()}
                disabled={isAnalyzing || images.length >= CLIENT_MAX_IMAGES}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0A1629] hover:bg-[#13294B] border border-[#25406A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
              >
                <Camera className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Camera</span>
              </button>

              {images.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllImages}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-slate-300 hover:text-red-300 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.clearImagesButton}</span>
                </button>
              )}

              <input
                ref={imageUploadRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleImageSelection}
                className="hidden"
                aria-label="Upload image files"
              />
              <input
                ref={cameraCaptureRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleImageSelection}
                className="hidden"
                aria-label="Capture photo with camera"
              />
            </div>

            {images.length > 0 && (
              <div className="grid grid-cols-3 gap-2 pt-1">
                {images.map((img) => (
                  <div
                    key={img.sourceId}
                    className="bg-[#071020] border border-[#24406A] rounded-lg overflow-hidden flex flex-col"
                  >
                    <img
                      src={img.previewUrl}
                      alt={`Attached preview ${img.sourceId}: ${img.fileName}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-14 object-cover"
                    />
                    <div className="p-1.5 flex items-center justify-between gap-1 text-[10px] font-mono">
                      <span className="truncate text-slate-300" title={formatBytes(img.sizeBytes)}>
                        {img.sourceId}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(img.sourceId)}
                        disabled={isAnalyzing}
                        aria-label={`Remove ${img.fileName}`}
                        className="text-slate-300 hover:text-red-300 cursor-pointer shrink-0"
                      >
                        <X className="w-3 h-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Short Video Card */}
          <div id="source-video" tabIndex={-1}
            onDragOver={(e) => {
              e.preventDefault();
              setDragZone('video');
            }}
            onDragLeave={() => setDragZone(null)}
            onDrop={(e) => handleDropZone(e, 'video')}
            className={`bg-[#0F203B] border rounded-lg p-4 space-y-3 transition-colors ${
              dragZone === 'video' ? 'border-teal-400 bg-[#142B4F]' : 'border-[#233E68]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">{t.videoSectionTitle}</span>
              <span className="font-mono text-xs text-slate-300 tabular-nums">
                {videos.length}/{CLIENT_MAX_VIDEOS} · 12 MB
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Drop or upload MP4, WebM, or MOV clips (up to 60s) to inspect visual &amp; spoken context.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => videoUploadRef.current?.click()}
                disabled={isAnalyzing || videos.length >= CLIENT_MAX_VIDEOS}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15315A] hover:bg-[#1B3E72] border border-[#2C528A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
              >
                <Film className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                <span>Upload Video</span>
              </button>

              {videos.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearAllVideos}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-slate-300 hover:text-red-300 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.clearVideosButton}</span>
                </button>
              )}

              <input
                ref={videoUploadRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                multiple
                onChange={handleVideoSelection}
                className="hidden"
                aria-label="Upload short video files"
              />
            </div>

            {videos.length > 0 && (
              <div className="space-y-2 pt-1">
                {videos.map((vid) => (
                  <div
                    key={vid.sourceId}
                    className="bg-[#071020] border border-[#24406A] rounded-lg p-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono text-teal-200 truncate">
                        {vid.sourceId} · {vid.fileName}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleRemoveVideo(vid.sourceId)}
                        disabled={isAnalyzing}
                        aria-label={`Remove video ${vid.fileName}`}
                        className="text-slate-300 hover:text-red-300 cursor-pointer shrink-0"
                      >
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                    <video
                      controls
                      preload="metadata"
                      src={vid.previewUrl}
                      className="w-full max-h-28 rounded bg-black"
                      aria-label={`Preview ${vid.fileName}`}
                    />
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {formatBytes(vid.sizeBytes)}
                      {vid.durationSeconds ? ` · ${formatDurationSeconds(vid.durationSeconds)}` : ''}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Optional Location Card */}
          <div id="source-location" tabIndex={-1} className="bg-[#0F203B] border border-[#233E68] rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white">{t.locationSectionTitle}</span>
              <span className="text-xs text-slate-300">Not required</span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Device GPS is never assumed to equal the incident site unless explicitly confirmed.
            </p>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleRequestGps}
                disabled={isAnalyzing || isLocating}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#15315A] hover:bg-[#1B3E72] border border-[#2C528A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
              >
                {isLocating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <MapPin className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                )}
                <span>{isLocating ? 'Locating...' : 'Share GPS'}</span>
              </button>

              <button
                type="button"
                onClick={() => setShowManualLocation((prev) => !prev)}
                disabled={isAnalyzing}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 hover:text-white bg-[#0A1629] hover:bg-[#13294B] border border-[#25406A] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 min-h-[38px]"
              >
                <span>Manual</span>
              </button>

              {location && (
                <button
                  type="button"
                  onClick={() => onLocationChange(null)}
                  disabled={isAnalyzing}
                  className="inline-flex items-center gap-1 px-2.5 py-2 text-xs text-slate-300 hover:text-red-300 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.clearLocationButton}</span>
                </button>
              )}
            </div>

            {showManualLocation && (
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={manualLocationDraft}
                  onChange={(e) => setManualLocationDraft(e.target.value)}
                  placeholder="Address, landmark..."
                  aria-label="Manual location description"
                  className="flex-1 min-w-0 rounded-lg bg-[#071020] border border-[#26416B] px-3 py-1.5 text-xs text-white placeholder:text-slate-400 focus:border-teal-400 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSaveManualLocation}
                  className="px-3 py-1.5 text-xs font-semibold bg-teal-700 hover:bg-teal-600 text-white rounded-lg cursor-pointer shrink-0"
                >
                  Save
                </button>
              </div>
            )}

            {location && (
              <div className="bg-[#071020] border border-[#24406A] rounded-lg p-3 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-mono text-teal-200 break-words">
                    {location.mode === 'gps'
                      ? `${location.latitude}, ${location.longitude} (±${location.accuracyMeters ?? '?'}m)`
                      : location.manualText}
                  </div>
                  <button
                    type="button"
                    onClick={() => onLocationChange(null)}
                    disabled={isAnalyzing}
                    aria-label="Remove location"
                    className="text-slate-300 hover:text-red-300 cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>

                <label className="flex items-start gap-2 text-[11px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={location.treatAsEmergencyLocation}
                    onChange={(e) =>
                      onLocationChange({
                        ...location,
                        treatAsEmergencyLocation: e.target.checked,
                      })
                    }
                    className="mt-0.5 rounded border-slate-500"
                  />
                  <span>Confirm this is the actual incident location</span>
                </label>
              </div>
            )}
          </div>
        </div>

        </details>
        {/* Stale Results Invalidation Warning */}
        {hasStaleResults && !isAnalyzing && (
          <div
            role="status"
            data-testid="stale-results-banner"
            className="rounded-lg bg-amber-950/70 border border-amber-600 px-4 py-3 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5"
          >
            <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{t.staleResultsNotice}</span>
          </div>
        )}

        {/* Alerts */}
        {validationError && (
          <div
            role="alert"
            className="rounded-lg bg-red-950/70 border border-red-700 px-4 py-3 text-sm text-red-100 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{validationError}</span>
          </div>
        )}

        {apiError && (
          <div
            role="alert"
            className="rounded-lg bg-red-950/70 border border-red-700 px-4 py-3 text-sm text-red-100 flex items-start gap-2.5"
          >
            <ShieldAlert className="w-4 h-4 text-red-300 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{apiError}</span>
          </div>
        )}

        {/* Primary Action Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              data-action="analyze" onClick={onAnalyze}
              disabled={isAnalyzing}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-teal-600 hover:bg-teal-500 disabled:bg-teal-800 disabled:text-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-wait focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 min-h-[44px]"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>{t.analyzingButton}</span>
                </>
              ) : (
                <>
                  <SearchCheck className="w-4 h-4" aria-hidden="true" />
                  <span>{t.analyzeButton}</span>
                </>
              )}
            </button>

            {isAnalyzing && (
              <button
                type="button"
                onClick={onAbortAnalyze}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-red-200 hover:text-white bg-red-950/80 hover:bg-red-900 border border-red-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                <X className="w-4 h-4" aria-hidden="true" />
                <span>Cancel</span>
              </button>
            )}

            {hasResultsOrError && !isAnalyzing && (
              <button
                type="button"
                onClick={onClearResults}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-slate-200 hover:text-white bg-[#10213D] hover:bg-[#172F54] border border-[#274470] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[44px]"
              >
                <Eraser className="w-4 h-4" aria-hidden="true" />
                <span>{t.clearResultsButton}</span>
              </button>
            )}

            <button
              type="button"
              hidden={!activeModalitiesCount && !hasResultsOrError} onClick={onRequestResetAll}
              disabled={isAnalyzing}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 text-sm font-medium text-slate-200 hover:text-white bg-[#10213D] hover:bg-[#172F54] border border-[#274470] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 min-h-[44px]"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{t.resetAllButton}</span>
            </button>
          </div>

          
        </div>
      </div>
    </section>
  );
}
