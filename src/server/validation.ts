import type {
  AnalyzeRequestPayload,
  FollowUpRequestPayload,
  InputIntegrityRecord,
  LocationAttachment,
  SubmittedMediaDescriptor,
  UiLanguage,
} from '../shared/types.ts';
import {
  detectTextSpamOrJunk,
  inspectMediaHeaderAndMetadata,
  sha256Buffer,
} from './integrity.ts';
import { metricsStore } from './metrics.ts';

export const MAX_TEXT_LENGTH = 6000;
export const MIN_TEXT_LENGTH = 3;
export const MAX_IMAGES = 3;
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB decoded
export const MAX_AUDIOS = 3;
export const MAX_AUDIO_BYTES = 8 * 1024 * 1024; // 8 MB decoded
export const MAX_AUDIO_DURATION_SECONDS = 180;
export const MAX_VIDEOS = 2;
export const MAX_VIDEO_BYTES = 12 * 1024 * 1024; // 12 MB decoded
export const MAX_VIDEO_DURATION_SECONDS = 60;

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_AUDIO_MIMES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
]);
const ALLOWED_VIDEO_MIMES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export interface NormalizedImageInput {
  sourceId: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  sizeBytes: number;
  sha256: string;
}

export interface NormalizedAudioInput {
  sourceId: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  sizeBytes: number;
  durationSeconds?: number;
  sha256: string;
}

export interface NormalizedVideoInput {
  sourceId: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  sizeBytes: number;
  durationSeconds?: number;
  sha256: string;
}

export interface ValidatedAnalyzeInput {
  text: string | null;
  images: NormalizedImageInput[];
  audios: NormalizedAudioInput[];
  videos: NormalizedVideoInput[];
  location: LocationAttachment | null;
  simulationMode: boolean;
  uiLanguage: UiLanguage;
  submittedSources: SubmittedMediaDescriptor[];
  localIntegrityRecords: InputIntegrityRecord[];
  duplicatesSkippedCount: number;
}

export function normalizeMimeType(rawMime: string): string {
  return rawMime.split(';')[0]?.trim().toLowerCase() ?? '';
}

function stripDataUrlPrefix(input: string): string {
  const commaIdx = input.indexOf(',');
  if (input.startsWith('data:') && commaIdx !== -1) {
    return input.slice(commaIdx + 1).trim();
  }
  return input.trim();
}

function decodeBase64Strict(rawBase64: string): Buffer | null {
  const cleaned = stripDataUrlPrefix(rawBase64).replace(/\s+/g, '');
  if (!cleaned || cleaned.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    return null;
  }
  const buf = Buffer.from(cleaned, 'base64');
  if (buf.length === 0) return null;
  return buf;
}

export function matchesImageMagicBytes(buf: Buffer, mimeType: string): boolean {
  const inspection = inspectMediaHeaderAndMetadata(buf, 'image', mimeType);
  return inspection.validFormat;
}

