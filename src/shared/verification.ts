import { buildEvidenceGraph } from './graph.ts';
import type {
  DynamicRiskIndicator,
  EvidenceItem,
  EvidenceVerificationState,
  FollowUpRecord,
  HumanReviewMap,
  IncidentStatus,
  InputIntegrityRecord,
  MultimodalAnalysisResponse,
  MultimodalGeminiExtraction,
  RescueBrief,
  SafeNextStepRule,
  SubmittedMediaDescriptor,
  SuggestedAttentionCategory,
  VerificationReport,
  VerificationSummaryCounts,
  VerifiedContradiction,
  VerifiedCrossModalRelationship,
  VerifiedEvidenceItem,
  VerifiedRiskIndicator,
} from './types.ts';

export interface SubstringMatchResult {
  matched: boolean;
  startIndex: number | null;
  endIndex: number | null;
  exact: boolean;
}

function normalizeText(value: string): string {
  return value
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Matches a quoted excerpt directly against original text, transcript, or follow-up response.
 */
export function matchExcerptAgainstSource(
  sourceText: string | null | undefined,
  excerpt: string,
): SubstringMatchResult {
  const cleanExcerpt = excerpt.trim();
  if (!sourceText || !cleanExcerpt) {
    return { matched: false, startIndex: null, endIndex: null, exact: false };
  }

  const exactIdx = sourceText.indexOf(cleanExcerpt);
  if (exactIdx !== -1) {
    return {
      matched: true,
      startIndex: exactIdx,
      endIndex: exactIdx + cleanExcerpt.length,
      exact: true,
    };
  }

  const ciIdx = sourceText.toLowerCase().indexOf(cleanExcerpt.toLowerCase());
  if (ciIdx !== -1) {
    return {
      matched: true,
      startIndex: ciIdx,
      endIndex: ciIdx + cleanExcerpt.length,
      exact: true,
    };
  }

  const normSource = normalizeText(sourceText);
  const normExcerpt = normalizeText(cleanExcerpt);
  if (normExcerpt.length >= 2 && normSource.includes(normExcerpt)) {
    return {
      matched: true,
      startIndex: null,
      endIndex: null,
      exact: false,
    };
  }

  return { matched: false, startIndex: null, endIndex: null, exact: false };
}

export interface SourceVerificationContext {
  rawText: string | null;
  transcriptText: string | null;
  transcriptUncertainSegments: string[];
  submittedSources: SubmittedMediaDescriptor[];
  integrityReport?: InputIntegrityRecord[];
  followUpHistory?: FollowUpRecord[];
  simulationMode?: boolean;
}

function overlapsUncertainSpeech(
  excerpt: string,
  uncertainSegments: string[],
): boolean {
  const normExcerpt = normalizeText(excerpt);
  if (!normExcerpt) return false;
  return uncertainSegments.some((seg) => {
    const normSeg = normalizeText(seg);
    return (
      normSeg.length > 0 &&
      (normExcerpt.includes(normSeg) || normSeg.includes(normExcerpt))
    );
  });
}

function isSourceExcludedByIntegrity(
  sourceId: string,
  integrityReport?: InputIntegrityRecord[],
): boolean {
  if (!integrityReport || integrityReport.length === 0) return false;
  const rec = integrityReport.find((r) => r.sourceId === sourceId);
  return (
    rec?.processingDecision === 'excluded_from_real_evidence' ||
    rec?.processingDecision === 'rejected_pre_api'
  );
}

function validateTimestampAgainstDuration(
  item: EvidenceItem,
  sourceDescriptor?: SubmittedMediaDescriptor,
): string | null {
  if (!item.timestampRangeSeconds) return null;
  const { start, end } = item.timestampRangeSeconds;
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end < start) {
    return 'Timestamp range is malformed.';
  }
  if (
    sourceDescriptor?.durationSeconds !== undefined &&
    Number.isFinite(sourceDescriptor.durationSeconds) &&
    end > sourceDescriptor.durationSeconds + 0.5
  ) {
    return `Cited timestamp (${start.toFixed(1)}s–${end.toFixed(1)}s) exceeds media duration (${Math.round(sourceDescriptor.durationSeconds)}s).`;
  }
  return null;
}

/**
 * Stage 2: Source evidence validation.
 * Validates every EvidenceItem against actual submitted inputs (text, audio transcripts,
 * images, videos, location, or follow-up answers) and separates observation vs inference vs uncertainty.
 */
