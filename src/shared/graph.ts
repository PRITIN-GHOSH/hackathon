import type {
  EvidenceGraphData,
  EvidenceGraphEdge,
  EvidenceGraphNode,
  EvidenceVerificationState,
  FollowUpRecord,
  HumanReviewMap,
  InputIntegrityRecord,
  MultimodalGeminiExtraction,
  SubmittedMediaDescriptor,
  VerificationReport,
  VerifiedEvidenceItem,
} from './types.ts';

function truncateLabel(text: string, maxLen = 42): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1)}…`;
}

function mapEvidenceNodeType(ev: VerifiedEvidenceItem): EvidenceGraphNode['type'] {
  if (ev.evidenceType === 'transcript_segment') return 'transcript_segment';
  if (ev.evidenceType === 'visual_observation' || ev.evidenceType === 'video_observation') {
    return 'visual_observation';
  }
  if (ev.evidenceType === 'followup_answer') return 'followup';
  return 'statement';
}

function edgeLabelForEvidence(
  ev: VerifiedEvidenceItem,
  humanStatus?: 'pending' | 'confirmed' | 'corrected' | 'rejected' | 'unknown',
): EvidenceGraphEdge['label'] {
  if (
    humanStatus === 'unknown' ||
    ev.verificationState === 'interpretation_uncertain' ||
    ev.verificationState === 'ai_observation' ||
    ev.verificationState === 'ai_inference' ||
    ev.verificationState === 'needs_confirmation'
  ) {
    return 'Requires confirmation';
  }
  return 'Supports';
}

/**
 * Deterministically builds the Evidence Intelligence Graph strictly from verified
 * backend findings, submitted sources, integrity gate records, follow-ups, and
 * human review decisions. Never invents unverified relationships.
 */
export function buildEvidenceGraph(
  submittedSources: SubmittedMediaDescriptor[],
  extraction: MultimodalGeminiExtraction,
  verification: VerificationReport,
  integrityReport: InputIntegrityRecord[] = [],
  followUpHistory: FollowUpRecord[] = [],
  reviewMap: HumanReviewMap = {},
): EvidenceGraphData {
  const nodes: EvidenceGraphNode[] = [];
  const edges: EvidenceGraphEdge[] = [];
  const nodeIds = new Set<string>();
  const edgeKeys = new Set<string>();

  const addNode = (node: EvidenceGraphNode) => {
    if (!nodeIds.has(node.id)) {
      nodeIds.add(node.id);
      nodes.push(node);
    }
  };

  const addEdge = (edge: EvidenceGraphEdge) => {
    if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) return;
    const key = `${edge.from}|${edge.to}|${edge.label}`;
    if (!edgeKeys.has(key)) {
      edgeKeys.add(key);
      edges.push(edge);
    }
  };

  // Column 0: Submitted Sources (skip duplicates/excluded? Keep visible with clear status or skip skipped_duplicate)
  for (const src of submittedSources) {
    const integrity = integrityReport.find((r) => r.sourceId === src.sourceId);
    if (integrity?.processingDecision === 'skipped_duplicate') continue;
    addNode({
      id: `src-${src.sourceId}`,
      type: 'source',
      label: truncateLabel(src.label, 34),
      subtitle:
        integrity?.processingDecision === 'excluded_from_real_evidence'
          ? `${src.modality.toUpperCase()} · EXCLUDED`
          : src.modality.toUpperCase(),
      sourceId: src.sourceId,
      verificationState:
        integrity?.processingDecision === 'excluded_from_real_evidence'
          ? 'rejected_unsupported'
          : 'evidence_matched',
      column: 0,
    });
  }

  // Follow-up responses recorded in session
  followUpHistory.forEach((f, idx) => {
    if (f.responseStatus !== 'answered' || !f.answerText) return;
    const followId = `followup-${idx + 1}`;
    addNode({
      id: `src-${followId}`,
      type: 'followup',
      label: truncateLabel(f.answerText, 36),
      subtitle: `Follow-up answer (${followId})`,
      sourceId: followId,
      verificationState: 'user_confirmed',
      excerptOrObservation: f.answerText,
      column: 0,
    });
  });

  // Helper for Column 1 evidence node creation
  const ensureEvidenceNode = (
    ev: VerifiedEvidenceItem,
    prefix: string,
    overrideType?: EvidenceGraphNode['type'],
  ): string | null => {
    if (ev.verificationState === 'rejected_unsupported') {
      return null;
    }
    const cleanKey = `${prefix}-${ev.sourceId}-${truncateLabel(ev.excerptOrObservation, 24)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')}`;
    const nodeType = overrideType ?? mapEvidenceNodeType(ev);
    addNode({
      id: cleanKey,
      type: nodeType,
      label: truncateLabel(ev.excerptOrObservation, 40),
      subtitle: `${ev.sourceId} · ${ev.verificationState.replace(/_/g, ' ')}`,
      sourceId: ev.sourceId,
      verificationState: ev.verificationState,
      excerptOrObservation: ev.excerptOrObservation,
      timestampRangeSeconds: ev.timestampRangeSeconds ?? null,
      column: 1,
    });

    const sourceNodeId = `src-${ev.sourceId}`;
    if (nodeIds.has(sourceNodeId)) {
      addEdge({
        id: `edge-${sourceNodeId}-${cleanKey}`,
        from: sourceNodeId,
        to: cleanKey,
        label: 'Derived from',
        sourceId: ev.sourceId,
      });
    }
    return cleanKey;
  };

  // Reassurance nodes (Col 1)
  const reassuranceNodeIds: string[] = [];
  verification.verifiedReassuranceEvidence.forEach((ev, idx) => {
    const nid = ensureEvidenceNode(ev, `reassure-${idx}`, 'reassurance');
    if (nid) reassuranceNodeIds.push(nid);
  });

  // Column 2: Dynamic Risk Indicators (Hazards)
  for (const risk of verification.verifiedRisks) {
    const review = reviewMap[risk.id];
    const effectiveStatus = review?.status ?? risk.humanReviewStatus;
    const hazardNodeId = `hazard-${risk.id}`;

    let vState: EvidenceGraphNode['verificationState'] = risk.hasMatchedOrConfirmedEvidence
      ? 'evidence_matched'
      : 'needs_confirmation';
    if (effectiveStatus === 'confirmed' || effectiveStatus === 'corrected') {
      vState = 'user_confirmed';
    } else if (effectiveStatus === 'rejected') {
      vState = 'human_rejected';
    } else if (effectiveStatus === 'unknown') {
      vState = 'human_unknown';
    }

    addNode({
      id: hazardNodeId,
      type: 'hazard',
      label: truncateLabel(risk.title, 42),
      subtitle: `${risk.severityAssessment.toUpperCase()} · ${effectiveStatus.toUpperCase()}`,
      targetId: risk.id,
      severity: risk.severityAssessment,
      verificationState: vState,
      excerptOrObservation: risk.description,
      column: 2,
    });

    risk.evidence.forEach((ev, idx) => {
      const evNodeId = ensureEvidenceNode(ev, `ev-${risk.id}-${idx}`);
      if (evNodeId) {
        addEdge({
          id: `edge-${evNodeId}-${hazardNodeId}`,
          from: evNodeId,
          to: hazardNodeId,
          label: edgeLabelForEvidence(ev, effectiveStatus),
          sourceId: ev.sourceId,
        });
      }
    });
  }

  // Column 2: Contradictions
  for (const c of verification.verifiedContradictions) {
    if (!c.verified) continue;
    const review = reviewMap[c.id];
    const effectiveStatus = review?.status ?? c.humanReviewStatus;
    const contraNodeId = `contra-${c.id}`;
    addNode({
      id: contraNodeId,
      type: 'contradiction',
      label: truncateLabel(c.description, 42),
      subtitle: `${c.severity.toUpperCase()} · ${effectiveStatus.toUpperCase()}`,
      targetId: c.id,
      severity: c.severity,
      verificationState:
        effectiveStatus === 'confirmed'
          ? 'user_confirmed'
          : effectiveStatus === 'rejected'
            ? 'human_rejected'
            : effectiveStatus === 'unknown'
              ? 'human_unknown'
              : 'evidence_matched',
      excerptOrObservation: c.description,
      column: 2,
    });

    const nodeA = ensureEvidenceNode(c.sourceA, `contra-a-${c.id}`);
    const nodeB = ensureEvidenceNode(c.sourceB, `contra-b-${c.id}`);
    if (nodeA) {
      addEdge({
        id: `edge-${nodeA}-${contraNodeId}`,
        from: nodeA,
        to: contraNodeId,
        label: 'Contradicts',
        sourceId: c.sourceA.sourceId,
      });
    }
    if (nodeB) {
      addEdge({
        id: `edge-${nodeB}-${contraNodeId}`,
        from: nodeB,
        to: contraNodeId,
        label: 'Contradicts',
        sourceId: c.sourceB.sourceId,
      });
    }
  }

  // Column 2: Key Uncertainties & Critical Missing Information (capped cleanly for clarity)
  extraction.uncertainties.slice(0, 3).forEach((u, idx) => {
    const uncId = `uncertainty-${idx + 1}`;
    addNode({
      id: uncId,
      type: 'uncertainty',
      label: truncateLabel(u.area, 40),
      subtitle: 'Uncertainty flagged',
      verificationState: 'interpretation_uncertain',
      excerptOrObservation: u.reason,
      column: 2,
    });
    u.sourceIds.forEach((sid) => {
      const srcNode = `src-${sid}`;
      if (nodeIds.has(srcNode)) {
        addEdge({
          id: `edge-${srcNode}-${uncId}`,
          from: srcNode,
          to: uncId,
          label: 'Requires confirmation',
          sourceId: sid,
        });
      }
    });
  });

  extraction.missingCriticalInformation.slice(0, 3).forEach((m, idx) => {
    const missId = `missing-${idx + 1}`;
    addNode({
      id: missId,
      type: 'missing_info',
      label: truncateLabel(m.item, 40),
      subtitle: `${m.priority.toUpperCase()} gap`,
      verificationState: 'needs_confirmation',
      excerptOrObservation: m.whyItMatters,
      column: 2,
    });
    // Connect primary source or first hazard if present
    const firstSource = nodes.find((n) => n.type === 'source');
    if (firstSource) {
      addEdge({
        id: `edge-${firstSource.id}-${missId}`,
        from: firstSource.id,
        to: missId,
        label: 'Requires confirmation',
        sourceId: firstSource.sourceId,
      });
    }
  });

  // Ensure every node and edge references valid existing nodes
  const validNodeSet = new Set(nodes.map((n) => n.id));
  const cleanEdges = edges.filter((e) => validNodeSet.has(e.from) && validNodeSet.has(e.to));

  return {
    nodes,
    edges: cleanEdges,
  };
}
