import { ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import type { UiLanguage } from '../shared/types.ts';

interface HelpAboutModalProps {
  open: boolean;
  language: UiLanguage;
  onClose: () => void;
}

export function HelpAboutModal({ open, language, onClose }: HelpAboutModalProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const isHi = language === 'hi';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white text-slate-900 border border-slate-200 rounded-xl max-w-2xl w-full max-h-[85vh] overflow-y-auto shadow-xl p-6 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-teal-700 shrink-0" aria-hidden="true" />
            <div>
              <h2 id="help-modal-title" className="font-display text-lg font-bold text-slate-900">
                {isHi ? 'RescueEcho के बारे में और सुरक्षा सीमाएँ' : 'About RescueEcho & Verification Boundaries'}
              </h2>
              <p className="text-xs text-slate-600">
                {isHi
                  ? 'शब्दों के पीछे छिपे ख़तरे को सुनें · हर ज़रूरतमंद व्यक्ति सीधे मदद नहीं माँगता'
                  : 'Hear the danger behind the words · Not everyone who needs help asks for it'}
              </p>
            </div>
          </div>

          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={isHi ? 'बंद करें' : 'Close dialog'}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 text-sm text-slate-700 leading-relaxed">
          <div>
            <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wide mb-1">
              {isHi ? '1. सार्वभौमिक मल्टीमॉडल विश्लेषण' : '1. Open-Ended Multimodal Fusion'}
            </h3>
            <p>
              {isHi
                ? 'RescueEcho किसी भी अनदेखी स्थिति के लिए टेक्स्ट, आवाज़, फ़ोटो/स्क्रीनशॉट, छोटे वीडियो और वैकल्पिक लोकेशन का लाइव Gemini API से विश्लेषण करता है — कोई फिक्स्ड कीवर्ड नियम या नकली प्रतिक्रिया नहीं।'
                : 'RescueEcho analyzes unpredictable text, voice audio, images/screenshots, short videos, and optional location via the live server-side Gemini API—with zero fixed hazard categories or mocked responses.'}
            </p>
          </div>

          <div>
            <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wide mb-1">
              {isHi ? '2. इनपुट अखंडता गेट और गोपनीयता' : '2. Universal Input Integrity Gate & Privacy'}
            </h3>
            <p>
              {isHi
                ? 'फाइल हेडर, आकार/अवधि और SHA-256 डुप्लिकेट की जांच स्थानीय रूप से होती है। मेटाडेटा न होने या सहायक स्पीच का उपयोग करने पर किसी को फ़र्ज़ी नहीं माना जाता। कोई भी मीडिया या संदेश सर्वर पर सहेजा नहीं जाता।'
                : 'Files are checked for header integrity, format bounds, and SHA-256 duplicates before Gemini reasoning. Missing camera EXIF metadata, AI-drafted text, or assistive speech are never penalized as fake. Inputs are processed transiently and never stored or logged.'}
            </p>
          </div>

          <div>
            <h3 className="font-bold text-slate-900 text-xs uppercase tracking-wide mb-1">
              {isHi ? '3. रीएश्योरेंस–रिस्क गैप और साक्ष्य ग्राफ़' : '3. Reassurance–Risk Gap & Evidence Graph'}
            </h3>
            <p>
              {isHi
                ? 'जब कोई व्यक्ति "मैं ठीक हूँ" कहता है पर परिस्थिति गंभीर हो, तो सिस्टम इस अंतर को अलग से दिखाता है। साक्ष्य ग्राफ़ हर दावे को उसके मूल स्रोत और मानव समीक्षा स्थिति से जोड़ता है।'
                : 'Detects contradictions between calming phrases and reported hazards across sources, while still working normally when no reassurance is present. The Evidence Graph traces every finding back to matched sources or AI inferences requiring human confirmation.'}
            </p>
          </div>

          <div className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-xs text-red-950">
            <strong>{isHi ? 'महत्वपूर्ण सुरक्षा सीमा:' : 'Critical Safety Notice:'}</strong>{' '}
            {isHi
              ? 'यह एक सहायता उपकरण है। यह वास्तविक दुनिया की सच्चाई की पुष्टि नहीं करता, चिकित्सा निदान नहीं करता, और बचाव दल नहीं भेजता। भारत में सक्रिय आपातकाल में तुरंत 112 पर कॉल करें।'
              : 'RescueEcho is a decision-support assistant. Software cannot independently verify real-world physical safety, diagnose medical conditions, or dispatch emergency services. In any active emergency in India, call 112 immediately.'}
          </div>
        </div>
      </div>
    </div>
  );
}