export function verifyEvidenceItem(
  item: EvidenceItem,
  ctx: SourceVerificationContext,
  isUserConfirmed = false,
  isMarkedUnknown = false,
): VerifiedEvidenceItem {
  if (isSourceExcludedByIntegrity(item.sourceId, ctx.integrityReport)) {
    return {
      ...item,
      verificationState: 'rejected_unsupported',
      verificationNote:
        'Excluded from real-world evidence by Universal Input Integrity Gate.',
      startIndex: null,
      endIndex: null,
    };
  }

  if (item.evidenceType === 'followup_answer') {
    const followUpMatch = (ctx.followUpHistory ?? []).find(
      (f, idx) =>
        item.sourceId === `followup-${idx + 1}` ||
        item.sourceId === f.questionId ||
        (f.responseStatus === 'answered' && f.answerText),
    );
    if (!followUpMatch || followUpMatch.responseStatus !== 'answered' || !followUpMatch.answerText) {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: 'Follow-up reference does not match a recorded follow-up answer.',
        startIndex: null,
        endIndex: null,
      };
    }
    const textMatch = matchExcerptAgainstSource(followUpMatch.answerText, item.excerptOrObservation);
    return {
      ...item,
      verificationState: isUserConfirmed
        ? 'user_confirmed'
        : textMatch.matched
          ? 'evidence_matched'
          : 'ai_inference',
      verificationNote: textMatch.matched
        ? 'Matched directly against user follow-up answer.'
        : 'Derived from user follow-up response.',
      startIndex: null,
      endIndex: null,
    };
  }

  const sourceDescriptor = ctx.submittedSources.find((s) => s.sourceId === item.sourceId);

  if (item.evidenceType === 'text_quotation') {
    if (!sourceDescriptor || sourceDescriptor.modality !== 'text' || !ctx.rawText) {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: 'Text quotation references a text input that was not provided.',
        startIndex: null,
        endIndex: null,
      };
    }

    const match = matchExcerptAgainstSource(ctx.rawText, item.excerptOrObservation);
    if (!match.matched) {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: 'Quoted phrase was not found in the original submitted text.',
        startIndex: null,
        endIndex: null,
      };
    }

    const state: EvidenceVerificationState = isUserConfirmed
      ? 'user_confirmed'
      : isMarkedUnknown || item.uncertain
        ? 'interpretation_uncertain'
        : !item.isDirectObservation
          ? 'ai_inference'
          : 'evidence_matched';

    return {
      ...item,
      verificationState: state,
      verificationNote: match.exact
        ? 'Matched verbatim in original submitted text.'
        : 'Matched after whitespace/punctuation normalization.',
      startIndex: match.startIndex,
      endIndex: match.endIndex,
    };
  }

  if (item.evidenceType === 'transcript_segment') {
    if (!sourceDescriptor || (sourceDescriptor.modality !== 'audio' && sourceDescriptor.modality !== 'video') || !ctx.transcriptText) {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: 'Transcript segment references audio/video or transcript not present.',
        startIndex: null,
        endIndex: null,
      };
    }

    const tsError = validateTimestampAgainstDuration(item, sourceDescriptor);
    if (tsError) {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: tsError,
        startIndex: null,
        endIndex: null,
      };
    }

    const match = matchExcerptAgainstSource(ctx.transcriptText, item.excerptOrObservation);
    if (!match.matched) {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: 'Segment could not be matched against the generated transcript.',
        startIndex: null,
        endIndex: null,
      };
    }

    const speechUncertain =
      isMarkedUnknown ||
      item.uncertain ||
      overlapsUncertainSpeech(item.excerptOrObservation, ctx.transcriptUncertainSegments);

    const state: EvidenceVerificationState = isUserConfirmed
      ? 'user_confirmed'
      : speechUncertain
        ? 'interpretation_uncertain'
        : 'evidence_matched';

    return {
      ...item,
      verificationState: state,
      verificationNote: speechUncertain
        ? 'Matched in transcript, but marked as unclear speech or reviewer unknown.'
        : 'Matched verbatim in generated transcript.',
      startIndex: match.startIndex,
      endIndex: match.endIndex,
    };
  }

  if (item.evidenceType === 'visual_observation') {
    if (!sourceDescriptor || sourceDescriptor.modality !== 'image') {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: `Visual observation references unknown image source (${item.sourceId}).`,
        startIndex: null,
        endIndex: null,
      };
    }

    const state: EvidenceVerificationState = isUserConfirmed
      ? 'user_confirmed'
      : isMarkedUnknown
        ? 'needs_confirmation'
        : item.uncertain
          ? 'interpretation_uncertain'
          : item.isDirectObservation
            ? 'ai_observation'
            : 'ai_inference';

    return {
      ...item,
      verificationState: state,
      verificationNote: isUserConfirmed
        ? `Confirmed by human reviewer against ${sourceDescriptor.label}.`
        : item.isDirectObservation
          ? `Direct AI visual observation linked to ${sourceDescriptor.label}; review image to confirm.`
          : `AI inference linked to ${sourceDescriptor.label}; requires human verification.`,
      startIndex: null,
      endIndex: null,
    };
  }

  if (item.evidenceType === 'video_observation') {
    if (!sourceDescriptor || sourceDescriptor.modality !== 'video') {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: `Video observation references unknown video source (${item.sourceId}).`,
        startIndex: null,
        endIndex: null,
      };
    }

    const tsError = validateTimestampAgainstDuration(item, sourceDescriptor);
    if (tsError) {
      return {
        ...item,
        verificationState: 'rejected_unsupported',
        verificationNote: tsError,
        startIndex: null,
        endIndex: null,
      };
    }

    const state: EvidenceVerificationState = isUserConfirmed
      ? 'user_confirmed'
      : isMarkedUnknown
        ? 'needs_confirmation'
        : item.uncertain
          ? 'interpretation_uncertain'
          : item.isDirectObservation
            ? 'ai_observation'
            : 'ai_inference';

    return {
      ...item,
      verificationState: state,
      verificationNote: isUserConfirmed
        ? `Confirmed by human reviewer against ${sourceDescriptor.label}.`
        : item.isDirectObservation
          ? `AI video observation linked to ${sourceDescriptor.label}${item.timestampRangeSeconds ? ` (${item.timestampRangeSeconds.start.toFixed(1)}s–${item.timestampRangeSeconds.end.toFixed(1)}s)` : ''}.`
          : `AI inference from ${sourceDescriptor.label}; requires human confirmation.`,
      startIndex: null,
      endIndex: null,
    };
  }

  // user_provided_location
  if (!sourceDescriptor || sourceDescriptor.modality !== 'location') {
    return {
      ...item,
      verificationState: 'rejected_unsupported',
      verificationNote: 'Location evidence references location input that was not attached.',
      startIndex: null,
      endIndex: null,
    };
  }

  return {
    ...item,
    verificationState: isUserConfirmed ? 'user_confirmed' : isMarkedUnknown ? 'needs_confirmation' : 'evidence_matched',
    verificationNote: `Grounded in attached ${sourceDescriptor.label}.`,
    startIndex: null,
    endIndex: null,
  };
}

