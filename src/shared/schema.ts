import type {
  ContextualScreeningNote,
  EvidenceItem,
  EvidenceType,
  IncidentStatus,
  ModalityKind,
  MultimodalGeminiExtraction,
  RiskSeverityAssessment,
  RiskStatus,
  SuggestedAttentionCategory,
} from './types.ts';

const MODALITY_KINDS: ReadonlySet<ModalityKind> = new Set([
  'text',
  'audio',
  'image',
  'video',
  'location',
]);

const EVIDENCE_TYPES: ReadonlySet<EvidenceType> = new Set([
  'text_quotation',
  'transcript_segment',
  'visual_observation',
  'video_observation',
  'user_provided_location',
  'followup_answer',
]);

const INCIDENT_STATUSES: ReadonlySet<IncidentStatus> = new Set([
  'current',
  'historical',
  'hypothetical',
  'resolved',
  'unknown',
]);

const RISK_STATUSES: ReadonlySet<RiskStatus> = new Set([
  'active',
  'historical',
  'hypothetical',
  'resolved',
  'negated',
  'uncertain',
]);

const RISK_SEVERITIES: ReadonlySet<RiskSeverityAssessment> = new Set([
  'critical',
  'high',
  'moderate',
  'low',
  'uncertain',
]);

const ATTENTION_CATEGORIES: ReadonlySet<SuggestedAttentionCategory> = new Set([
  'Urgent attention suggested',
  'Follow-up recommended',
  'Insufficient information',
  'No explicit danger indicators detected',
]);

const CONTEXTUAL_RELEVANCE_FLAGS: ReadonlySet<ContextualScreeningNote['contextualRelevance']> = new Set([
  'emergency_relevant',
  'ambiguous_context',
  'simulated_or_fictional',
  'unrelated_or_benign',
]);

