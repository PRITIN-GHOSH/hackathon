import { useState } from 'react';
import { readBlobAsBase64, createStableSourceId, type ClientAudioAttachment } from '../utils/media.ts';
import { FileText, ArrowDownLeft } from 'lucide-react';
import type { UiLanguage } from '../shared/types.ts';

const copy = {
  en: {
    title: 'Prepare an incident brief',
    intro: 'Start with the original message. Add photos, recordings or a location, then review the evidence before sharing your brief.',
    sample: 'Example brief', headline: 'Access blocked at the east gate',
    reported: 'Reported', fact: 'A fallen tree blocks the east gate. Two people are waiting at reception.',
    unknown: 'Still unclear', gap: 'Whether the west entrance is accessible.',
    action: 'Use this practice report',
    message: 'A tree has fallen across the east gate. Two of us are at reception. We haven’t checked the west entrance yet.',
  },
  hi: {
    title: 'घटना का सारांश तैयार करें',
    intro: 'मूल संदेश से शुरू करें। फ़ोटो, रिकॉर्डिंग या स्थान जोड़ें। सारांश साझा करने से पहले साक्ष्य की समीक्षा करें।',
    sample: 'सारांश का उदाहरण', headline: 'पूर्वी द्वार पर रास्ता बंद',
    reported: 'संदेश में बताया गया', fact: 'गिरे हुए पेड़ से पूर्वी द्वार बंद है। दो लोग स्वागत कक्ष में हैं।',
    unknown: 'अभी अस्पष्ट', gap: 'क्या पश्चिमी प्रवेश द्वार से आना संभव है।',
    action: 'इस उदाहरण से अभ्यास करें',
    message: 'पूर्वी द्वार पर एक पेड़ गिर गया है। हम दो लोग स्वागत कक्ष में हैं। हमने अभी पश्चिमी प्रवेश द्वार की जाँच नहीं की है।',
  },
};

export function CaseOverview({ language, onPractice, onOpenExample }: {
  language: UiLanguage;
  onOpenExample: () => void;
  onPractice?: (message: string, audio?: ClientAudioAttachment) => void;
}) {
  const t = copy[language];
  const hi = language === 'hi';
  const [clip, setClip] = useState<ClientAudioAttachment | null>(null);
  const [failed, setFailed] = useState(false);
  async function loadClip() {
    setFailed(false);
    try {
      const previewUrl = '/demo/practice-voice.wav';
      const response = await fetch(previewUrl);
      if (!response.ok) throw new Error('Audio unavailable');
      const blob = await response.blob();
      if ((await blob.slice(0, 4).text()) !== 'RIFF') throw new Error('Invalid audio');
      setClip({ sourceId: createStableSourceId('aud'), fileName: 'practice-voice.wav',
        mimeType: 'audio/wav', previewUrl, sizeBytes: blob.size, base64Data: await readBlobAsBase64(blob) });
    } catch {
      setFailed(true);
    }
  }
  return (
    <>
      <div className="studio-intro">
        <h1 id="intake-heading">{t.title}</h1>
        <p>{t.intro}</p>
      </div>
      <aside className="brief-preview" aria-label={t.sample}>
        <div className="preview-caption"><FileText size={16} aria-hidden="true" />{t.sample}</div>
        <h2>{t.headline}</h2>
        <dl>
          <dt>{t.reported}</dt><dd>{t.fact}</dd>
          <dt>{t.unknown}</dt><dd>{t.gap}</dd>
        </dl>
        {onPractice && <div><button type="button" onClick={onOpenExample}>
          {hi ? 'ऑफ़लाइन उदाहरण देखें (अंग्रेज़ी)' : 'Explore the worked brief offline'}
        </button></div>}
        {onPractice && <button type="button" onClick={() => onPractice(t.message)}>
          <ArrowDownLeft size={16} aria-hidden="true" />{t.action}
        </button>}
        {onPractice && <details className="mt-4 border-t border-slate-300" onToggle={event => {
          if (event.currentTarget.open && !clip) void loadClip();
        }}>
          <summary>{hi ? 'परस्पर विरोधी रिपोर्ट का अभ्यास' : 'Practice with conflicting reports'}</summary>
          <p className="text-sm">{hi ? 'कृत्रिम आवाज़ में गेट 2 और संदेश में गेट 3 बताया गया है। दोनों स्रोतों को जाँचें और फ़ॉलो-अप में सही गेट बताएं।' : 'A synthetic voice note says Gate 2. A text says Gate 3. Compare the sources, then answer the follow-up as the witness who rechecked the sign.'}</p>
          {failed ? <button type="button" onClick={loadClip}>{hi ? 'ऑडियो फिर लोड करें' : 'Retry loading audio'}</button> :
            <button type="button" disabled={!clip} onClick={() => clip && onPractice('A fallen tree is blocking Gate 3 at Riverside School. Please tell the response team which gate to use.', clip)}>
              {clip ? (hi ? 'अभ्यास के दोनों स्रोत जोड़ें' : 'Load both practice sources') : (hi ? 'ऑडियो लोड हो रहा है…' : 'Loading voice note…')}
            </button>}
        </details>}
      </aside>
    </>
  );
}
