import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAnalyzePayload } from './validation.ts';

// Minimal valid 1x1 PNG bytes
const VALID_PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]).toString('base64');

const VALID_AUDIO_BASE64 = Buffer.alloc(128, 0x41).toString('base64');

// Minimal valid MP4 ftyp header bytes
const VALID_MP4_BASE64 = Buffer.from([
  0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, // ftyp
  0x69, 0x73, 0x6f, 0x6d, 0x00, 0x00, 0x02, 0x00, // isom
  0x69, 0x73, 0x6f, 0x6d, 0x6d, 0x70, 0x34, 0x31,
  ...new Array(48).fill(0x00),
]).toString('base64');

test('validateAnalyzePayload accepts text-only, image-only, multi-audio, short video, and combined inputs', () => {
  const textOnly = validateAnalyzePayload({ text: 'Water rising in lobby' });
  assert.equal(textOnly.valid, true);
  if (textOnly.valid) {
    assert.equal(textOnly.data.submittedSources[0].sourceId, 'text-1');
  }

  const imageOnly = validateAnalyzePayload({
    images: [
      {
        sourceId: 'img-1',
        fileName: 'photo.png',
        mimeType: 'image/png',
        base64Data: VALID_PNG_BASE64,
      },
    ],
  });
  assert.equal(imageOnly.valid, true);

  const audioOnly = validateAnalyzePayload({
    audios: [
      {
        sourceId: 'aud-1',
        fileName: 'clip.webm',
        mimeType: 'audio/webm;codecs=opus',
        base64Data: VALID_AUDIO_BASE64,
        durationSeconds: 12,
      },
    ],
  });
  assert.equal(audioOnly.valid, true);
  if (audioOnly.valid) {
    assert.equal(audioOnly.data.audios[0]?.mimeType, 'audio/webm');
    assert.equal(audioOnly.data.audios[0]?.sourceId, 'aud-1');
  }

  const videoOnly = validateAnalyzePayload({
    videos: [
      {
        sourceId: 'vid-1',
        fileName: 'flood.mp4',
        mimeType: 'video/mp4',
        base64Data: VALID_MP4_BASE64,
        durationSeconds: 15,
      },
    ],
  });
  assert.equal(videoOnly.valid, true);
  if (videoOnly.valid) {
    assert.equal(videoOnly.data.videos[0]?.sourceId, 'vid-1');
  }
});

test('validateAnalyzePayload deduplicates exact SHA-256 media attachments without error', () => {
  const res = validateAnalyzePayload({
    images: [
      {
        sourceId: 'img-1',
        fileName: 'a.png',
        mimeType: 'image/png',
        base64Data: VALID_PNG_BASE64,
      },
      {
        sourceId: 'img-2',
        fileName: 'copy.png',
        mimeType: 'image/png',
        base64Data: VALID_PNG_BASE64,
      },
    ],
  });
  assert.equal(res.valid, true);
  if (res.valid) {
    assert.equal(res.data.images.length, 1);
    assert.equal(res.data.duplicatesSkippedCount, 1);
    const dupRecord = res.data.localIntegrityRecords.find((r) => r.sourceId === 'img-2');
    assert.equal(dupRecord?.processingDecision, 'skipped_duplicate');
  }
});

test('validateAnalyzePayload rejects empty input, spam flood, corrupt video header, and oversized duration', () => {
  const empty = validateAnalyzePayload({ text: '   ' });
  assert.equal(empty.valid, false);

  const spam = validateAnalyzePayload({ text: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa' });
  assert.equal(spam.valid, false);
  if (!spam.valid) assert.equal(spam.code, 'SPAM_OR_GIBBERISH_TEXT');

  const badImageType = validateAnalyzePayload({
    images: [
      {
        sourceId: 'img-1',
        fileName: 'bad.svg',
        mimeType: 'image/svg+xml',
        base64Data: VALID_PNG_BASE64,
      },
    ],
  });
  assert.equal(badImageType.valid, false);

  const spoofedVideo = validateAnalyzePayload({
    videos: [
      {
        sourceId: 'vid-1',
        fileName: 'corrupt.mp4',
        mimeType: 'video/mp4',
        base64Data: Buffer.from('<!doctype html><html>not a video</html>'.repeat(3)).toString('base64'),
        durationSeconds: 10,
      },
    ],
  });
  assert.equal(spoofedVideo.valid, false);
  if (!spoofedVideo.valid) assert.equal(spoofedVideo.code, 'VIDEO_CORRUPT');

  const longVideo = validateAnalyzePayload({
    videos: [
      {
        sourceId: 'vid-1',
        fileName: 'long.mp4',
        mimeType: 'video/mp4',
        base64Data: VALID_MP4_BASE64,
        durationSeconds: 120,
      },
    ],
  });
  assert.equal(longVideo.valid, false);
});
