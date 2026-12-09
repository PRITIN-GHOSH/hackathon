import type { RiskSeverityAssessment } from './types.ts';

export type HighlightKind =
  | 'plain'
  | 'urgent-risk'
  | 'risk'
  | 'reassurance'
  | 'assistance'
  | 'location'
  | 'uncertain-speech'
  | 'non-active';

export interface SpanInput {
  startIndex: number;
  endIndex: number;
  role: 'risk' | 'reassurance' | 'assistance' | 'location' | 'contradiction' | 'uncertain_speech';
  label: string;
  severity?: RiskSeverityAssessment;
  nonActive?: boolean;
}

export interface TextSegment {
  text: string;
  kind: HighlightKind;
  label?: string;
}

function getPriority(span: SpanInput): number {
  if (span.nonActive) return 1;
  if (span.role === 'risk' && (span.severity === 'critical' || span.severity === 'high')) return 7;
  if (span.role === 'contradiction') return 6;
  if (span.role === 'risk') return 5;
  if (span.role === 'assistance') return 4;
  if (span.role === 'reassurance') return 3;
  if (span.role === 'location') return 2;
  if (span.role === 'uncertain_speech') return 2;
  return 1;
}

function mapKind(span: SpanInput): HighlightKind {
  if (span.nonActive) return 'non-active';
  if (span.role === 'uncertain_speech') return 'uncertain-speech';
  if (span.role === 'reassurance') return 'reassurance';
  if (span.role === 'assistance') return 'assistance';
  if (span.role === 'location') return 'location';
  if (span.role === 'contradiction') return 'urgent-risk';
  if (span.severity === 'critical' || span.severity === 'high') return 'urgent-risk';
  return 'risk';
}

export function buildHighlightSegments(sourceText: string, spans: SpanInput[]): TextSegment[] {
  if (!sourceText) return [];

  const valid = spans
    .filter(
      (s) =>
        s.startIndex >= 0 &&
        s.endIndex <= sourceText.length &&
        s.startIndex < s.endIndex,
    )
    .sort((a, b) => {
      const pDiff = getPriority(b) - getPriority(a);
      if (pDiff !== 0) return pDiff;
      return b.endIndex - b.startIndex - (a.endIndex - a.startIndex);
    });

  const accepted: Array<{ start: number; end: number; kind: HighlightKind; label: string }> = [];

  for (const span of valid) {
    const overlaps = accepted.some(
      (existing) => span.startIndex < existing.end && span.endIndex > existing.start,
    );
    if (!overlaps) {
      accepted.push({
        start: span.startIndex,
        end: span.endIndex,
        kind: mapKind(span),
        label: span.label,
      });
    }
  }

  accepted.sort((a, b) => a.start - b.start);

  const segments: TextSegment[] = [];
  let cursor = 0;

  for (const item of accepted) {
    if (item.start > cursor) {
      segments.push({ text: sourceText.slice(cursor, item.start), kind: 'plain' });
    }
    segments.push({
      text: sourceText.slice(item.start, item.end),
      kind: item.kind,
      label: item.label,
    });
    cursor = item.end;
  }

  if (cursor < sourceText.length) {
    segments.push({ text: sourceText.slice(cursor), kind: 'plain' });
  }

  return segments;
}