function isNonActiveRiskStatus(status: DynamicRiskIndicator['status']): boolean {
  return (
    status === 'historical' ||
    status === 'hypothetical' ||
    status === 'resolved' ||
    status === 'negated'
  );
}

function isNonActiveIncidentStatus(status: IncidentStatus): boolean {
  return status === 'historical' || status === 'hypothetical' || status === 'resolved';
}

function countVerificationStates(items: VerifiedEvidenceItem[]): VerificationSummaryCounts {
  const counts: VerificationSummaryCounts = {
    totalEvidenceItems: items.length,
    evidenceMatched: 0,
    interpretationUncertain: 0,
    aiObservation: 0,
    aiInference: 0,
    userConfirmed: 0,
    needsConfirmation: 0,
    rejectedUnsupported: 0,
  };

  for (const item of items) {
    switch (item.verificationState) {
      case 'evidence_matched':
        counts.evidenceMatched += 1;
        break;
      case 'interpretation_uncertain':
        counts.interpretationUncertain += 1;
        break;
      case 'ai_observation':
        counts.aiObservation += 1;
        break;
      case 'ai_inference':
        counts.aiInference += 1;
        break;
      case 'user_confirmed':
        counts.userConfirmed += 1;
        break;
      case 'needs_confirmation':
        counts.needsConfirmation += 1;
        break;
      case 'rejected_unsupported':
        counts.rejectedUnsupported += 1;
        break;
    }
  }
  return counts;
}

interface ActionRuleInput {
  effectiveAttentionCategory: SuggestedAttentionCategory;
  effectiveIncidentStatus: IncidentStatus;
  activeVerifiedRisks: VerifiedRiskIndicator[];
  reassuranceGapDetected: boolean;
  hasActiveCrossModalContradiction: boolean;
  locationPrecision: 'exact' | 'approximate' | 'vague' | 'unknown';
  hasUncertaintiesOrInferences: boolean;
  hasDeviceLocationUnconfirmed: boolean;
  hasSyntheticExcludedMedia: boolean;
}

/**
 * Stage 5: Action verification.
 * Evaluates conservative, independently maintained safety rules based purely on verified
 * structural state—never executing unrestricted AI-generated instructions and never
 * matching hardcoded hazard keywords.
 */
