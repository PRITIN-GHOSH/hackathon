import { buildEvidenceGraph } from './graph.ts';
import { buildDynamicRescueBrief, runVerificationPipeline } from './verification.ts';
import type { EvidenceItem, MultimodalAnalysisResponse, MultimodalGeminiExtraction } from './types.ts';

export const exampleText = 'A tree has fallen across the east gate. Two of us are at reception. We haven’t checked the west entrance yet.';

export function openWorkedExample(): MultimodalAnalysisResponse {
  const source = { sourceId: 'text-1', modality: 'text' as const, label: 'Practice message' };
  const quote = (excerptOrObservation: string): EvidenceItem => ({
    sourceId: source.sourceId, evidenceType: 'text_quotation', excerptOrObservation,
    isDirectObservation: true, uncertain: false,
  });
  const westGate = 'Access through the west entrance';
  const extraction: MultimodalGeminiExtraction = {
    detectedIncidentCategories: ['Blocked entrance'],
    contextualSummary: 'A witness reports a tree across the east gate and two people at reception. Access from the west remains unknown.',
    inputSources: [{ ...source, summary: 'Fictional witness report supplied with the example.' }],
    transcript: { available: false, text: null, language: null, uncertaintyFlags: [], toneDisclaimerNote: null },
    expressedReassurance: { present: false, summary: null, supportingEvidence: [] },
    explicitRequestsForAssistance: { present: false, summary: null, supportingEvidence: [] },
    riskIndicators: [{
      id: 'east-gate', title: 'Tree across east gate', description: 'The witness reports an obstruction.',
      severityAssessment: 'moderate', status: 'active', isInferred: false, inferenceRationale: null,
      evidence: [quote('A tree has fallen across the east gate.')],
    }],
    potentiallyAffectedIndividuals: [{ description: 'People at reception', countEstimate: '2', evidence: [quote('Two of us are at reception.')] }],
    reportedVulnerabilities: [],
    reportedLocationInformation: { providedInContent: true, description: 'Reception near the east gate', precision: 'vague',
      deviceLocationMatchesIncident: 'not_applicable', evidence: [quote('Two of us are at reception.')] },
    incidentStatus: 'current', contradictions: [], crossModalRelationships: [],
    reassuranceRiskGap: { gapDetected: false, gapLevel: 'not_applicable', reassuranceSummary: null,
      realitySummary: 'The witness reports a blocked entrance.', explanation: 'The message contains no reassurance.' },
    uncertainties: [{ area: westGate, reason: 'The witness has not checked it.', sourceIds: [source.sourceId] }],
    missingCriticalInformation: [{ item: westGate, whyItMatters: 'Someone approaching the site would need a confirmed entrance.', priority: 'important' }],
    humanReviewRequirements: [], contextualScreeningNotes: [], nextBestQuestion: null, suggestedAttentionCategory: 'Follow-up recommended',
  };
  const verification = runVerificationPipeline(extraction, {
    rawText: exampleText, transcriptText: null, transcriptUncertainSegments: [], submittedSources: [source], simulationMode: true,
  });
  return {
    analysisId: crypto.randomUUID(), analyzedAt: new Date().toISOString(), modelUsed: 'Worked example (offline)',
    simulationMode: true, submittedSources: [source], extraction, verification, followUpHistory: [], integrityReport: [],
    evidenceGraph: buildEvidenceGraph([source], extraction, verification, [], [], {}),
    rescueBrief: buildDynamicRescueBrief(extraction, verification, [source], {}, { simulationMode: true, followUpHistory: [] }),
    metrics: { apiCallCount: 0, processingTimeMs: 0, invalidInputsRejected: 0, duplicateInputsSkipped: 0, tokenUsage: null },
  };
}