function sanitizeText(raw: string): string {
  return raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

function sanitizeSourceId(rawId: unknown, fallback: string, usedIds: Set<string>): string {
  const candidate = typeof rawId === 'string' ? rawId.trim().toLowerCase() : '';
  const validFormat = /^[a-z][a-z0-9-]{2,31}$/.test(candidate);
  const chosen = validFormat && !usedIds.has(candidate) ? candidate : fallback;
  let finalId = chosen;
  let counter = 2;
  while (usedIds.has(finalId)) {
    finalId = `${fallback}-${counter}`;
    counter += 1;
  }
  usedIds.add(finalId);
  return finalId;
}

export function validateAnalyzePayload(
  rawBody: unknown,
  options: { trackMetrics?: boolean } = {},
): { valid: true; data: ValidatedAnalyzeInput } | { valid: false; error: string; code: string } {
  const reject = (error: string, code: string) => {
    if (options.trackMetrics) {
      metricsStore.incrementInvalidRejected(1);
    }
    return { valid: false as const, error, code };
  };

  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return reject('Request body must be a JSON object.', 'INVALID_BODY');
  }

  const body = rawBody as Partial<AnalyzeRequestPayload> & {
    audio?: NonNullable<AnalyzeRequestPayload['audios']>[number] | null;
  };
  const submittedSources: SubmittedMediaDescriptor[] = [];
  const localIntegrityRecords: InputIntegrityRecord[] = [];
  const usedSourceIds = new Set<string>();
  const seenMediaHashes = new Map<string, string>();
  let duplicatesSkippedCount = 0;

  // 1. Text
  let cleanText: string | null = null;
  if (body.text !== undefined && body.text !== null) {
    if (typeof body.text !== 'string') {
      return reject('Text input must be a string.', 'INVALID_TEXT_TYPE');
    }
    const sanitized = sanitizeText(body.text);
    if (sanitized.length > MAX_TEXT_LENGTH) {
      return reject(
        `Text input exceeds maximum ${MAX_TEXT_LENGTH.toLocaleString()} characters.`,
        'TEXT_TOO_LONG',
      );
    }
    if (sanitized.length > 0) {
      const spamCheck = detectTextSpamOrJunk(sanitized);
      if (spamCheck.isSpam) {
        return reject(
          spamCheck.reason || 'Text input did not contain intelligible semantic content.',
          'SPAM_OR_GIBBERISH_TEXT',
        );
      }
      cleanText = sanitized;
    }
  }

  // 2. Images
  const normalizedImages: NormalizedImageInput[] = [];
  if (body.images !== undefined && body.images !== null) {
    if (!Array.isArray(body.images)) {
      return reject('images must be an array.', 'INVALID_IMAGES_TYPE');
    }
    if (body.images.length > MAX_IMAGES) {
      return reject(
        `You can attach at most ${MAX_IMAGES} images per analysis.`,
        'TOO_MANY_IMAGES',
      );
    }

    for (let i = 0; i < body.images.length; i += 1) {
      const img = body.images[i];
      if (!img || typeof img !== 'object') {
        return reject(`Image #${i + 1} is invalid.`, 'INVALID_IMAGE_ITEM');
      }
      const mimeType = normalizeMimeType(String(img.mimeType ?? ''));
      if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
        return reject(
          `Unsupported image type "${mimeType || 'unknown'}". Allowed types: JPEG, PNG, WebP.`,
          'UNSUPPORTED_IMAGE_TYPE',
        );
      }
      if (typeof img.base64Data !== 'string') {
        return reject(`Image #${i + 1} data is missing.`, 'MISSING_IMAGE_DATA');
      }

      const decoded = decodeBase64Strict(img.base64Data);
      if (!decoded) {
        return reject(`Image #${i + 1} contains invalid base64 data.`, 'INVALID_IMAGE_BASE64');
      }
      if (decoded.length > MAX_IMAGE_BYTES) {
        return reject(
          `Image #${i + 1} exceeds the 4 MB size limit.`,
          'IMAGE_TOO_LARGE',
        );
      }

      const header = inspectMediaHeaderAndMetadata(decoded, 'image', mimeType);
      if (!header.validFormat) {
        return reject(
          header.corruptReason || `Image #${i + 1} header does not match ${mimeType}.`,
          'IMAGE_HEADER_MISMATCH',
        );
      }

      const sourceId = sanitizeSourceId(img.sourceId, `image-${i + 1}`, usedSourceIds);
      const safeName = sanitizeText(String(img.fileName || `Image ${i + 1}`)).slice(0, 80) || `Image ${i + 1}`;
      const sha256 = sha256Buffer(decoded);
      const duplicateOf = seenMediaHashes.get(sha256);

      if (duplicateOf) {
        duplicatesSkippedCount += 1;
        localIntegrityRecords.push({
          sourceId,
          modality: 'image',
          label: safeName,
          mimeType,
          sizeBytes: decoded.length,
          sha256,
          metadataSummary: header.metadataSummary,
          technicalValidity: 'skipped_duplicate',
          contextualRelevance: 'not_screened',
          provenance: header.metadataPresent ? 'metadata_present' : 'metadata_absent',
          processingDecision: 'skipped_duplicate',
          notes: [`Exact SHA-256 duplicate of ${duplicateOf}; skipped redundant AI payload.`],
        });
        continue;
      }

      seenMediaHashes.set(sha256, sourceId);
      normalizedImages.push({
        sourceId,
        fileName: safeName,
        mimeType,
        base64Data: decoded.toString('base64'),
        sizeBytes: decoded.length,
        sha256,
      });
      submittedSources.push({
        sourceId,
        modality: 'image',
        label: safeName,
        mimeType,
        sizeBytes: decoded.length,
        sha256,
      });
      localIntegrityRecords.push({
        sourceId,
        modality: 'image',
        label: safeName,
        mimeType,
        sizeBytes: decoded.length,
        sha256,
        metadataSummary: header.metadataSummary,
        technicalValidity: 'valid',
        contextualRelevance: 'not_screened',
        provenance: header.metadataPresent ? 'metadata_present' : 'metadata_absent',
        processingDecision: 'included_in_fusion',
        notes: [header.metadataSummary],
      });
    }
  }

  // 3. Audios (array + legacy single audio compatibility)
  const rawAudios = Array.isArray(body.audios)
    ? body.audios
    : body.audio
      ? [body.audio]
      : [];
  const normalizedAudios: NormalizedAudioInput[] = [];
  if (rawAudios.length > MAX_AUDIOS) {
    return reject(
      `You can attach at most ${MAX_AUDIOS} audio clips per analysis.`,
      'TOO_MANY_AUDIOS',
    );
  }

  for (let i = 0; i < rawAudios.length; i += 1) {
    const audio = rawAudios[i];
    if (!audio || typeof audio !== 'object' || Array.isArray(audio)) {
      return reject(`Audio #${i + 1} payload must be an object.`, 'INVALID_AUDIO_OBJECT');
    }
    const mimeType = normalizeMimeType(String(audio.mimeType ?? ''));
    if (!ALLOWED_AUDIO_MIMES.has(mimeType)) {
      return reject(
        `Unsupported audio type "${mimeType || 'unknown'}". Allowed: WebM, WAV, MP3, OGG, MP4, AAC, FLAC.`,
        'UNSUPPORTED_AUDIO_TYPE',
      );
    }
    if (typeof audio.base64Data !== 'string') {
      return reject(`Audio #${i + 1} data is missing.`, 'MISSING_AUDIO_DATA');
    }
    const decoded = decodeBase64Strict(audio.base64Data);
    if (!decoded || decoded.length < 64) {
      return reject(`Audio #${i + 1} is empty or malformed.`, 'INVALID_AUDIO_DATA');
    }
    if (decoded.length > MAX_AUDIO_BYTES) {
      return reject(`Audio #${i + 1} exceeds the 8 MB size limit.`, 'AUDIO_TOO_LARGE');
    }
    if (audio.durationSeconds !== undefined) {
      if (
        typeof audio.durationSeconds !== 'number' ||
        !Number.isFinite(audio.durationSeconds) ||
        audio.durationSeconds <= 0 ||
        audio.durationSeconds > MAX_AUDIO_DURATION_SECONDS
      ) {
        return reject(
          `Audio duration must be between 1 and ${MAX_AUDIO_DURATION_SECONDS} seconds.`,
          'AUDIO_DURATION_INVALID',
        );
      }
    }

    const geminiMime = mimeType === 'audio/x-wav' ? 'audio/wav' : mimeType;
    const header = inspectMediaHeaderAndMetadata(decoded, 'audio', geminiMime);
    if (!header.validFormat) {
      return reject(
        header.corruptReason || `Audio #${i + 1} failed container integrity check.`,
        'AUDIO_CORRUPT',
      );
    }

    const sourceId = sanitizeSourceId(audio.sourceId, `audio-${i + 1}`, usedSourceIds);
    const safeName = sanitizeText(String(audio.fileName || `Voice Audio ${i + 1}`)).slice(0, 80) || `Voice Audio ${i + 1}`;
    const sha256 = sha256Buffer(decoded);
    const duplicateOf = seenMediaHashes.get(sha256);

    if (duplicateOf) {
      duplicatesSkippedCount += 1;
      localIntegrityRecords.push({
        sourceId,
        modality: 'audio',
        label: safeName,
        mimeType: geminiMime,
        sizeBytes: decoded.length,
        durationSeconds: audio.durationSeconds,
        sha256,
        metadataSummary: header.metadataSummary,
        technicalValidity: 'skipped_duplicate',
        contextualRelevance: 'not_screened',
        provenance: header.metadataPresent ? 'metadata_present' : 'metadata_absent',
        processingDecision: 'skipped_duplicate',
        notes: [`Exact SHA-256 duplicate of ${duplicateOf}; skipped redundant AI payload.`],
      });
      continue;
    }

    seenMediaHashes.set(sha256, sourceId);
    normalizedAudios.push({
      sourceId,
      fileName: safeName,
      mimeType: geminiMime,
      base64Data: decoded.toString('base64'),
      sizeBytes: decoded.length,
      durationSeconds: audio.durationSeconds,
      sha256,
    });
    submittedSources.push({
      sourceId,
      modality: 'audio',
      label: safeName,
      mimeType: geminiMime,
      sizeBytes: decoded.length,
      durationSeconds: audio.durationSeconds,
      sha256,
    });
    localIntegrityRecords.push({
      sourceId,
      modality: 'audio',
      label: safeName,
      mimeType: geminiMime,
      sizeBytes: decoded.length,
      durationSeconds: audio.durationSeconds,
      sha256,
      metadataSummary: header.metadataSummary,
      technicalValidity: 'valid',
      contextualRelevance: 'not_screened',
      provenance: header.metadataPresent ? 'metadata_present' : 'metadata_absent',
      processingDecision: 'included_in_fusion',
      notes: [header.metadataSummary],
    });
  }

  // 4. Videos
  const normalizedVideos: NormalizedVideoInput[] = [];
  if (body.videos !== undefined && body.videos !== null) {
    if (!Array.isArray(body.videos)) {
      return reject('videos must be an array.', 'INVALID_VIDEOS_TYPE');
    }
    if (body.videos.length > MAX_VIDEOS) {
      return reject(
        `You can attach at most ${MAX_VIDEOS} short videos per analysis.`,
        'TOO_MANY_VIDEOS',
      );
    }

    for (let i = 0; i < body.videos.length; i += 1) {
      const video = body.videos[i];
      if (!video || typeof video !== 'object') {
        return reject(`Video #${i + 1} is invalid.`, 'INVALID_VIDEO_ITEM');
      }
      const mimeType = normalizeMimeType(String(video.mimeType ?? ''));
      if (!ALLOWED_VIDEO_MIMES.has(mimeType)) {
        return reject(
          `Unsupported video type "${mimeType || 'unknown'}". Allowed: MP4, WebM, MOV.`,
          'UNSUPPORTED_VIDEO_TYPE',
        );
      }
      if (typeof video.base64Data !== 'string') {
        return reject(`Video #${i + 1} data is missing.`, 'MISSING_VIDEO_DATA');
      }
      const decoded = decodeBase64Strict(video.base64Data);
      if (!decoded || decoded.length < 64) {
        return reject(`Video #${i + 1} is empty or malformed.`, 'INVALID_VIDEO_DATA');
      }
      if (decoded.length > MAX_VIDEO_BYTES) {
        return reject(`Video #${i + 1} exceeds the 12 MB size limit.`, 'VIDEO_TOO_LARGE');
      }
      if (video.durationSeconds !== undefined) {
        if (
          typeof video.durationSeconds !== 'number' ||
          !Number.isFinite(video.durationSeconds) ||
          video.durationSeconds <= 0 ||
          video.durationSeconds > MAX_VIDEO_DURATION_SECONDS
        ) {
          return reject(
            `Video duration must be between 1 and ${MAX_VIDEO_DURATION_SECONDS} seconds.`,
            'VIDEO_DURATION_INVALID',
          );
        }
      }

      const header = inspectMediaHeaderAndMetadata(decoded, 'video', mimeType);
      if (!header.validFormat) {
        return reject(
          header.corruptReason || `Video #${i + 1} failed container signature verification.`,
          'VIDEO_CORRUPT',
        );
      }

      const sourceId = sanitizeSourceId(video.sourceId, `video-${i + 1}`, usedSourceIds);
      const safeName = sanitizeText(String(video.fileName || `Short Video ${i + 1}`)).slice(0, 80) || `Short Video ${i + 1}`;
      const sha256 = sha256Buffer(decoded);
      const duplicateOf = seenMediaHashes.get(sha256);

      if (duplicateOf) {
        duplicatesSkippedCount += 1;
        localIntegrityRecords.push({
          sourceId,
          modality: 'video',
          label: safeName,
          mimeType,
          sizeBytes: decoded.length,
          durationSeconds: video.durationSeconds,
          sha256,
          metadataSummary: header.metadataSummary,
          technicalValidity: 'skipped_duplicate',
          contextualRelevance: 'not_screened',
          provenance: header.metadataPresent ? 'metadata_present' : 'metadata_absent',
          processingDecision: 'skipped_duplicate',
          notes: [`Exact SHA-256 duplicate of ${duplicateOf}; skipped redundant AI payload.`],
        });
        continue;
      }

      seenMediaHashes.set(sha256, sourceId);
      normalizedVideos.push({
        sourceId,
        fileName: safeName,
        mimeType,
        base64Data: decoded.toString('base64'),
        sizeBytes: decoded.length,
        durationSeconds: video.durationSeconds,
        sha256,
      });
      submittedSources.push({
        sourceId,
        modality: 'video',
        label: safeName,
        mimeType,
        sizeBytes: decoded.length,
        durationSeconds: video.durationSeconds,
        sha256,
      });
      localIntegrityRecords.push({
        sourceId,
        modality: 'video',
        label: safeName,
        mimeType,
        sizeBytes: decoded.length,
        durationSeconds: video.durationSeconds,
        sha256,
        metadataSummary: header.metadataSummary,
        technicalValidity: 'valid',
        contextualRelevance: 'not_screened',
        provenance: header.metadataPresent ? 'metadata_present' : 'metadata_absent',
        processingDecision: 'included_in_fusion',
        notes: [header.metadataSummary],
      });
    }
  }

  // 5. Optional Location
  let normalizedLocation: LocationAttachment | null = null;
  if (body.location !== undefined && body.location !== null) {
    const loc = body.location;
    if (typeof loc !== 'object' || Array.isArray(loc)) {
      return reject('Location attachment must be an object.', 'INVALID_LOCATION');
    }
    if (loc.mode !== 'gps' && loc.mode !== 'manual') {
      return reject('Location mode must be gps or manual.', 'INVALID_LOCATION_MODE');
    }
    if (loc.mode === 'gps') {
      if (
        typeof loc.latitude !== 'number' ||
        !Number.isFinite(loc.latitude) ||
        loc.latitude < -90 ||
        loc.latitude > 90 ||
        typeof loc.longitude !== 'number' ||
        !Number.isFinite(loc.longitude) ||
        loc.longitude < -180 ||
        loc.longitude > 180
      ) {
        return reject('GPS coordinates are out of range.', 'INVALID_GPS');
      }
      normalizedLocation = {
        mode: 'gps',
        latitude: Number(loc.latitude.toFixed(6)),
        longitude: Number(loc.longitude.toFixed(6)),
        accuracyMeters:
          typeof loc.accuracyMeters === 'number' && Number.isFinite(loc.accuracyMeters)
            ? Math.round(loc.accuracyMeters)
            : undefined,
        treatAsEmergencyLocation: Boolean(loc.treatAsEmergencyLocation),
      };
      submittedSources.push({
        sourceId: 'location-1',
        modality: 'location',
        label: 'Attached Device GPS',
      });
      localIntegrityRecords.push({
        sourceId: 'location-1',
        modality: 'location',
        label: 'Attached Device GPS',
        technicalValidity: 'valid',
        contextualRelevance: 'not_screened',
        provenance: 'unverified_standard',
        processingDecision: 'included_in_fusion',
        notes: [
          normalizedLocation.treatAsEmergencyLocation
            ? 'User confirmed device GPS corresponds to incident site'
            : 'Device GPS attached without confirmation that it matches incident site',
        ],
      });
    } else {
      const manual = sanitizeText(String(loc.manualText ?? '')).slice(0, 300);
      if (manual.length < 2) {
        return reject(
          'Manual location text must be at least 2 characters.',
          'LOCATION_TOO_SHORT',
        );
      }
      normalizedLocation = {
        mode: 'manual',
        manualText: manual,
        treatAsEmergencyLocation: Boolean(loc.treatAsEmergencyLocation),
      };
      submittedSources.push({
        sourceId: 'location-1',
        modality: 'location',
        label: 'Manual Location Note',
      });
      localIntegrityRecords.push({
        sourceId: 'location-1',
        modality: 'location',
        label: 'Manual Location Note',
        technicalValidity: 'valid',
        contextualRelevance: 'not_screened',
        provenance: 'unverified_standard',
        processingDecision: 'included_in_fusion',
        notes: ['User-provided manual location note'],
      });
    }
  }

  const hasMedia =
    normalizedImages.length > 0 ||
    normalizedAudios.length > 0 ||
    normalizedVideos.length > 0;

  if (cleanText !== null && cleanText.length < MIN_TEXT_LENGTH && !hasMedia) {
    return reject(
      `Please enter at least ${MIN_TEXT_LENGTH} characters of text, or attach audio, image, or video.`,
      'INPUT_TOO_SHORT',
    );
  }

  if (cleanText === null && !hasMedia) {
    return reject(
      'Provide text, voice audio, photo/screenshot, or short video to run analysis.',
      'EMPTY_MULTIMODAL_INPUT',
    );
  }

  if (cleanText !== null) {
    const textDescriptor: SubmittedMediaDescriptor = {
      sourceId: 'text-1',
      modality: 'text',
      label: 'Text Message',
    };
    submittedSources.unshift(textDescriptor);
    localIntegrityRecords.unshift({
      sourceId: 'text-1',
      modality: 'text',
      label: 'Text Message',
      sizeBytes: Buffer.byteLength(cleanText, 'utf8'),
      technicalValidity: 'valid',
      contextualRelevance: 'not_screened',
      provenance: 'unverified_standard',
      processingDecision: 'included_in_fusion',
      notes: [`${cleanText.length} characters passed local structural screening`],
    });
  }

  if (options.trackMetrics && duplicatesSkippedCount > 0) {
    metricsStore.incrementDuplicatesSkipped(duplicatesSkippedCount);
  }

  return {
    valid: true,
    data: {
      text: cleanText,
      images: normalizedImages,
      audios: normalizedAudios,
      videos: normalizedVideos,
      location: normalizedLocation,
      simulationMode: Boolean(body.simulationMode),
      uiLanguage: body.uiLanguage === 'hi' ? 'hi' : 'en',
      submittedSources,
      localIntegrityRecords,
      duplicatesSkippedCount,
    },
  };
}