export function evaluateConservativeSafetyRules(input: ActionRuleInput): SafeNextStepRule[] {
  const rules: SafeNextStepRule[] = [];
  const isNonActive = isNonActiveIncidentStatus(input.effectiveIncidentStatus);

  if (input.hasSyntheticExcludedMedia) {
    rules.push({
      ruleId: 'RULE_SYNTHETIC_MEDIA_EXCLUDED',
      title: 'Confirm Real-World Situation Independently of Flagged Media',
      action:
        'An attached media item was flagged as confirmed synthetic or manipulated and excluded from verified real-world evidence. Verify conditions through direct human communication; if someone may still be in danger, contact 112 immediately.',
      rationale:
        'Integrity gate isolated confirmed synthetic media while keeping human safety guidance active.',
      priority: 'high',
      triggeredBy: ['Integrity gate synthetic exclusion'],
      validated: true,
    });
  }

  if (isNonActive && input.activeVerifiedRisks.length === 0) {
    rules.push({
      ruleId: 'RULE_NON_ACTIVE_STATUS_CONFIRMATION',
      title: 'Confirm Situation Is Not Currently Ongoing Before Dispatch',
      action:
        `The verified context indicates a ${input.effectiveIncidentStatus} scenario with no confirmed active risks. Verify with the sender that no current emergency exists before initiating emergency dispatch.`,
      rationale:
        'Context validation flagged historical, hypothetical, or resolved status.',
      priority: 'standard',
      triggeredBy: [`incidentStatus=${input.effectiveIncidentStatus}`],
      validated: true,
    });
    return rules;
  }

  if (input.effectiveAttentionCategory === 'Urgent attention suggested') {
    rules.push({
      ruleId: 'RULE_IMMEDIATE_112_CONTACT',
      title: 'Contact Emergency Services (112) Immediately',
      action:
        'Contact India ERSS 112 (or local emergency responders) immediately without waiting for additional AI analysis. Relay only verified observations and confirmed location details.',
      rationale:
        'Verified active risk indicators suggest urgent attention may be required.',
      priority: 'critical',
      triggeredBy: input.activeVerifiedRisks.slice(0, 3).map((r) => r.title),
      validated: true,
    });
  }

  if (input.reassuranceGapDetected && input.activeVerifiedRisks.length > 0) {
    rules.push({
      ruleId: 'RULE_REASSURANCE_GAP_FOLLOWUP',
      title: 'Look Past Reassurance and Ask Direct Factual Questions',
      action:
        'Reassuring phrases appear alongside active risk evidence. Ask concise, concrete questions about immediate physical conditions, exits, and who else is present.',
      rationale:
        'Verified Reassurance–Risk Gap detected between expressed safety and reported circumstances.',
      priority: 'high',
      triggeredBy: ['Reassurance–Risk Gap'],
      validated: true,
    });
  }

  if (input.hasActiveCrossModalContradiction) {
    rules.push({
      ruleId: 'RULE_CROSS_MODAL_DISCREPANCY_CHECK',
      title: 'Clarify Discrepancies Across Submitted Inputs',
      action:
        'Contradictory signals were observed across different sources (text, audio, image, video, or location). Confirm current conditions directly before relying on any single source.',
      rationale:
        'Cross-modal consistency check detected conflicting observations.',
      priority: 'high',
      triggeredBy: ['Cross-modal contradiction'],
      validated: true,
    });
  }

  if (
    (input.locationPrecision === 'vague' || input.locationPrecision === 'unknown') &&
    (input.effectiveAttentionCategory === 'Urgent attention suggested' ||
      input.effectiveAttentionCategory === 'Follow-up recommended')
  ) {
    rules.push({
      ruleId: 'RULE_MISSING_LOCATION_CLARIFICATION',
      title: 'Request Confirmed Location, Landmark, or Exact Coordinates',
      action:
        'Ask the sender for a specific address, building/floor, or nearest recognizable landmark immediately. Do not assume an attached device GPS coordinate is the emergency site unless confirmed.',
      rationale:
        'Verified incident location precision is missing or vague.',
      priority: 'high',
      triggeredBy: [`locationPrecision=${input.locationPrecision}`],
      validated: true,
    });
  } else if (input.hasDeviceLocationUnconfirmed && input.activeVerifiedRisks.length > 0) {
    rules.push({
      ruleId: 'RULE_VERIFY_DEVICE_VS_INCIDENT_LOCATION',
      title: 'Confirm Whether Device GPS Matches the Incident Site',
      action:
        'Confirm whether the person or situation is physically at the attached device coordinates, as the sender may be reporting from or about a different location.',
      rationale:
        'Device GPS location was attached without explicit confirmation that it matches the emergency location.',
      priority: 'standard',
      triggeredBy: ['deviceLocationUnconfirmed'],
      validated: true,
    });
  }

  if (input.hasUncertaintiesOrInferences && input.activeVerifiedRisks.length > 0) {
    rules.push({
      ruleId: 'RULE_UNCERTAIN_EVIDENCE_REVIEW',
      title: 'Confirm Uncertain Speech, Visuals, or AI Inferences',
      action:
        'Some indicators rely on unclear speech, unconfirmed media observations, or AI inference. Use Human Review controls to Confirm, Edit, Reject, or Mark Unknown before sharing externally.',
      rationale:
        'Source verification flagged uncertain or inferred evidence.',
      priority: 'standard',
      triggeredBy: ['uncertain_or_inferred_evidence'],
      validated: true,
    });
  }

  if (
    input.effectiveAttentionCategory === 'Follow-up recommended' ||
    input.effectiveAttentionCategory === 'Urgent attention suggested'
  ) {
    rules.push({
      ruleId: 'RULE_CONSERVATIVE_GENERAL_GUIDANCE',
      title: 'Preserve Two-Way Contact & Avoid Unverified Instructions',
      action:
        'Keep communication concise to preserve phone battery and bandwidth, share only verified facts with responders or trusted contacts, and avoid giving medical diagnoses or specialized rescue advice.',
      rationale:
        'Conservative general emergency coordination principle for verified active concerns.',
      priority: 'standard',
      triggeredBy: [input.effectiveAttentionCategory],
      validated: true,
    });
  }

  if (input.effectiveAttentionCategory === 'Insufficient information') {
    rules.push({
      ruleId: 'RULE_INSUFFICIENT_INFO_CHECKIN',
      title: 'Request Essential Context Before Escalating',
      action:
        'Available inputs do not provide enough verified detail to assess risk. Ask the sender to confirm what is happening, where they are, and whether anyone needs immediate help.',
      rationale:
        'Input lacks sufficient verified evidence to classify active danger or clear safety.',
      priority: 'standard',
      triggeredBy: ['Insufficient information'],
      validated: true,
    });
  }

  if (rules.length === 0) {
    rules.push({
      ruleId: 'RULE_NO_EXPLICIT_DANGER_CHECKIN',
      title: 'Continue Routine Welfare Check if Needed',
      action:
        'No explicit active danger indicators were verified in the submitted inputs. Because absence of indicators never guarantees safety, follow up directly if you still have concern.',
      rationale:
        'Conservative fallback when no explicit active hazards are detected.',
      priority: 'standard',
      triggeredBy: ['No explicit danger indicators detected'],
      validated: true,
    });
  }

  return rules;
}

