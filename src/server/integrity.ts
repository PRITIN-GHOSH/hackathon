import crypto from 'node:crypto';
import type {
  ContextualScreeningNote,
  InputIntegrityRecord,
  ModalityKind,
} from '../shared/types.ts';

export function sha256Buffer(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export interface HeaderInspectionResult {
  validFormat: boolean;
  corruptReason?: string;
  metadataPresent: boolean;
  metadataSummary: string;
}

const DISALLOWED_TEXT_IN_MEDIA_PREFIXES = [
  '<!doctype',
  '<html',
  '<svg',
  '%pdf-',
  '{"',
  '#!/',
];

function startsWithTextSignature(buf: Buffer): string | null {
  const head = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
  for (const sig of DISALLOWED_TEXT_IN_MEDIA_PREFIXES) {
    if (head.startsWith(sig)) return sig;
  }
  if (buf[0] === 0x4d && buf[1] === 0x5a) {
    return 'PE/EXE (MZ)';
  }
  if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) {
    return 'ELF binary';
  }
  return null;
}

export function inspectMediaHeaderAndMetadata(
  buf: Buffer,
  modality: Exclude<ModalityKind, 'text' | 'location'>,
  mimeType: string,
): HeaderInspectionResult {
  if (buf.length < 12) {
    return {
      validFormat: false,
      corruptReason: `${modality} file is too small (${buf.length} bytes) or truncated.`,
      metadataPresent: false,
      metadataSummary: 'Truncated header',
    };
  }

  const badTextSig = startsWithTextSignature(buf);
  if (badTextSig) {
    return {
      validFormat: false,
      corruptReason: `File payload appears to contain "${badTextSig}" rather than valid ${mimeType} media.`,
      metadataPresent: false,
      metadataSummary: 'Header mismatch',
    };
  }

  if (modality === 'image') {
    if (mimeType === 'image/jpeg') {
      const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
      if (!isJpeg) {
        return {
          validFormat: false,
          corruptReason: 'JPEG magic bytes (FF D8 FF) missing.',
          metadataPresent: false,
          metadataSummary: 'Invalid JPEG header',
        };
      }
      // Inspect neutrally for EXIF / XMP / ICC markers (never assumes missing metadata means fake)
      const headSlice = buf.subarray(0, Math.min(buf.length, 4096));
      const hasExif = headSlice.includes(Buffer.from('Exif\0\0'));
      const hasXmp = headSlice.includes(Buffer.from('http://ns.adobe.com/xap'));
      const markers: string[] = [];
      if (hasExif) markers.push('EXIF');
      if (hasXmp) markers.push('XMP');
      return {
        validFormat: true,
        metadataPresent: markers.length > 0,
        metadataSummary:
          markers.length > 0
            ? `JPEG header valid; container metadata present (${markers.join(', ')})`
            : 'JPEG header valid; camera/EXIF metadata stripped or absent (common on messaging apps)',
      };
    }

    if (mimeType === 'image/png') {
      const isPng =
        buf[0] === 0x89 &&
        buf[1] === 0x50 &&
        buf[2] === 0x4e &&
        buf[3] === 0x47 &&
        buf[4] === 0x0d &&
        buf[5] === 0x0a &&
        buf[6] === 0x1a &&
        buf[7] === 0x0a;
      if (!isPng) {
        return {
          validFormat: false,
          corruptReason: 'PNG signature bytes missing.',
          metadataPresent: false,
          metadataSummary: 'Invalid PNG header',
        };
      }
      const headSlice = buf.subarray(0, Math.min(buf.length, 4096));
      const hasTextChunk =
        headSlice.includes(Buffer.from('tEXt')) ||
        headSlice.includes(Buffer.from('iTXt')) ||
        headSlice.includes(Buffer.from('eXIf'));
      return {
        validFormat: true,
        metadataPresent: hasTextChunk,
        metadataSummary: hasTextChunk
          ? 'PNG signature valid; embedded metadata chunks present'
          : 'PNG signature valid; no ancillary metadata chunks in header (standard for screenshots)',
      };
    }

    if (mimeType === 'image/webp') {
      const isWebp =
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WEBP';
      if (!isWebp) {
        return {
          validFormat: false,
          corruptReason: 'WebP RIFF/WEBP header missing.',
          metadataPresent: false,
          metadataSummary: 'Invalid WebP header',
        };
      }
      const hasExif = buf.subarray(0, Math.min(buf.length, 4096)).includes(Buffer.from('EXIF'));
      return {
        validFormat: true,
        metadataPresent: hasExif,
        metadataSummary: hasExif
          ? 'WebP header valid; EXIF chunk present'
          : 'WebP header valid; metadata absent',
      };
    }
  }

  if (modality === 'video') {
    if (mimeType === 'video/webm') {
      const isEbml = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      if (!isEbml) {
        return {
          validFormat: false,
          corruptReason: 'WebM video EBML signature missing.',
          metadataPresent: false,
          metadataSummary: 'Invalid WebM video header',
        };
      }
      return {
        validFormat: true,
        metadataPresent: true,
        metadataSummary: 'WebM EBML container header verified',
      };
    }

    if (mimeType === 'video/mp4' || mimeType === 'video/quicktime') {
      const hasFtyp = buf.subarray(4, 12).includes(Buffer.from('ftyp'));
      if (!hasFtyp) {
        return {
          validFormat: false,
          corruptReason: `${mimeType} ISO Base Media "ftyp" box missing.`,
          metadataPresent: false,
          metadataSummary: 'Invalid MP4/MOV header',
        };
      }
      const hasMoov = buf.includes(Buffer.from('moov'));
      return {
        validFormat: true,
        metadataPresent: hasMoov,
        metadataSummary: hasMoov
          ? 'ISO BMFF (ftyp + moov) container header verified'
          : 'ISO BMFF (ftyp) header verified; moov metadata box not in leading bytes',
      };
    }
  }

  // Audio checks: verify recognizable container or reject corrupt non-media bytes
  if (modality === 'audio') {
    if (mimeType === 'audio/wav' || mimeType === 'audio/x-wav') {
      const isWav =
        buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
        buf.subarray(8, 12).toString('ascii') === 'WAVE';
      if (!isWav) {
        return {
          validFormat: false,
          corruptReason: 'WAV RIFF/WAVE header missing.',
          metadataPresent: false,
          metadataSummary: 'Invalid WAV header',
        };
      }
      return {
        validFormat: true,
        metadataPresent: true,
        metadataSummary: 'RIFF/WAVE audio header verified',
      };
    }

    if (mimeType === 'audio/ogg') {
      const isOgg = buf.subarray(0, 4).toString('ascii') === 'OggS';
      if (!isOgg) {
        return {
          validFormat: false,
          corruptReason: 'OGG "OggS" header missing.',
          metadataPresent: false,
          metadataSummary: 'Invalid OGG header',
        };
      }
      return {
        validFormat: true,
        metadataPresent: true,
        metadataSummary: 'Ogg container header verified',
      };
    }

    if (mimeType === 'audio/flac') {
      const isFlac = buf.subarray(0, 4).toString('ascii') === 'fLaC';
      if (!isFlac) {
        return {
          validFormat: false,
          corruptReason: 'FLAC "fLaC" header missing.',
          metadataPresent: false,
          metadataSummary: 'Invalid FLAC header',
        };
      }
      return {
        validFormat: true,
        metadataPresent: true,
        metadataSummary: 'FLAC audio header verified',
      };
    }

    if (mimeType === 'audio/webm') {
      const isEbml = buf[0] === 0x1a && buf[1] === 0x45 && buf[2] === 0xdf && buf[3] === 0xa3;
      return {
        validFormat: true,
        metadataPresent: isEbml,
        metadataSummary: isEbml
          ? 'WebM EBML audio header verified'
          : 'WebM audio buffer received; stream segment header absent',
      };
    }

    return {
      validFormat: true,
      metadataPresent: buf.subarray(0, 3).toString('ascii') === 'ID3' || buf.subarray(4, 8).toString('ascii') === 'ftyp',
      metadataSummary: `Audio payload (${mimeType}) passed binary integrity check`,
    };
  }

  return {
    validFormat: false,
    corruptReason: `Unsupported media format (${mimeType}).`,
    metadataPresent: false,
    metadataSummary: 'Unsupported format',
  };
}

