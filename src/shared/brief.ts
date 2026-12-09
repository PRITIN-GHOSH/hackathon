import type { MultimodalAnalysisResponse, UiLanguage } from './types.ts';

export interface BriefFormatOptions {
  concise?: boolean;
  language?: UiLanguage;
}

export function formatRescueReportText(
  analysis: MultimodalAnalysisResponse,
  options: BriefFormatOptions = {},
): string {
  const { rescueBrief, verification, extraction } = analysis;
  const { counts } = verification;
  const concise = Boolean(options.concise);
  const isHi = options.language === 'hi';

  if (concise) {
    const topRisks =
      rescueBrief.verifiedRiskBullets.length > 0
        ? rescueBrief.verifiedRiskBullets.slice(0, 4).join(' | ')
        : 'No active risks verified';
    const topStep = rescueBrief.safeNextSteps[0]
      ? `${rescueBrief.safeNextSteps[0].title}: ${rescueBrief.safeNextSteps[0].action}`
      : 'Call 112 in urgent emergency.';

    return [
      rescueBrief.simulationMode ? '[SIMULATED TRAINING BRIEF]' : '[RESCUEECHO CONCISE BRIEF]',
      `STATUS: ${rescueBrief.attentionCategory} (${rescueBrief.incidentStatus})`,
      `LOC: ${rescueBrief.locationSummary}`,
      `SUMMARY: ${rescueBrief.contextualSummary}`,
      `RISKS: ${topRisks}`,
      `GAP: ${rescueBrief.reassuranceRiskGapSummary}`,
      `ACTION: ${topStep}`,
      isHi
        ? 'आपातकाल: भारत में तुरंत 112 पर कॉल करें।'
        : 'EMERGENCY (India): Call 112 immediately in active danger.',
    ].join('\n');
  }

  const lines: string[] = [
    rescueBrief.simulationMode
      ? 'RESCUEECHO — SIMULATED TRAINING / DEMO BRIEF (NON-REAL INCIDENT)'
      : 'RESCUEECHO — MULTIMODAL EVIDENCE-VERIFIED BRIEF',
    '=================================================',
    `Headline: ${rescueBrief.headline}`,
    `Attention Category: ${rescueBrief.attentionCategory}`,
    `Incident Status: ${rescueBrief.incidentStatus}`,
    `Detected Categories: ${rescueBrief.detectedCategories.join(', ')}`,
    `Modalities Submitted: ${rescueBrief.modalitiesIncluded.join(', ')}`,
    `Location Summary: ${rescueBrief.locationSummary}`,
    `Evidence Grounding: ${counts.evidenceMatched} matched · ${counts.userConfirmed} user confirmed · ${counts.aiObservation} AI obs · ${counts.aiInference} AI inference · ${counts.interpretationUncertain} uncertain · ${counts.needsConfirmation} needs confirmation · ${counts.rejectedUnsupported} rejected`,
    '',
    'CONTEXTUAL SUMMARY',
    '------------------',
    rescueBrief.contextualSummary,
    '',
    'REASSURANCE–RISK GAP',
    '--------------------',
    rescueBrief.reassuranceRiskGapSummary,
    '',
    'DYNAMIC RISK INDICATORS',
    '-----------------------',
    ...(rescueBrief.verifiedRiskBullets.length > 0
      ? rescueBrief.verifiedRiskBullets.map((b) => `- ${b}`)
      : ['- No active risk indicators verified.']),
    '',
  ];

  if (rescueBrief.affectedIndividualsBullets.length > 0) {
    lines.push(
      'POTENTIALLY AFFECTED INDIVIDUALS',
      '--------------------------------',
      ...rescueBrief.affectedIndividualsBullets.map((b) => `- ${b}`),
      '',
    );
  }

  if (rescueBrief.vulnerabilityBullets.length > 0) {
    lines.push(
      'REPORTED VULNERABILITIES',
      '------------------------',
      ...rescueBrief.vulnerabilityBullets.map((b) => `- ${b}`),
      '',
    );
  }

  if (extraction.transcript.available && extraction.transcript.text) {
    lines.push(
      'AUDIO TRANSCRIPT (REVIEWABLE)',
      '-----------------------------',
      extraction.transcript.text,
      '',
    );
  }

  if (rescueBrief.crossModalNotes.length > 0) {
    lines.push(
      'CROSS-MODAL RELATIONSHIPS',
      '-------------------------',
      ...rescueBrief.crossModalNotes.map((n) => `- ${n}`),
      '',
    );
  }

  if (rescueBrief.uncertaintyBullets.length > 0) {
    lines.push(
      'KEY UNCERTAINTIES',
      '-----------------',
      ...rescueBrief.uncertaintyBullets.map((u) => `- ${u}`),
      '',
    );
  }

  lines.push(
    'MISSING CRITICAL INFORMATION',
    '----------------------------',
    ...(rescueBrief.missingInformationBullets.length > 0
      ? rescueBrief.missingInformationBullets.map((b) => `- ${b}`)
      : ['- No critical information gaps flagged.']),
    '',
  );

  if (rescueBrief.followupNotes.length > 0) {
    lines.push(
      'FOLLOW-UP RESPONSES RECORDED',
      '----------------------------',
      ...rescueBrief.followupNotes.map((n) => `- ${n}`),
      '',
    );
  }

  lines.push(
    'SAFE NEXT STEPS (RULE-VALIDATED)',
    '--------------------------------',
    ...rescueBrief.safeNextSteps.map(
      (s, i) => `${i + 1}. [${s.ruleId}] ${s.title}: ${s.action}`,
    ),
    '',
    'HUMAN CONFIRMATION & LIMITATIONS',
    '--------------------------------',
    rescueBrief.humanConfirmationSummary,
    verification.realWorldStatusNote,
    '',
    'EMERGENCY NOTICE',
    '----------------',
    rescueBrief.emergencyNotice,
  );

  return lines.join('\n');
}
