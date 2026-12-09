export type ModalityKind = 'text' | 'audio' | 'image' | 'video' | 'location';

export type UiLanguage = 'en' | 'hi';

export type EvidenceType =
  | 'text_quotation'
  | 'transcript_segment'
  | 'visual_observation'
  | 'video_observation'
  | 'user_provided_location'
  | 'followup_answer';

export type IncidentStatus =
  | 'current'
  | 'historical'
  | 'hypothetical'
  | 'resolved'
  | 'unknown';

export type RiskStatus =
  | 'active'
  | 'historical'
  | 'hypothetical'
  | 'resolved'
  | 'negated'
  | 'uncertain';

export type RiskSeverityAssessment =
  | 'critical'
  | 'high'
  | 'moderate'
  | 'low'
  | 'uncertain';

export type SuggestedAttentionCategory =
  | 'Urgent attention suggested'
  | 'Follow-up recommended'
  | 'Insufficient information'
  | 'No explicit danger indicators detected';

export interface TimestampRange {
  start: number;
  end: number;
}

export interface EvidenceItem {
  sourceId: string;
  evidenceType: EvidenceType;
  excerptOrObservation: string;
  isDirectObservation: boolean;
  uncertain: boolean;
  timestampRangeSeconds?: TimestampRange | null;
}

export interface InputSourceSummary {
  sourceId: string;
  modality: ModalityKind;
  label: string;
  summary: string;
}

export interface TranscriptUncertaintyFlag {
  segment: string;
  reason: string;
  sourceId?: string;
}

export interface TranscriptExtraction {
  available: boolean;
  text: string | null;
  language: string | null;
  uncertaintyFlags: TranscriptUncertaintyFlag[];
  toneDisclaimerNote: string | null;
}

export interface DynamicRiskIndicator {
  id: string;
  title: string;
  description: string;
  severityAssessment: RiskSeverityAssessment;
  status: RiskStatus;
  isInferred: boolean;
  inferenceRationale: string | null;
  evidence: EvidenceItem[];
}

export interface AffectedIndividual {
  description: string;
  countEstimate: string | null;
  evidence: EvidenceItem[];
}

export interface ReportedVulnerability {
  vulnerability: string;
  evidence: EvidenceItem[];
}

export interface ReportedLocationInformation {
  providedInContent: boolean;
  description: string | null;
  precision: 'exact' | 'approximate' | 'vague' | 'unknown';
  deviceLocationMatchesIncident:
    | 'confirmed'
    | 'unconfirmed'
    | 'contradicted'
    | 'not_applicable';
  evidence: EvidenceItem[];
}

export interface DynamicContradiction {
  id: string;
  description: string;
  sourceA: EvidenceItem;
  sourceB: EvidenceItem;
  severity: 'high' | 'moderate' | 'low';
}

export interface CrossModalRelationship {
  id: string;
  relationshipType: 'corroborates' | 'contradicts' | 'clarifies' | 'context_only' | 'single_source';
  description: string;
  involvedSourceIds: string[];
  explanation: string;
}

export interface ReassuranceRiskGap {
  gapDetected: boolean;
  gapLevel: 'significant' | 'moderate' | 'none_detected' | 'not_applicable';
  reassuranceSummary: string | null;
  realitySummary: string;
  explanation: string;
}

export interface ExtractionUncertainty {
  area: string;
  reason: string;
  sourceIds: string[];
}

export interface MissingInformationItem {
  item: string;
  whyItMatters: string;
  priority: 'critical' | 'important' | 'helpful';
}

export interface HumanReviewRequirement {
  targetId: string;
  reason: string;
  promptForReviewer: string;
}

export interface ContextualScreeningNote {
  sourceId: string;
  contextualRelevance:
    | 'emergency_relevant'
    | 'ambiguous_context'
    | 'simulated_or_fictional'
    | 'unrelated_or_benign';
  manipulationOrSyntheticFlag:
    | 'none_detected'
    | 'potential_manipulation'
    | 'confirmed_synthetic_media'
    | 'ai_assisted_text_or_assistive_speech';
  rationale: string;
}

export interface NextBestQuestion {
  id: string;
  question: string;
  whyItMatters: string;
  targetGap: string;
}

export interface MultimodalGeminiExtraction {
  detectedIncidentCategories: string[];
  contextualSummary: string;
  inputSources: InputSourceSummary[];
  transcript: TranscriptExtraction;
  expressedReassurance: {
    present: boolean;
    summary: string | null;
    supportingEvidence: EvidenceItem[];
  };
  explicitRequestsForAssistance: {
    present: boolean;
    summary: string | null;
    supportingEvidence: EvidenceItem[];
  };
  riskIndicators: DynamicRiskIndicator[];
  potentiallyAffectedIndividuals: AffectedIndividual[];
  reportedVulnerabilities: ReportedVulnerability[];
  reportedLocationInformation: ReportedLocationInformation;
  incidentStatus: IncidentStatus;
  contradictions: DynamicContradiction[];
  crossModalRelationships: CrossModalRelationship[];
  reassuranceRiskGap: ReassuranceRiskGap;
  uncertainties: ExtractionUncertainty[];
  missingCriticalInformation: MissingInformationItem[];
  humanReviewRequirements: HumanReviewRequirement[];
  contextualScreeningNotes: ContextualScreeningNote[];
  nextBestQuestion: NextBestQuestion | null;
  suggestedAttentionCategory: SuggestedAttentionCategory;
}