export function detectTextSpamOrJunk(text: string): { isSpam: boolean; reason?: string } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { isSpam: true, reason: 'Text contains only whitespace.' };
  }

  // Reject pure single-character floods like "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"
  if (trimmed.length >= 25) {
    const compact = trimmed.replace(/\s+/g, '');
    const uniqueChars = new Set(compact).size;
    if (compact.length >= 25 && uniqueChars <= 2) {
      return {
        isSpam: true,
        reason: 'Text appears to be repetitive character flooding with no semantic content.',
      };
    }
  }

  // Reject pure punctuation/symbol floods with zero alphanumeric or Unicode letters
  const hasLetterOrDigit = /[\p{L}\p{N}]/u.test(trimmed);
  if (!hasLetterOrDigit && trimmed.length >= 8) {
    return {
      isSpam: true,
      reason: 'Text contains only punctuation or symbols with no readable words or numbers.',
    };
  }

  return { isSpam: false };
}

export function mergeGeminiScreeningIntoIntegrity(
  localRecords: InputIntegrityRecord[],
  screeningNotes: ContextualScreeningNote[],
): InputIntegrityRecord[] {
  return localRecords.map((rec) => {
    if (
      rec.technicalValidity === 'rejected_invalid' ||
      rec.technicalValidity === 'rejected_corrupt' ||
      rec.technicalValidity === 'skipped_duplicate'
    ) {
      return rec;
    }

    const note = screeningNotes.find((n) => n.sourceId === rec.sourceId);
    if (!note) {
      return rec;
    }

    const updated: InputIntegrityRecord = {
      ...rec,
      contextualRelevance: note.contextualRelevance,
      notes: [...rec.notes],
    };

    if (note.manipulationOrSyntheticFlag === 'confirmed_synthetic_media') {
      updated.provenance = 'confirmed_synthetic_excluded';
      updated.processingDecision = 'excluded_from_real_evidence';
      updated.notes.push(
        `Gemini screening flagged confirmed synthetic/manipulated media: ${note.rationale}`,
      );
    } else if (note.manipulationOrSyntheticFlag === 'potential_manipulation') {
      updated.provenance = 'potential_manipulation_flagged';
      updated.processingDecision = 'included_with_review_flag';
      updated.notes.push(
        `Potential manipulation flagged for human review: ${note.rationale}`,
      );
    } else if (note.manipulationOrSyntheticFlag === 'ai_assisted_text_or_assistive_speech') {
      // Never auto-reject assistive speech or AI-drafted emergency text!
      updated.processingDecision = 'included_in_fusion';
      updated.notes.push(
        `AI-assisted drafting or assistive speech noted; preserved in analysis (${note.rationale}).`,
      );
    } else if (note.contextualRelevance === 'simulated_or_fictional') {
      updated.processingDecision = 'included_with_review_flag';
      updated.notes.push(`Contextual check: ${note.rationale}`);
    } else {
      updated.notes.push(`Contextual check: ${note.rationale}`);
    }

    return updated;
  });
}
