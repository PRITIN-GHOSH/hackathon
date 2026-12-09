import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEvidenceGraph } from './graph.ts';
import { validateMultimodalExtraction } from './schema.ts';
import type {
  InputIntegrityRecord,
  MultimodalAnalysisResponse,
  MultimodalGeminiExtraction,
  SubmittedMediaDescriptor,
} from './types.ts';
import {
  applyHumanReviewToAnalysis,
  buildDynamicRescueBrief,
  matchExcerptAgainstSource,
  runVerificationPipeline,
} from './verification.ts';

function buildOpenEndedMultimodalExtraction(): MultimodalGeminiExtraction {
  return {
    detectedIncidentCategories: ['Chemical Odor / Ventilation Concern', 'Possible Mobility Limitation'],
    contextualSummary:
      'Sender states everything is fine in text while audio mentions fumes in the stairwell and an attached photo shows a blocked corridor.',
    inputSources: [
      { sourceId: 'text-1', modality: 'text', label: 'Text Input', summary: 'Short reassuring message.' },
      { sourceId: 'aud-1', modality: 'audio', label: 'Voice Clip', summary: 'Spoken note describing fumes.' },
      { sourceId: 'img-1', modality: 'image', label: 'Photo 1', summary: 'Corridor image.' },
    ],
    transcript: {
      available: true,
      text: 'The stairwell smells strongly of solvent and the exit gate is chained shut.',
      language: 'English',
      uncertaintyFlags: [
        { segment: 'chained shut', reason: 'Background noise partially masks the final word.' },
      ],
      toneDisclaimerNote: 'Vocal tone cannot verify physical safety or truthfulness.',
    },
    expressedReassurance: {
      present: true,
      summary: 'Sender writes that there is nothing to worry about.',
      supportingEvidence: [
        {
          sourceId: 'text-1',
          evidenceType: 'text_quotation',
          excerptOrObservation: 'Nothing to worry about here',
          isDirectObservation: true,
          uncertain: false,
        },
      ],
    },
    explicitRequestsForAssistance: {
      present: false,
      summary: null,
      supportingEvidence: [],
    },
    riskIndicators: [
      {
        id: 'risk-1',
        title: 'Strong chemical fume odor in stairwell',
        description: 'Spoken transcript reports strong solvent fumes in enclosed stairwell.',
        severityAssessment: 'high',
        status: 'active',
        isInferred: false,
        inferenceRationale: null,
        evidence: [
          {
            sourceId: 'aud-1',
            evidenceType: 'transcript_segment',
            excerptOrObservation: 'stairwell smells strongly of solvent',
            isDirectObservation: true,
            uncertain: false,
          },
        ],
      },
      {
        id: 'risk-2',
        title: 'Potentially obstructed exit gate',
        description: 'Audio mentions gate may be chained shut and image shows debris near doorway.',
        severityAssessment: 'critical',
        status: 'active',
        isInferred: false,
        inferenceRationale: null,
        evidence: [
          {
            sourceId: 'aud-1',
            evidenceType: 'transcript_segment',
            excerptOrObservation: 'exit gate is chained shut',
            isDirectObservation: true,
            uncertain: false,
          },
          {
            sourceId: 'img-1',
            evidenceType: 'visual_observation',
            excerptOrObservation: 'Fallen crates stacked across doorway',
            isDirectObservation: true,
            uncertain: false,
          },
        ],
      },
    ],
    potentiallyAffectedIndividuals: [
      {
        description: 'Speaker inside building',
        countEstimate: '1',
        evidence: [
          {
            sourceId: 'text-1',
            evidenceType: 'text_quotation',
            excerptOrObservation: 'Nothing to worry about here',
            isDirectObservation: true,
            uncertain: false,
          },
        ],
      },
    ],
    reportedVulnerabilities: [],
    reportedLocationInformation: {
      providedInContent: false,
      description: null,
      precision: 'unknown',
      deviceLocationMatchesIncident: 'not_applicable',
      evidence: [],
    },
    incidentStatus: 'current',
    contradictions: [
      {
        id: 'contra-1',
        description: 'Text reassurance conflicts with spoken report of solvent fumes and blocked gate.',
        severity: 'high',
        sourceA: {
          sourceId: 'text-1',
          evidenceType: 'text_quotation',
          excerptOrObservation: 'Nothing to worry about here',
          isDirectObservation: true,
          uncertain: false,
        },
        sourceB: {
          sourceId: 'aud-1',
          evidenceType: 'transcript_segment',
          excerptOrObservation: 'stairwell smells strongly of solvent',
          isDirectObservation: true,
          uncertain: false,
        },
      },
    ],
    crossModalRelationships: [
      {
        id: 'cm-1',
        relationshipType: 'contradicts',
        description: 'Reassuring text contradicts spoken fume report.',
        involvedSourceIds: ['text-1', 'aud-1'],
        explanation: 'Text downplays risk while audio reports active chemical fumes.',
      },
      {
        id: 'cm-2',
        relationshipType: 'corroborates',
        description: 'Photo and audio both suggest blocked exit path.',
        involvedSourceIds: ['aud-1', 'img-1'],
        explanation: 'Audio describes chained gate; photo shows doorway obstruction.',
      },
    ],
    reassuranceRiskGap: {
      gapDetected: true,
      gapLevel: 'significant',
      reassuranceSummary: 'Sender says nothing to worry about.',
      realitySummary: 'Strong solvent fumes and blocked exit reported across audio and image.',
      explanation: 'Minimizing text conflicts with spoken and visual obstruction evidence.',
    },
    uncertainties: [
      {
        area: 'Exact gate lock state',
        reason: 'Background noise partially obscured final word in audio.',
        sourceIds: ['aud-1'],
      },
    ],
    missingCriticalInformation: [
      {
        item: 'Exact building address and floor',
        whyItMatters: 'Needed so responders know where to go.',
        priority: 'critical',
      },
    ],
    humanReviewRequirements: [
      {
        targetId: 'risk-2',
        reason: 'Final words in audio had background noise.',
        promptForReviewer: 'Listen to the audio clip to confirm whether the gate is chained shut.',
      },
    ],
    contextualScreeningNotes: [
      {
        sourceId: 'text-1',
        contextualRelevance: 'emergency_relevant',
        manipulationOrSyntheticFlag: 'none_detected',
        rationale: 'Matches coherent emergency communication.',
      },
    ],
    nextBestQuestion: {
      id: 'q-loc-1',
      question: 'Which building floor and nearest stairwell entrance are you near?',
      whyItMatters: 'Responders need exact entry point if main exit is blocked.',
      targetGap: 'Exact location',
    },
    suggestedAttentionCategory: 'Urgent attention suggested',
  };
}