export function buildDynamicRescueBrief(
  extraction: MultimodalGeminiExtraction,
  verification: VerificationReport,
  submittedSources: SubmittedMediaDescriptor[],
  reviewMap: HumanReviewMap = {},
  options: { simulationMode?: boolean; followUpHistory?: FollowUpRecord[] } = {},
): RescueBrief {
  const activeRisks = verification.verifiedRisks.filter(
    (r) =>
      r.humanReviewStatus !== 'rejected' &&
      !r.nonActiveContext &&
      (r.hasMatchedOrConfirmedEvidence ||
        r.humanReviewStatus === 'confirmed' ||
        r.humanReviewStatus === 'corrected'),
  );

  const categories =
    extraction.detectedIncidentCategories.length > 0
      ? extraction.detectedIncidentCategories
      : ['Unspecified Context'];

  const simulationMode = Boolean(options.simulationMode);
  const headlinePrefix = simulationMode ? '[SIMULATED TRAINING BRIEF] ' : '';
  const headline = `${headlinePrefix}${categories.slice(0, 2).join(' · ')} — ${verification.effectiveAttentionCategory}`;

  const modalitiesIncluded = submittedSources.map((s) => `${s.label} (${s.modality})`);

  const locationSummary = extraction.reportedLocationInformation.description
    ? `${extraction.reportedLocationInformation.description} (${extraction.reportedLocationInformation.precision} precision)`
    : 'No confirmed incident location provided';

  const verifiedRiskBullets = verification.verifiedRisks
    .filter((r) => r.humanReviewStatus !== 'rejected')
    .map((r) => {
      const reviewTag =
        r.humanReviewStatus === 'confirmed'
          ? 'USER CONFIRMED'
          : r.humanReviewStatus === 'corrected'
            ? 'USER EDITED'
            : r.humanReviewStatus === 'unknown'
              ? 'MARKED UNKNOWN'
              : r.hasMatchedOrConfirmedEvidence
                ? 'SOURCE MATCHED'
                : 'AI OBSERVATION / NEEDS CONFIRMATION';
      return `[${reviewTag} · ${r.severityAssessment.toUpperCase()} · ${r.status.toUpperCase()}] ${r.title}: ${r.description}`;
    });

  const affectedIndividualsBullets = extraction.potentiallyAffectedIndividuals.map(
    (ind) => `${ind.description}${ind.countEstimate ? ` (est. ${ind.countEstimate})` : ''}`,
  );

  const vulnerabilityBullets = extraction.reportedVulnerabilities.map((v) => v.vulnerability);

  const uncertaintyBullets = extraction.uncertainties.map(
    (u) => `${u.area}: ${u.reason}`,
  );

  const crossModalNotes = verification.verifiedCrossModal
    .filter((c) => c.sourcesValid)
    .map((c) => `[${c.relationshipType.toUpperCase()}] ${c.description} — ${c.explanation}`);

  const missingInformationBullets = extraction.missingCriticalInformation.map(
    (m) => `[${m.priority.toUpperCase()}] ${m.item}: ${m.whyItMatters}`,
  );

  const followupNotes = (options.followUpHistory ?? []).map((f) => {
    if (f.responseStatus === 'answered') {
      return `Q: ${f.question} -> A: ${f.answerText ?? ''}`;
    }
    if (f.responseStatus === 'unknown') {
      return `Q: ${f.question} -> Marked Unknown`;
    }
    return `Q: ${f.question} -> Skipped`;
  });

  const conflicts = verification.verifiedContradictions.filter(
    item => item.verified && item.humanReviewStatus !== 'rejected',
  );
  const sourceLabel = (id: string) => submittedSources.find(source => source.sourceId === id)?.label ?? id;
  const conflictNotes = conflicts.map(({ sourceA, sourceB }) =>
    sourceLabel(sourceA.sourceId) + ' reported "' + sourceA.excerptOrObservation + '"; ' +
    sourceLabel(sourceB.sourceId) + ' reported "' + sourceB.excerptOrObservation + '".',
  );

  const reviewedCount = Object.values(reviewMap).filter((d) => d.status !== 'pending').length;
  const confirmedCount = Object.values(reviewMap).filter(
    (d) => d.status === 'confirmed' || d.status === 'corrected',
  ).length;
  const rejectedCount = Object.values(reviewMap).filter((d) => d.status === 'rejected').length;
  const unknownCount = Object.values(reviewMap).filter((d) => d.status === 'unknown').length;

  const humanConfirmationSummary =
    reviewedCount > 0
      ? `Human reviewer acted on ${reviewedCount} item(s): ${confirmedCount} confirmed/edited, ${unknownCount} marked unknown, ${rejectedCount} rejected. Real-world incident status remains unconfirmed by automated tooling.`
      : activeRisks.length > 0
        ? 'No items manually confirmed by a human reviewer yet; all findings remain AI-assisted observations matched to submitted sources.'
        : 'Pending human review where uncertainty exists.';

  return {
    headline,
    simulationMode,
    attentionCategory: verification.effectiveAttentionCategory,
    incidentStatus: verification.effectiveIncidentStatus,
    detectedCategories: categories,
    modalitiesIncluded,
    locationSummary,
    contextualSummary: conflictNotes.length
      ? ['Conflicting source accounts:', ...conflictNotes, 'AI summary: ' + extraction.contextualSummary].join(' ')
      : extraction.contextualSummary,
    reassuranceRiskGapSummary: extraction.reassuranceRiskGap.gapDetected
      ? `${extraction.reassuranceRiskGap.explanation} (Gap level: ${extraction.reassuranceRiskGap.gapLevel})`
      : extraction.reassuranceRiskGap.explanation,
    verifiedRiskBullets,
    affectedIndividualsBullets,
    vulnerabilityBullets,
    uncertaintyBullets,
    crossModalNotes,
    missingInformationBullets,
    followupNotes,
    safeNextSteps: verification.safeNextSteps,
    humanConfirmationSummary,
    emergencyNotice:
      'In an active emergency in India, call 112 (Emergency Response Support System, Ministry of Home Affairs, Government of India) immediately without waiting for AI analysis. RescueEcho never guarantees safety or dispatches responders.',
  };
}

