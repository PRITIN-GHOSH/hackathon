import test from 'node:test';
import assert from 'node:assert/strict';
import type { InputIntegrityRecord } from '../shared/types.ts';
import {
  detectTextSpamOrJunk,
  inspectMediaHeaderAndMetadata,
  mergeGeminiScreeningIntoIntegrity,
} from './integrity.ts';

test('inspectMediaHeaderAndMetadata verifies real magic bytes without penalizing missing EXIF metadata', () => {
  const minimalJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, ...new Array(24).fill(0x00)]);
  const jpegResult = inspectMediaHeaderAndMetadata(minimalJpeg, 'image', 'image/jpeg');
  assert.equal(jpegResult.validFormat, true);
  assert.equal(jpegResult.metadataPresent, false);
  assert.ok(jpegResult.metadataSummary.includes('stripped or absent'));

  const exeDisguised = Buffer.from([0x4d, 0x5a, ...new Array(32).fill(0x00)]);
  const badResult = inspectMediaHeaderAndMetadata(exeDisguised, 'audio', 'audio/mp3');
  assert.equal(badResult.validFormat, false);
});

test('detectTextSpamOrJunk allows legitimate Hindi and short urgent messages while blocking repetition floods', () => {
  assert.equal(detectTextSpamOrJunk('बचाओ पानी भर रहा है').isSpam, false);
  assert.equal(detectTextSpamOrJunk('help 112').isSpam, false);
  assert.equal(detectTextSpamOrJunk('xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx').isSpam, true);
  assert.equal(detectTextSpamOrJunk('!!!!????....!!!!').isSpam, true);
});

test('mergeGeminiScreeningIntoIntegrity preserves assistive speech/AI text while isolating confirmed synthetic media', () => {
  const localRecords: InputIntegrityRecord[] = [
    {
      sourceId: 'text-1',
      modality: 'text',
      label: 'Text Message',
      technicalValidity: 'valid',
      contextualRelevance: 'not_screened',
      provenance: 'unverified_standard',
      processingDecision: 'included_in_fusion',
      notes: [],
    },
    {
      sourceId: 'img-1',
      modality: 'image',
      label: 'Photo',
      technicalValidity: 'valid',
      contextualRelevance: 'not_screened',
      provenance: 'metadata_absent',
      processingDecision: 'included_in_fusion',
      notes: [],
    },
  ];

  const merged = mergeGeminiScreeningIntoIntegrity(localRecords, [
    {
      sourceId: 'text-1',
      contextualRelevance: 'emergency_relevant',
      manipulationOrSyntheticFlag: 'ai_assisted_text_or_assistive_speech',
      rationale: 'Clean grammar likely typed with assistive tool.',
    },
    {
      sourceId: 'img-1',
      contextualRelevance: 'emergency_relevant',
      manipulationOrSyntheticFlag: 'confirmed_synthetic_media',
      rationale: 'Clear synthetic compositing artifacts detected.',
    },
  ]);

  assert.equal(merged[0].processingDecision, 'included_in_fusion');
  assert.equal(merged[1].provenance, 'confirmed_synthetic_excluded');
  assert.equal(merged[1].processingDecision, 'excluded_from_real_evidence');
});