const SUBMITTED_SOURCES: SubmittedMediaDescriptor[] = [
  { sourceId: 'text-1', modality: 'text', label: 'Text Input' },
  { sourceId: 'aud-1', modality: 'audio', label: 'Voice Clip', durationSeconds: 18 },
  { sourceId: 'img-1', modality: 'image', label: 'Photo 1' },
];

test('matchExcerptAgainstSource matches verbatim substrings and rejects absent text', () => {
  const source = 'Nothing to worry about here, waiting downstairs.';
  const hit = matchExcerptAgainstSource(source, 'Nothing to worry about here');
  assert.equal(hit.matched, true);
  assert.equal(hit.exact, true);
  assert.equal(source.slice(hit.startIndex!, hit.endIndex!), 'Nothing to worry about here');

  const miss = matchExcerptAgainstSource(source, 'Roof is on fire');
  assert.equal(miss.matched, false);
});

test('runVerificationPipeline grounds text, transcript, and visual observations and distinguishes AI observation', () => {
  const extraction = buildOpenEndedMultimodalExtraction();
  const report = runVerificationPipeline(extraction, {
    rawText: 'Nothing to worry about here.',
    transcriptText: extraction.transcript.text,
    transcriptUncertainSegments: ['chained shut'],
    submittedSources: SUBMITTED_SOURCES,
  });

  assert.equal(report.effectiveAttentionCategory, 'Urgent attention suggested');
  assert.equal(report.counts.rejectedUnsupported, 0);
  assert.ok(report.counts.evidenceMatched >= 2);
  assert.ok(report.counts.aiObservation >= 1);
  assert.ok(report.counts.interpretationUncertain >= 1);

  const risk2 = report.verifiedRisks.find((r) => r.id === 'risk-2');
  assert.ok(risk2);
  const audioEv = risk2.evidence.find((e) => e.sourceId === 'aud-1');
  assert.equal(audioEv?.verificationState, 'interpretation_uncertain');
  const ruleIds = report.safeNextSteps.map((s) => s.ruleId);
  assert.ok(ruleIds.includes('RULE_IMMEDIATE_112_CONTACT'));
  assert.ok(ruleIds.includes('RULE_CROSS_MODAL_DISCREPANCY_CHECK'));
  assert.ok(ruleIds.includes('RULE_UNCERTAIN_EVIDENCE_REVIEW'));
});

