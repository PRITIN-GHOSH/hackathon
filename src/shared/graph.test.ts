import test from 'node:test';
import assert from 'node:assert/strict';
import { buildEvidenceGraph } from '../shared/graph.ts';
import type { MultimodalGeminiExtraction, SubmittedMediaDescriptor } from '../shared/types.ts';
import { runVerificationPipeline } from '../shared/verification.ts';

test('buildEvidenceGraph creates connected source, evidence, hazard, and contradiction nodes with valid edge references', () => {
  const sources: SubmittedMediaDescriptor[] = [
    { sourceId: 'text-1', modality: 'text', label: 'Text Input' },
  ];

  const extraction: MultimodalGeminiExtraction = {
    detectedIncidentCategories: ['Flooding'],
    contextualSummary: 'Sender says ok but knees in water.',
    inputSources: [{ sourceId: 'text-1', modality: 'text', label: 'Text Input', summary: 'Message' }],
    transcript: {
      available: false,
      text: null,
      language: null,
      uncertaintyFlags: [],
      toneDisclaimerNote: null,
    },
    expressedReassurance: {
      present: true,
      summary: 'Says fine',
      supportingEvidence: [
        {
          sourceId: 'text-1',
          evidenceType: 'text_quotation',
          excerptOrObservation: 'I am fine',
          isDirectObservation: true,
          uncertain: false,
        },
      ],
    },
    explicitRequestsForAssistance: { present: false, summary: null, supportingEvidence: [] },
    riskIndicators: [
      {
        id: 'risk-1',
        title: 'Knee-deep water',
        description: 'Water level up to knees',
        severityAssessment: 'high',
        status: 'active',
        isInferred: false,
        inferenceRationale: null,
        evidence: [
          {
            sourceId: 'text-1',
            evidenceType: 'text_quotation',
            excerptOrObservation: 'water is up to my knees',
            isDirectObservation: true,
            uncertain: false,
          },
        ],
      },
    ],
    potentiallyAffectedIndividuals: [],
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
        id: 'c-1',
        description: 'Fine vs knee-deep water',
        severity: 'high',
        sourceA: {
          sourceId: 'text-1',
          evidenceType: 'text_quotation',
          excerptOrObservation: 'I am fine',
          isDirectObservation: true,
          uncertain: false,
        },
        sourceB: {
          sourceId: 'text-1',
          evidenceType: 'text_quotation',
          excerptOrObservation: 'water is up to my knees',
          isDirectObservation: true,
          uncertain: false,
        },
      },
    ],
    crossModalRelationships: [],
    reassuranceRiskGap: {
      gapDetected: true,
      gapLevel: 'significant',
      reassuranceSummary: 'I am fine',
      realitySummary: 'Water up to knees',
      explanation: 'Significant gap.',
    },
    uncertainties: [],
    missingCriticalInformation: [
      { item: 'Exact address', whyItMatters: 'Dispatch needs location', priority: 'critical' },
    ],
    humanReviewRequirements: [],
    contextualScreeningNotes: [],
    nextBestQuestion: null,
    suggestedAttentionCategory: 'Urgent attention suggested',
  };

  const verification = runVerificationPipeline(extraction, {
    rawText: 'I am fine, water is up to my knees.',
    transcriptText: null,
    transcriptUncertainSegments: [],
    submittedSources: sources,
  });

  const graph = buildEvidenceGraph(sources, extraction, verification);
  assert.ok(graph.nodes.some((n) => n.type === 'source' && n.sourceId === 'text-1'));
  assert.ok(graph.nodes.some((n) => n.type === 'hazard' && n.targetId === 'risk-1'));
  assert.ok(graph.nodes.some((n) => n.type === 'contradiction' && n.targetId === 'c-1'));
  assert.ok(graph.edges.some((e) => e.label === 'Supports'));
  assert.ok(graph.edges.some((e) => e.label === 'Contradicts'));
  assert.ok(graph.edges.some((e) => e.label === 'Derived from'));

  const nodeIds = new Set(graph.nodes.map((n) => n.id));
  for (const edge of graph.edges) {
    assert.ok(nodeIds.has(edge.from), `Missing edge source ${edge.from}`);
    assert.ok(nodeIds.has(edge.to), `Missing edge target ${edge.to}`);
  }
});
