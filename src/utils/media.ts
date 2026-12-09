export interface ClientImageAttachment {
  sourceId: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
  sizeBytes: number;
  sha256?: string;
}

export interface ClientAudioAttachment {
  sourceId: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
  sizeBytes: number;
  durationSeconds?: number;
  sha256?: string;
}

export interface ClientVideoAttachment {
  sourceId: string;
  fileName: string;
  mimeType: string;
  base64Data: string;
  previewUrl: string;
  sizeBytes: number;
  durationSeconds?: number;
  sha256?: string;
}

export const ALLOWED_IMAGE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/mp3',
  'audio/mpeg',
  'audio/ogg',
  'audio/mp4',
  'audio/aac',
  'audio/flac',
];
export const ALLOWED_VIDEO_MIME_TYPES = [
  'video/mp4',
  'video/webm',
  'video/quicktime',
];

export const CLIENT_MAX_IMAGES = 3;
export const CLIENT_MAX_IMAGE_BYTES = 4 * 1024 * 1024;
export const CLIENT_MAX_AUDIOS = 3;
export const CLIENT_MAX_AUDIO_BYTES = 8 * 1024 * 1024;
export const CLIENT_MAX_AUDIO_SECONDS = 180;
export const CLIENT_MAX_VIDEOS = 2;
export const CLIENT_MAX_VIDEO_BYTES = 12 * 1024 * 1024;
export const CLIENT_MAX_VIDEO_SECONDS = 60;

let stableIdCounter = 0;

export function createStableSourceId(prefix: 'img' | 'aud' | 'vid'): string {
  stableIdCounter += 1;
  return `${prefix}-${stableIdCounter}`;
}

export function normalizeBaseMime(raw: string): string {
  return raw.split(';')[0]?.trim().toLowerCase() ?? '';
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatDurationSeconds(seconds?: number): string {
  if (!seconds || !Number.isFinite(seconds)) return '0:00';
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export async function computeSha256Hex(blob: Blob): Promise<string | undefined> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return undefined;
    const buffer = await blob.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const bytes = Array.from(new Uint8Array(hashBuffer));
    return bytes.map((b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return undefined;
  }
}

export function readBlobAsBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      if (typeof result !== 'string') {
        reject(new Error('Failed to read media file.'));
        return;
      }
      const commaIdx = result.indexOf(',');
      resolve(commaIdx !== -1 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Unable to read selected file.'));
    reader.readAsDataURL(blob);
  });
}

export function readAudioDurationFromUrl(objectUrl: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const audio = document.createElement('audio');
    audio.preload = 'metadata';
    const cleanup = () => {
      audio.onloadedmetadata = null;
      audio.onerror = null;
    };
    audio.onloadedmetadata = () => {
      const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : undefined;
      cleanup();
      resolve(dur);
    };
    audio.onerror = () => {
      cleanup();
      resolve(undefined);
    };
    audio.src = objectUrl;
  });
}

export function readVideoDurationFromUrl(objectUrl: string): Promise<number | undefined> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    const cleanup = () => {
      video.onloadedmetadata = null;
      video.onerror = null;
    };
    video.onloadedmetadata = () => {
      const dur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : undefined;
      cleanup();
      resolve(dur);
    };
    video.onerror = () => {
      cleanup();
      resolve(undefined);
    };
    video.src = objectUrl;
  });
}