// ---------- Universal Input Integrity Gate Types ----------

export type TechnicalValidityStatus =
  | 'valid'
  | 'rejected_invalid'
  | 'rejected_corrupt'
  | 'skipped_duplicate';

export type ContextualRelevanceStatus =
  | 'emergency_relevant'
  | 'ambiguous_context'
  | 'simulated_or_fictional'
  | 'unrelated_or_benign'
  | 'not_screened';

export type ProvenanceStatus =
  | 'unverified_standard'
  | 'metadata_present'
  | 'metadata_absent'
  | 'potential_manipulation_flagged'
  | 'confirmed_synthetic_excluded';

export type ProcessingDecisionStatus =
  | 'included_in_fusion'
  | 'included_with_review_flag'
  | 'excluded_from_real_evidence'
  | 'rejected_pre_api'
  | 'skipped_duplicate';

export interface InputIntegrityRecord {
  sourceId: string;
  modality: ModalityKind;
  label: string;
  mimeType?: string;
  sizeBytes?: number;
  durationSeconds?: number;
  sha256?: string;
  metadataSummary?: string;
  technicalValidity: TechnicalValidityStatus;
  contextualRelevance: ContextualRelevanceStatus;
  provenance: ProvenanceStatus;
  processingDecision: ProcessingDecisionStatus;
  notes: string[];
}

// ---------- Verification Engine & Human Review Types ----------

export type EvidenceVerificationState =
  | 'evidence_matched'
  | 'interpretation_uncertain'
  | 'ai_observation'
  | 'ai_inference'
  | 'user_confirmed'
  | 'needs_confirmation'
  | 'rejected_unsupported';

export interface VerifiedEvidenceItem extends EvidenceItem {
  verificationState: EvidenceVerificationState;
  verificationNote: string;
  startIndex: number | null;
  endIndex: number | null;
}

export interface VerifiedRiskIndicator extends Omit<DynamicRiskIndicator, 'evidence'> {
  evidence: VerifiedEvidenceItem[];
  hasMatchedOrConfirmedEvidence: boolean;
  nonActiveContext: boolean;
  humanReviewStatus: 'pending' | 'confirmed' | 'corrected' | 'rejected' | 'unknown';
  humanReviewNote?: string;
}

export interface VerifiedContradiction extends Omit<DynamicContradiction, 'sourceA' | 'sourceB'> {
  sourceA: VerifiedEvidenceItem;
  sourceB: VerifiedEvidenceItem;
  verified: boolean;
  humanReviewStatus: 'pending' | 'confirmed' | 'rejected' | 'unknown';
}

export interface VerifiedCrossModalRelationship extends CrossModalRelationship {
  sourcesValid: boolean;
}

export interface SafeNextStepRule {
  ruleId: string;
  title: string;
  action: string;
  rationale: string;
  priority: 'critical' | 'high' | 'standard';
  triggeredBy: string[];
  validated: true;
}

export interface SubmittedMediaDescriptor {
  sourceId: string;
  modality: ModalityKind;
  label: string;
  mimeType?: string;
  sizeBytes?: number;
  durationSeconds?: number;
  sha256?: string;
}

export interface VerificationSummaryCounts {
  totalEvidenceItems: number;
  evidenceMatched: number;
  interpretationUncertain: number;
  aiObservation: number;
  aiInference: number;
  userConfirmed: number;
  needsConfirmation: number;
  rejectedUnsupported: number;
}

export interface VerificationReport {
  stagesCompleted: string[];
  effectiveAttentionCategory: SuggestedAttentionCategory;
  effectiveIncidentStatus: IncidentStatus;
  counts: VerificationSummaryCounts;
  textEvidenceSpans: Array<{
    sourceId: string;
    startIndex: number;
    endIndex: number;
    role: 'risk' | 'reassurance' | 'assistance' | 'location' | 'contradiction';
    label: string;
    severity?: RiskSeverityAssessment;
    nonActive?: boolean;
  }>;
  transcriptEvidenceSpans: Array<{
    startIndex: number;
    endIndex: number;
    role: 'risk' | 'reassurance' | 'assistance' | 'location' | 'uncertain_speech';
    label: string;
  }>;
  verifiedRisks: VerifiedRiskIndicator[];
  verifiedContradictions: VerifiedContradiction[];
  verifiedCrossModal: VerifiedCrossModalRelationship[];
  verifiedReassuranceEvidence: VerifiedEvidenceItem[];
  verifiedAssistanceEvidence: VerifiedEvidenceItem[];
  verifiedLocationEvidence: VerifiedEvidenceItem[];
  safeNextSteps: SafeNextStepRule[];
  realWorldStatusNote: string;
  safetyBoundaries: string[];
}