/**
 * Runs Stages 2–6 of the multimodal verification pipeline.
 */
export function runVerificationPipeline(
  extraction: MultimodalGeminiExtraction,
  ctx: SourceVerificationContext,
  reviewMap: HumanReviewMap = {},
): VerificationReport {
  const allVerifiedEvidence: VerifiedEvidenceItem[] = [];
  const textEvidenceSpans: VerificationReport['textEvidenceSpans'] = [];
  const transcriptEvidenceSpans: VerificationReport['transcriptEvidenceSpans'] = [];

  const collectAndVerify = (
    item: EvidenceItem,
    role: 'risk' | 'reassurance' | 'assistance' | 'location' | 'contradiction',
    label: string,
    isConfirmedByHuman: boolean,
    isMarkedUnknown = false,
    extra?: { severity?: DynamicRiskIndicator['severityAssessment']; nonActive?: boolean },
  ): VerifiedEvidenceItem => {
    const verified = verifyEvidenceItem(item, ctx, isConfirmedByHuman, isMarkedUnknown);
    allVerifiedEvidence.push(verified);

    if (
      verified.verificationState !== 'rejected_unsupported' &&
      verified.startIndex !== null &&
      verified.endIndex !== null
    ) {
      if (verified.evidenceType === 'text_quotation') {
        textEvidenceSpans.push({
          sourceId: verified.sourceId,
          startIndex: verified.startIndex,
          endIndex: verified.endIndex,
          role,
          label,
          severity: extra?.severity,
          nonActive: extra?.nonActive,
        });
      } else if (verified.evidenceType === 'transcript_segment') {
        transcriptEvidenceSpans.push({
          startIndex: verified.startIndex,
          endIndex: verified.endIndex,
          role:
            verified.verificationState === 'interpretation_uncertain'
              ? 'uncertain_speech'
              : role === 'contradiction'
                ? 'risk'
                : role,
          label,
        });
      }
    }
    return verified;
  };

  if (ctx.transcriptText) {
    for (const flag of extraction.transcript.uncertaintyFlags) {
      const m = matchExcerptAgainstSource(ctx.transcriptText, flag.segment);
      if (m.matched && m.startIndex !== null && m.endIndex !== null) {
        transcriptEvidenceSpans.push({
          startIndex: m.startIndex,
          endIndex: m.endIndex,
          role: 'uncertain_speech',
          label: `Unclear speech: ${flag.reason}`,
        });
      }
    }
  }

  const verifiedReassuranceEvidence = extraction.expressedReassurance.supportingEvidence.map(
    (ev) => collectAndVerify(ev, 'reassurance', 'Expressed reassurance', false),
  );

  const verifiedAssistanceEvidence =
    extraction.explicitRequestsForAssistance.supportingEvidence.map((ev) =>
      collectAndVerify(ev, 'assistance', 'Explicit help request', false),
    );

  const verifiedLocationEvidence = extraction.reportedLocationInformation.evidence.map((ev) =>
    collectAndVerify(ev, 'location', 'Location reference', false),
  );

  const incidentNonActive = isNonActiveIncidentStatus(extraction.incidentStatus);

  const verifiedRisks: VerifiedRiskIndicator[] = extraction.riskIndicators.map((risk) => {
    const review = reviewMap[risk.id];
    const effectiveTitle = review?.correctedTitle?.trim() || risk.title;
    const effectiveSeverity = review?.correctedSeverity || risk.severityAssessment;
    const humanReviewStatus = review?.status ?? 'pending';
    const isConfirmed =
      humanReviewStatus === 'confirmed' || humanReviewStatus === 'corrected';
    const isMarkedUnknown = humanReviewStatus === 'unknown';
    const nonActiveContext =
      incidentNonActive || isNonActiveRiskStatus(risk.status);

    const verifiedEv = risk.evidence.map((ev) =>
      collectAndVerify(ev, 'risk', effectiveTitle, isConfirmed, isMarkedUnknown, {
        severity: effectiveSeverity,
        nonActive: nonActiveContext,
      }),
    );

    const hasMatchedOrConfirmedEvidence =
      isConfirmed ||
      verifiedEv.some(
        (ev) =>
          ev.verificationState === 'evidence_matched' ||
          ev.verificationState === 'user_confirmed' ||
          ev.verificationState === 'ai_observation' ||
          ev.verificationState === 'ai_inference' ||
          ev.verificationState === 'interpretation_uncertain',
      );

    return {
      ...risk,
      title: effectiveTitle,
      severityAssessment: effectiveSeverity,
      evidence: verifiedEv,
      hasMatchedOrConfirmedEvidence,
      nonActiveContext,
      humanReviewStatus,
      humanReviewNote: review?.correctedNote,
    };
  });

  const verifiedContradictions: VerifiedContradiction[] = extraction.contradictions.map((c) => {
    const review = reviewMap[c.id];
    const isConfirmed = review?.status === 'confirmed';
    const isUnknown = review?.status === 'unknown';
    const sourceA = collectAndVerify(c.sourceA, 'contradiction', c.description, isConfirmed, isUnknown);
    const sourceB = collectAndVerify(c.sourceB, 'contradiction', c.description, isConfirmed, isUnknown);
    return {
      id: c.id,
      description: c.description,
      severity: c.severity,
      sourceA,
      sourceB,
      verified:
        sourceA.verificationState !== 'rejected_unsupported' &&
        sourceB.verificationState !== 'rejected_unsupported',
      humanReviewStatus:
        review?.status === 'confirmed' ||
        review?.status === 'rejected' ||
        review?.status === 'unknown'
          ? review.status
          : 'pending',
    };
  });

  const activeValidSourceIds = new Set(
    ctx.submittedSources
      .filter((s) => !isSourceExcludedByIntegrity(s.sourceId, ctx.integrityReport))
      .map((s) => s.sourceId),
  );
  (ctx.followUpHistory ?? []).forEach((f, idx) => {
    if (f.responseStatus === 'answered') {
      activeValidSourceIds.add(`followup-${idx + 1}`);
    }
  });

  const verifiedCrossModal: VerifiedCrossModalRelationship[] =
    extraction.crossModalRelationships.map((rel) => ({
      ...rel,
      sourcesValid:
        rel.involvedSourceIds.length > 0 &&
        rel.involvedSourceIds.every((id) => activeValidSourceIds.has(id)),
    }));

  const activeVerifiedRisks = verifiedRisks.filter(
    (r) =>
      r.humanReviewStatus !== 'rejected' &&
      !r.nonActiveContext &&
      r.hasMatchedOrConfirmedEvidence,
  );

  let effectiveAttentionCategory: SuggestedAttentionCategory =
    extraction.suggestedAttentionCategory;

  const hasCriticalOrHighActive = activeVerifiedRisks.some(
    (r) => r.severityAssessment === 'critical' || r.severityAssessment === 'high',
  );

  if (incidentNonActive && activeVerifiedRisks.length === 0) {
    effectiveAttentionCategory = 'No explicit danger indicators detected';
  } else if (
    hasCriticalOrHighActive
  ) {
    effectiveAttentionCategory = 'Urgent attention suggested';
  } else if (
    activeVerifiedRisks.length === 0 &&
    verifiedRisks.length > 0 &&
    effectiveAttentionCategory === 'Urgent attention suggested'
  ) {
    effectiveAttentionCategory = 'Follow-up recommended';
  }

  const hasActiveCrossModalContradiction =
    verifiedCrossModal.some(
      (rel) => rel.sourcesValid && rel.relationshipType === 'contradicts',
    ) ||
    verifiedContradictions.some(
      (c) => c.verified && c.humanReviewStatus !== 'rejected',
    );

  const counts = countVerificationStates(allVerifiedEvidence);
  const hasUncertaintiesOrInferences =
    counts.interpretationUncertain > 0 ||
    counts.aiObservation > 0 ||
    counts.aiInference > 0 ||
    counts.needsConfirmation > 0 ||
    extraction.uncertainties.length > 0 ||
    activeVerifiedRisks.some((r) => r.isInferred || r.humanReviewStatus === 'unknown');

  const hasSyntheticExcludedMedia = (ctx.integrityReport ?? []).some(
    (r) => r.processingDecision === 'excluded_from_real_evidence',
  );

  const safeNextSteps = evaluateConservativeSafetyRules({
    effectiveAttentionCategory,
    effectiveIncidentStatus: extraction.incidentStatus,
    activeVerifiedRisks,
    reassuranceGapDetected: extraction.reassuranceRiskGap.gapDetected,
    hasActiveCrossModalContradiction,
    locationPrecision: extraction.reportedLocationInformation.precision,
    hasUncertaintiesOrInferences,
    hasDeviceLocationUnconfirmed:
      extraction.reportedLocationInformation.deviceLocationMatchesIncident === 'unconfirmed',
    hasSyntheticExcludedMedia,
  });

  return {
    stagesCompleted: [
      'Stage 1: Structural & Schema Validation',
      'Stage 2: Source Evidence & Timestamp Grounding',
      'Stage 3: Cross-Modal Consistency Check',
      'Stage 4: Context & Temporal Guardrails',
      'Stage 5: Source-Backed Safety Rule Verification',
      'Stage 6: Human Review & Brief Synthesis',
    ],
    effectiveAttentionCategory,
    effectiveIncidentStatus: extraction.incidentStatus,
    counts,
    textEvidenceSpans,
    transcriptEvidenceSpans,
    verifiedRisks,
    verifiedContradictions,
    verifiedCrossModal,
    verifiedReassuranceEvidence,
    verifiedAssistanceEvidence,
    verifiedLocationEvidence,
    safeNextSteps,
    realWorldStatusNote:
      'Automated checks validate structural schema, source-text/transcript matching, timestamp bounds, and attached media references only. Real-world emergency status remains unconfirmed by software.',
    safetyBoundaries: [
      'RescueEcho never claims that corroborating inputs automatically establish real-world truth.',
      'Vocal tone is never used to infer deception or safety, and missing media metadata never implies manipulation.',
      'RescueEcho never diagnoses medical conditions, generates probabilities/deception scores, guarantees safety, or contacts responders automatically.',
    ],
  };
}