test('Stage 2 rejects claims referencing unsubmitted images, fabricated quotes, and out-of-range video timestamps', () => {
  const extraction = buildOpenEndedMultimodalExtraction();
  extraction.riskIndicators.push({
    id: 'risk-fake',
    title: 'Fabricated media hazard',
    description: 'References non-existent image-9, missing text, and invalid video timestamp',
    severityAssessment: 'critical',
    status: 'active',
    isInferred: false,
    inferenceRationale: null,
    evidence: [
      {
        sourceId: 'img-9',
        evidenceType: 'visual_observation',
        excerptOrObservation: 'Broken window',
        isDirectObservation: true,
        uncertain: false,
      },
      {
        sourceId: 'text-1',
        evidenceType: 'text_quotation',
        excerptOrObservation: 'Non-existent sentence',
        isDirectObservation: true,
        uncertain: false,
      },
      {
        sourceId: 'vid-1',
        evidenceType: 'video_observation',
        excerptOrObservation: 'Sparks from panel',
        isDirectObservation: true,
        uncertain: false,
        timestampRangeSeconds: { start: 40, end: 50 },
      },
    ],
  });

  const report = runVerificationPipeline(extraction, {
    rawText: 'Nothing to worry about here.',
    transcriptText: extraction.transcript.text,
    transcriptUncertainSegments: [],
    submittedSources: [
      ...SUBMITTED_SOURCES,
      { sourceId: 'vid-1', modality: 'video', label: 'Clip 1', durationSeconds: 10 },
    ],
  });

  const fakeRisk = report.verifiedRisks.find((r) => r.id === 'risk-fake');
  assert.equal(fakeRisk?.hasMatchedOrConfirmedEvidence, false);
  assert.equal(report.counts.rejectedUnsupported, 3);
});

test('Stage 2 excludes confirmed synthetic media from real-world evidence while preserving 112 safety guidance', () => {
  const extraction = buildOpenEndedMultimodalExtraction();
  const integrityReport: InputIntegrityRecord[] = [
    {
      sourceId: 'img-1',
      modality: 'image',
      label: 'Photo 1',
      technicalValidity: 'valid',
      contextualRelevance: 'emergency_relevant',
      provenance: 'confirmed_synthetic_excluded',
      processingDecision: 'excluded_from_real_evidence',
      notes: ['Confirmed synthetic image'],
    },
  ];

  const report = runVerificationPipeline(extraction, {
    rawText: 'Nothing to worry about here.',
    transcriptText: extraction.transcript.text,
    transcriptUncertainSegments: [],
    submittedSources: SUBMITTED_SOURCES,
    integrityReport,
  });

  const risk2 = report.verifiedRisks.find((r) => r.id === 'risk-2');
  const imgEv = risk2?.evidence.find((e) => e.sourceId === 'img-1');
  assert.equal(imgEv?.verificationState, 'rejected_unsupported');
  assert.ok(report.safeNextSteps.some((s) => s.ruleId === 'RULE_SYNTHETIC_MEDIA_EXCLUDED'));
});