export interface HumanReviewDecision {
  status: 'pending' | 'confirmed' | 'corrected' | 'rejected' | 'unknown';
  correctedTitle?: string;
  correctedSeverity?: RiskSeverityAssessment;
  correctedNote?: string;
}

export type HumanReviewMap = Record<string, HumanReviewDecision>;

// ---------- Evidence Intelligence Graph Types ----------

export type GraphNodeType =
  | 'source'
  | 'statement'
  | 'visual_observation'
  | 'transcript_segment'
  | 'hazard'
  | 'reassurance'
  | 'contradiction'
  | 'uncertainty'
  | 'missing_info'
  | 'followup';

export type GraphEdgeLabel =
  | 'Supports'
  | 'Contradicts'
  | 'Derived from'
  | 'Requires confirmation';

export interface EvidenceGraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  subtitle?: string;
  sourceId?: string;
  targetId?: string;
  verificationState?: EvidenceVerificationState | 'human_unknown' | 'human_rejected';
  severity?: RiskSeverityAssessment | 'high' | 'moderate' | 'low';
  excerptOrObservation?: string;
  timestampRangeSeconds?: TimestampRange | null;
  column: number;
}

export interface EvidenceGraphEdge {
  id: string;
  from: string;
  to: string;
  label: GraphEdgeLabel;
  sourceId?: string;
}

export interface EvidenceGraphData {
  nodes: EvidenceGraphNode[];
  edges: EvidenceGraphEdge[];
}

// ---------- Follow-Up & Rescue Brief ----------

export interface FollowUpRecord {
  questionId: string;
  question: string;
  responseStatus: 'answered' | 'skipped' | 'unknown';
  answerText?: string;
  recordedAt: string;
}

export interface OperationalMetrics {
  apiCallCount: number;
  processingTimeMs: number;
  invalidInputsRejected: number;
  duplicateInputsSkipped: number;
  tokenUsage: {
    promptTokens: number;
    candidatesTokens: number;
    totalTokens: number;
  } | null;
}

export interface RescueBrief {
  headline: string;
  simulationMode: boolean;
  attentionCategory: SuggestedAttentionCategory;
  incidentStatus: IncidentStatus;
  detectedCategories: string[];
  modalitiesIncluded: string[];
  locationSummary: string;
  contextualSummary: string;
  reassuranceRiskGapSummary: string;
  verifiedRiskBullets: string[];
  affectedIndividualsBullets: string[];
  vulnerabilityBullets: string[];
  uncertaintyBullets: string[];
  crossModalNotes: string[];
  missingInformationBullets: string[];
  followupNotes: string[];
  safeNextSteps: SafeNextStepRule[];
  humanConfirmationSummary: string;
  emergencyNotice: string;
}

export interface MultimodalAnalysisResponse {
  analysisId: string;
  analyzedAt: string;
  modelUsed: string;
  simulationMode: boolean;
  submittedSources: SubmittedMediaDescriptor[];
  integrityReport: InputIntegrityRecord[];
  extraction: MultimodalGeminiExtraction;
  verification: VerificationReport;
  evidenceGraph: EvidenceGraphData;
  followUpHistory: FollowUpRecord[];
  rescueBrief: RescueBrief;
  metrics: OperationalMetrics;
}

export interface LocationAttachment {
  mode: 'gps' | 'manual';
  latitude?: number;
  longitude?: number;
  accuracyMeters?: number;
  manualText?: string;
  treatAsEmergencyLocation: boolean;
}

export interface AnalyzeRequestPayload {
  text?: string;
  images?: Array<{
    sourceId: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
    sha256?: string;
  }>;
  audios?: Array<{
    sourceId: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
    durationSeconds?: number;
    sha256?: string;
  }>;
  videos?: Array<{
    sourceId: string;
    fileName: string;
    mimeType: string;
    base64Data: string;
    durationSeconds?: number;
    sha256?: string;
  }>;
  location?: LocationAttachment | null;
  simulationMode?: boolean;
  uiLanguage?: UiLanguage;
}

export interface FollowUpRequestPayload {
  previousAnalysis: MultimodalAnalysisResponse;
  rawText: string | null;
  questionId: string;
  question: string;
  responseStatus: 'answered' | 'skipped' | 'unknown';
  answerText?: string;
  reviewMap?: HumanReviewMap;
  uiLanguage?: UiLanguage;
}