export function applyHumanReviewToAnalysis(
  analysis: MultimodalAnalysisResponse,
  rawText: string | null,
  reviewMap: HumanReviewMap,
): MultimodalAnalysisResponse {
  const ctx: SourceVerificationContext = {
    rawText,
    transcriptText: analysis.extraction.transcript.text,
    transcriptUncertainSegments: analysis.extraction.transcript.uncertaintyFlags.map(
      (f) => f.segment,
    ),
    submittedSources: analysis.submittedSources,
    integrityReport: analysis.integrityReport,
    followUpHistory: analysis.followUpHistory,
    simulationMode: analysis.simulationMode,
  };

  const verification = runVerificationPipeline(analysis.extraction, ctx, reviewMap);
  const evidenceGraph = buildEvidenceGraph(
    analysis.submittedSources,
    analysis.extraction,
    verification,
    analysis.integrityReport,
    analysis.followUpHistory,
    reviewMap,
  );
  const rescueBrief = buildDynamicRescueBrief(
    analysis.extraction,
    verification,
    analysis.submittedSources,
    reviewMap,
    {
      simulationMode: analysis.simulationMode,
      followUpHistory: analysis.followUpHistory,
    },
  );

  return {
    ...analysis,
    verification,
    evidenceGraph,
    rescueBrief,
  };
}