export function validateFollowUpPayload(
  rawBody: unknown,
): { valid: true; data: FollowUpRequestPayload } | { valid: false; error: string; code: string } {
  if (!rawBody || typeof rawBody !== 'object' || Array.isArray(rawBody)) {
    return { valid: false, error: 'Follow-up payload must be a JSON object.', code: 'INVALID_BODY' };
  }
  const body = rawBody as Partial<FollowUpRequestPayload>;
  if (!body.previousAnalysis || typeof body.previousAnalysis !== 'object') {
    return { valid: false, error: 'previousAnalysis is required.', code: 'MISSING_PREVIOUS_ANALYSIS' };
  }
  if (typeof body.questionId !== 'string' || !body.questionId.trim()) {
    return { valid: false, error: 'questionId is required.', code: 'MISSING_QUESTION_ID' };
  }
  if (typeof body.question !== 'string' || !body.question.trim()) {
    return { valid: false, error: 'question is required.', code: 'MISSING_QUESTION' };
  }
  if (!['answered', 'skipped', 'unknown'].includes(String(body.responseStatus))) {
    return { valid: false, error: 'responseStatus must be answered, skipped, or unknown.', code: 'INVALID_STATUS' };
  }
  let cleanAnswer: string | undefined;
  if (body.responseStatus === 'answered') {
    if (typeof body.answerText !== 'string' || body.answerText.trim().length < 1) {
      return { valid: false, error: 'Answer text cannot be empty.', code: 'EMPTY_FOLLOWUP_ANSWER' };
    }
    cleanAnswer = sanitizeText(body.answerText).slice(0, 1500);
  }

  return {
    valid: true,
    data: {
      previousAnalysis: body.previousAnalysis,
      rawText: typeof body.rawText === 'string' ? sanitizeText(body.rawText) : null,
      questionId: body.questionId.trim().slice(0, 80),
      question: body.question.trim().slice(0, 400),
      responseStatus: body.responseStatus as FollowUpRequestPayload['responseStatus'],
      answerText: cleanAnswer,
      reviewMap: body.reviewMap ?? {},
      uiLanguage: body.uiLanguage === 'hi' ? 'hi' : 'en',
    },
  };
}