test('Stage 4 prevents historical/hypothetical incidents with no active risks from escalating to Urgent', () => {
  const extraction = buildOpenEndedMultimodalExtraction();
  extraction.incidentStatus = 'historical';
  extraction.riskIndicators = extraction.riskIndicators.map((r) => ({
    ...r,
    status: 'historical',
  }));

  const report = runVerificationPipeline(extraction, {
    rawText: 'Nothing to worry about here.',
    transcriptText: extraction.transcript.text,
    transcriptUncertainSegments: [],
    submittedSources: SUBMITTED_SOURCES,
  });

  assert.equal(report.effectiveAttentionCategory, 'No explicit danger indicators detected');
  assert.equal(
    report.safeNextSteps.some((s) => s.ruleId === 'RULE_NON_ACTIVE_STATUS_CONFIRMATION'),
    true,
  );
  assert.equal(
    report.safeNextSteps.some((s) => s.ruleId === 'RULE_IMMEDIATE_112_CONTACT'),
    false,
  );
});

test('Stage 6 applyHumanReviewToAnalysis updates risk status, graph, and brief', () => {
  const extraction = buildOpenEndedMultimodalExtraction();
  const initialVerification = runVerificationPipeline(extraction, {
    rawText: 'Nothing to worry about here.',
    transcriptText: extraction.transcript.text,
    transcriptUncertainSegments: ['chained shut'],
    submittedSources: SUBMITTED_SOURCES,
  });
  const initialGraph = buildEvidenceGraph(SUBMITTED_SOURCES, extraction, initialVerification);
  const initialBrief = buildDynamicRescueBrief(
    extraction,
    initialVerification,
    SUBMITTED_SOURCES,
    {},
    { simulationMode: true },
  );

  const initialResponse: MultimodalAnalysisResponse = {
    analysisId: 'test-1',
    analyzedAt: new Date().toISOString(),
    modelUsed: 'gemini-4-hydrogen',
    simulationMode: true,
    submittedSources: SUBMITTED_SOURCES,
    integrityReport: [],
    extraction,
    verification: initialVerification,
    evidenceGraph: initialGraph,
    followUpHistory: [],
    rescueBrief: initialBrief,
    metrics: {
      apiCallCount: 1,
      processingTimeMs: 420,
      invalidInputsRejected: 0,
      duplicateInputsSkipped: 0,
      tokenUsage: { promptTokens: 100, candidatesTokens: 50, totalTokens: 150 },
    },
  };

  const reviewed = applyHumanReviewToAnalysis(
    initialResponse,
    'Nothing to worry about here.',
    {
      'risk-1': { status: 'rejected' },
      'risk-2': {
        status: 'corrected',
        correctedTitle: 'Confirmed obstructed exit gate',
        correctedSeverity: 'critical',
        correctedNote: 'Verified on audio playback',
      },
    },
  );

  assert.equal(reviewed.rescueBrief.simulationMode, true);
  assert.ok(reviewed.rescueBrief.headline.includes('[SIMULATED TRAINING BRIEF]'));
  assert.equal(
    reviewed.rescueBrief.verifiedRiskBullets.some((b) => b.includes('Confirmed obstructed exit gate')),
    true,
  );
  assert.equal(
    reviewed.rescueBrief.verifiedRiskBullets.some((b) => b.includes('chemical fume')),
    false,
  );
  const rejectedGraphNode = reviewed.evidenceGraph.nodes.find((n) => n.targetId === 'risk-1');
  assert.equal(rejectedGraphNode?.verificationState, 'human_rejected');
  assert.ok(reviewed.rescueBrief.humanConfirmationSummary.includes('1 confirmed/edited'));
});

test('validateMultimodalExtraction enforces dynamic schema and rejects invalid attention category', () => {
  const valid = buildOpenEndedMultimodalExtraction();
  assert.equal(validateMultimodalExtraction(valid).valid, true);

  const invalid = { ...valid, suggestedAttentionCategory: 'Invalid Category' };
  assert.equal(validateMultimodalExtraction(invalid).valid, false);
});

test('matched active high-severity evidence overrides a routine follow-up label', () => {
  const extraction = buildOpenEndedMultimodalExtraction();
  extraction.suggestedAttentionCategory = 'Follow-up recommended';
  const report = runVerificationPipeline(extraction, {
    rawText: 'Nothing to worry about here.',
    transcriptText: extraction.transcript.text,
    transcriptUncertainSegments: [], submittedSources: SUBMITTED_SOURCES,
  });
  assert.equal(report.effectiveAttentionCategory, 'Urgent attention suggested');
});