const MANIPULATION_FLAGS: ReadonlySet<ContextualScreeningNote['manipulationOrSyntheticFlag']> = new Set([
  'none_detected',
  'potential_manipulation',
  'confirmed_synthetic_media',
  'ai_assisted_text_or_assistive_speech',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isNullableString(value: unknown): value is string | null {
  return value === null || typeof value === 'string';
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isValidSourceIdFormat(id: string): boolean {
  return /^[a-z]+-[a-z0-9-]+$/i.test(id);
}

function validateEvidenceItem(
  item: unknown,
  path: string,
  validSourceIds: ReadonlySet<string> | null,
  errors: string[],
): item is EvidenceItem {
  if (!isRecord(item)) {
    errors.push(`${path} must be an object.`);
    return false;
  }
  if (!isNonEmptyString(item.sourceId)) {
    errors.push(`${path}.sourceId must be a non-empty string.`);
  } else if (
    validSourceIds &&
    !validSourceIds.has(item.sourceId) &&
    !isValidSourceIdFormat(item.sourceId)
  ) {
    errors.push(`${path}.sourceId (${item.sourceId}) has invalid format.`);
  }
  if (!EVIDENCE_TYPES.has(item.evidenceType as EvidenceType)) {
    errors.push(`${path}.evidenceType is invalid.`);
  }
  if (!isNonEmptyString(item.excerptOrObservation)) {
    errors.push(`${path}.excerptOrObservation must be a non-empty string.`);
  }
  if (typeof item.isDirectObservation !== 'boolean') {
    errors.push(`${path}.isDirectObservation must be a boolean.`);
  }
  if (typeof item.uncertain !== 'boolean') {
    errors.push(`${path}.uncertain must be a boolean.`);
  }
  if (item.timestampRangeSeconds !== undefined && item.timestampRangeSeconds !== null) {
    const tr = item.timestampRangeSeconds;
    if (
      !isRecord(tr) ||
      typeof tr.start !== 'number' ||
      typeof tr.end !== 'number' ||
      !Number.isFinite(tr.start) ||
      !Number.isFinite(tr.end) ||
      tr.start < 0 ||
      tr.end < tr.start
    ) {
      errors.push(`${path}.timestampRangeSeconds must have finite start >= 0 and end >= start.`);
    }
  }
  return true;
}

function validateEvidenceArray(
  arr: unknown,
  path: string,
  validSourceIds: ReadonlySet<string> | null,
  errors: string[],
): void {
  if (!Array.isArray(arr)) {
    errors.push(`${path} must be an array.`);
    return;
  }
  arr.forEach((item, idx) => validateEvidenceItem(item, `${path}[${idx}]`, validSourceIds, errors));
}

export function validateMultimodalExtraction(
  raw: unknown,
  validSourceIds?: ReadonlySet<string>,
): { valid: true; data: MultimodalGeminiExtraction } | { valid: false; errors: string[] } {
  const errors: string[] = [];
  const sourceSet = validSourceIds ?? null;

  if (!isRecord(raw)) {
    return { valid: false, errors: ['Root extraction payload must be a JSON object.'] };
  }

  if (!isStringArray(raw.detectedIncidentCategories)) {
    errors.push('detectedIncidentCategories must be an array of strings.');
  }

  if (!isNonEmptyString(raw.contextualSummary)) {
    errors.push('contextualSummary must be a non-empty string.');
  }

  if (!Array.isArray(raw.inputSources)) {
    errors.push('inputSources must be an array.');
  } else {
    raw.inputSources.forEach((src, idx) => {
      if (!isRecord(src)) {
        errors.push(`inputSources[${idx}] must be an object.`);
        return;
      }
      if (!isNonEmptyString(src.sourceId) || !MODALITY_KINDS.has(src.modality as ModalityKind)) {
        errors.push(`inputSources[${idx}] has invalid sourceId or modality.`);
      }
      if (!isNonEmptyString(src.label) || typeof src.summary !== 'string') {
        errors.push(`inputSources[${idx}] requires label and summary.`);
      }
    });
  }

  // Transcript
  const transcript = raw.transcript;
  if (!isRecord(transcript)) {
    errors.push('transcript must be an object.');
  } else {
    if (typeof transcript.available !== 'boolean') {
      errors.push('transcript.available must be a boolean.');
    }
    if (!isNullableString(transcript.text) || !isNullableString(transcript.language)) {
      errors.push('transcript.text and transcript.language must be string or null.');
    }
    if (!Array.isArray(transcript.uncertaintyFlags)) {
      errors.push('transcript.uncertaintyFlags must be an array.');
    } else {
      transcript.uncertaintyFlags.forEach((flag, idx) => {
        if (!isRecord(flag) || !isNonEmptyString(flag.segment) || !isNonEmptyString(flag.reason)) {
          errors.push(`transcript.uncertaintyFlags[${idx}] is invalid.`);
        } else if (flag.sourceId !== undefined && flag.sourceId !== null && typeof flag.sourceId !== 'string') {
          errors.push(`transcript.uncertaintyFlags[${idx}].sourceId must be a string.`);
        }
      });
    }
    if (!isNullableString(transcript.toneDisclaimerNote)) {
      errors.push('transcript.toneDisclaimerNote must be string or null.');
    }
  }

  // Expressed Reassurance
  const reassurance = raw.expressedReassurance;
  if (!isRecord(reassurance)) {
    errors.push('expressedReassurance must be an object.');
  } else {
    if (typeof reassurance.present !== 'boolean' || !isNullableString(reassurance.summary)) {
      errors.push('expressedReassurance.present/summary invalid.');
    }
    validateEvidenceArray(
      reassurance.supportingEvidence,
      'expressedReassurance.supportingEvidence',
      sourceSet,
      errors,
    );
  }

  // Explicit Requests for Assistance
  const assistance = raw.explicitRequestsForAssistance;
  if (!isRecord(assistance)) {
    errors.push('explicitRequestsForAssistance must be an object.');
  } else {
    if (typeof assistance.present !== 'boolean' || !isNullableString(assistance.summary)) {
      errors.push('explicitRequestsForAssistance.present/summary invalid.');
    }
    validateEvidenceArray(
      assistance.supportingEvidence,
      'explicitRequestsForAssistance.supportingEvidence',
      sourceSet,
      errors,
    );
  }

  // Dynamic Risk Indicators
  if (!Array.isArray(raw.riskIndicators)) {
    errors.push('riskIndicators must be an array.');
  } else {
    raw.riskIndicators.forEach((risk, idx) => {
      if (!isRecord(risk)) {
        errors.push(`riskIndicators[${idx}] must be an object.`);
        return;
      }
      if (!isNonEmptyString(risk.id) || !isNonEmptyString(risk.title) || !isNonEmptyString(risk.description)) {
        errors.push(`riskIndicators[${idx}] requires id, title, and description.`);
      }
      if (!RISK_SEVERITIES.has(risk.severityAssessment as RiskSeverityAssessment)) {
        errors.push(`riskIndicators[${idx}].severityAssessment is invalid.`);
      }
      if (!RISK_STATUSES.has(risk.status as RiskStatus)) {
        errors.push(`riskIndicators[${idx}].status is invalid.`);
      }
      if (typeof risk.isInferred !== 'boolean' || !isNullableString(risk.inferenceRationale)) {
        errors.push(`riskIndicators[${idx}].isInferred/inferenceRationale invalid.`);
      }
      validateEvidenceArray(risk.evidence, `riskIndicators[${idx}].evidence`, sourceSet, errors);
    });
  }

  // Affected Individuals
  if (!Array.isArray(raw.potentiallyAffectedIndividuals)) {
    errors.push('potentiallyAffectedIndividuals must be an array.');
  } else {
    raw.potentiallyAffectedIndividuals.forEach((ind, idx) => {
      if (!isRecord(ind) || !isNonEmptyString(ind.description) || !isNullableString(ind.countEstimate)) {
        errors.push(`potentiallyAffectedIndividuals[${idx}] is invalid.`);
        return;
      }
      validateEvidenceArray(ind.evidence, `potentiallyAffectedIndividuals[${idx}].evidence`, sourceSet, errors);
    });
  }

  // Reported Vulnerabilities
  if (!Array.isArray(raw.reportedVulnerabilities)) {
    errors.push('reportedVulnerabilities must be an array.');
  } else {
    raw.reportedVulnerabilities.forEach((v, idx) => {
      if (!isRecord(v) || !isNonEmptyString(v.vulnerability)) {
        errors.push(`reportedVulnerabilities[${idx}] is invalid.`);
        return;
      }
      validateEvidenceArray(v.evidence, `reportedVulnerabilities[${idx}].evidence`, sourceSet, errors);
    });
  }

  // Location Info
  const loc = raw.reportedLocationInformation;
  if (!isRecord(loc)) {
    errors.push('reportedLocationInformation must be an object.');
  } else {
    if (typeof loc.providedInContent !== 'boolean' || !isNullableString(loc.description)) {
      errors.push('reportedLocationInformation.providedInContent/description invalid.');
    }
    if (!['exact', 'approximate', 'vague', 'unknown'].includes(String(loc.precision))) {
      errors.push('reportedLocationInformation.precision invalid.');
    }
    if (
      !['confirmed', 'unconfirmed', 'contradicted', 'not_applicable'].includes(
        String(loc.deviceLocationMatchesIncident),
      )
    ) {
      errors.push('reportedLocationInformation.deviceLocationMatchesIncident invalid.');
    }
    validateEvidenceArray(loc.evidence, 'reportedLocationInformation.evidence', sourceSet, errors);
  }

  // Incident Status
  if (!INCIDENT_STATUSES.has(raw.incidentStatus as IncidentStatus)) {
    errors.push('incidentStatus is invalid.');
  }

  // Contradictions
  if (!Array.isArray(raw.contradictions)) {
    errors.push('contradictions must be an array.');
  } else {
    raw.contradictions.forEach((c, idx) => {
      if (!isRecord(c) || !isNonEmptyString(c.id) || !isNonEmptyString(c.description)) {
        errors.push(`contradictions[${idx}] requires id and description.`);
        return;
      }
      if (!['high', 'moderate', 'low'].includes(String(c.severity))) {
        errors.push(`contradictions[${idx}].severity is invalid.`);
      }
      validateEvidenceItem(c.sourceA, `contradictions[${idx}].sourceA`, sourceSet, errors);
      validateEvidenceItem(c.sourceB, `contradictions[${idx}].sourceB`, sourceSet, errors);
    });
  }

  // Cross-modal relationships
  if (!Array.isArray(raw.crossModalRelationships)) {
    errors.push('crossModalRelationships must be an array.');
  } else {
    raw.crossModalRelationships.forEach((rel, idx) => {
      if (
        !isRecord(rel) ||
        !isNonEmptyString(rel.id) ||
        !isNonEmptyString(rel.description) ||
        !isNonEmptyString(rel.explanation)
      ) {
        errors.push(`crossModalRelationships[${idx}] is invalid.`);
        return;
      }
      if (
        !['corroborates', 'contradicts', 'clarifies', 'context_only', 'single_source'].includes(
          String(rel.relationshipType),
        )
      ) {
        errors.push(`crossModalRelationships[${idx}].relationshipType is invalid.`);
      }
      if (!isStringArray(rel.involvedSourceIds)) {
        errors.push(`crossModalRelationships[${idx}].involvedSourceIds must be a string array.`);
      }
    });
  }

  // Reassurance-Risk Gap
  const gap = raw.reassuranceRiskGap;
  if (!isRecord(gap)) {
    errors.push('reassuranceRiskGap must be an object.');
  } else {
    if (
      typeof gap.gapDetected !== 'boolean' ||
      !['significant', 'moderate', 'none_detected', 'not_applicable'].includes(String(gap.gapLevel)) ||
      !isNullableString(gap.reassuranceSummary) ||
      !isNonEmptyString(gap.realitySummary) ||
      !isNonEmptyString(gap.explanation)
    ) {
      errors.push('reassuranceRiskGap has invalid fields.');
    }
  }

  // Uncertainties
  if (!Array.isArray(raw.uncertainties)) {
    errors.push('uncertainties must be an array.');
  } else {
    raw.uncertainties.forEach((u, idx) => {
      if (!isRecord(u) || !isNonEmptyString(u.area) || !isNonEmptyString(u.reason) || !isStringArray(u.sourceIds)) {
        errors.push(`uncertainties[${idx}] is invalid.`);
      }
    });
  }

  // Missing critical information
  if (!Array.isArray(raw.missingCriticalInformation)) {
    errors.push('missingCriticalInformation must be an array.');
  } else {
    raw.missingCriticalInformation.forEach((m, idx) => {
      if (!isRecord(m) || !isNonEmptyString(m.item) || !isNonEmptyString(m.whyItMatters)) {
        errors.push(`missingCriticalInformation[${idx}] is invalid.`);
        return;
      }
      if (!['critical', 'important', 'helpful'].includes(String(m.priority))) {
        errors.push(`missingCriticalInformation[${idx}].priority is invalid.`);
      }
    });
  }

  // Human review requirements
  if (!Array.isArray(raw.humanReviewRequirements)) {
    errors.push('humanReviewRequirements must be an array.');
  } else {
    raw.humanReviewRequirements.forEach((h, idx) => {
      if (
        !isRecord(h) ||
        !isNonEmptyString(h.targetId) ||
        !isNonEmptyString(h.reason) ||
        !isNonEmptyString(h.promptForReviewer)
      ) {
        errors.push(`humanReviewRequirements[${idx}] is invalid.`);
      }
    });
  }

  // Contextual screening notes (optional from older fixtures, validated if present)
  if (raw.contextualScreeningNotes !== undefined) {
    if (!Array.isArray(raw.contextualScreeningNotes)) {
      errors.push('contextualScreeningNotes must be an array.');
    } else {
      raw.contextualScreeningNotes.forEach((note, idx) => {
        if (
          !isRecord(note) ||
          !isNonEmptyString(note.sourceId) ||
          !CONTEXTUAL_RELEVANCE_FLAGS.has(
            note.contextualRelevance as ContextualScreeningNote['contextualRelevance'],
          ) ||
          !MANIPULATION_FLAGS.has(
            note.manipulationOrSyntheticFlag as ContextualScreeningNote['manipulationOrSyntheticFlag'],
          ) ||
          !isNonEmptyString(note.rationale)
        ) {
          errors.push(`contextualScreeningNotes[${idx}] is invalid.`);
        }
      });
    }
  }

  // Next best question (optional or nullable)
  if (raw.nextBestQuestion !== undefined && raw.nextBestQuestion !== null) {
    const q = raw.nextBestQuestion;
    if (
      !isRecord(q) ||
      !isNonEmptyString(q.id) ||
      !isNonEmptyString(q.question) ||
      !isNonEmptyString(q.whyItMatters) ||
      !isNonEmptyString(q.targetGap)
    ) {
      errors.push('nextBestQuestion must be null or contain id, question, whyItMatters, and targetGap.');
    }
  }

  // Suggested Attention Category
  if (!ATTENTION_CATEGORIES.has(raw.suggestedAttentionCategory as SuggestedAttentionCategory)) {
    errors.push('suggestedAttentionCategory is invalid.');
  }

  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const normalized = raw as unknown as MultimodalGeminiExtraction;
  if (!Array.isArray(normalized.contextualScreeningNotes)) {
    normalized.contextualScreeningNotes = [];
  }
  if (normalized.nextBestQuestion === undefined) {
    normalized.nextBestQuestion = null;
  }

  return { valid: true, data: normalized };
}
