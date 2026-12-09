import { AlertTriangle, ExternalLink, Phone } from 'lucide-react';
import { UI_COPY } from '../shared/i18n.ts';
import type { UiLanguage } from '../shared/types.ts';

interface EmergencyNoticeBannerProps {
  language?: UiLanguage;
}

export function EmergencyNoticeBanner({ language = 'en' }: EmergencyNoticeBannerProps) {
  const t = UI_COPY[language];

  return (
    <section
      id="emergency-112"
      aria-labelledby="emergency-112-heading"
      className="bg-[#0E1E38] text-white border border-[#1E3557] rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
        <div className="space-y-2 max-w-3xl">
          <div className="flex items-center gap-2.5 text-teal-300 text-xs font-semibold tracking-wide">
            <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{t.emergencyBannerEyebrow}</span>
          </div>
          <h2 id="emergency-112-heading" className="font-display text-lg sm:text-xl font-bold text-white">
            {t.emergencyBannerTitle}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {t.emergencyBannerBody}
          </p>
        </div>

        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <div className="bg-[#091324] border border-[#25406A] rounded-lg px-4 py-3 flex items-center gap-3">
            <Phone className="w-5 h-5 text-teal-400 shrink-0" aria-hidden="true" />
            <div>
              <a href="tel:112" className="inline-block rounded px-3 py-3 bg-teal-700 hover:bg-teal-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300 text-xl font-bold text-white leading-none tabular-nums">
                {t.emergency112}
              </a>
              <div className="text-xs text-slate-300 mt-1">
                ERSS · Police 100 · Fire 101 · Ambulance 108
              </div>
            </div>
          </div>

          <a
            href="https://112.gov.in"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-teal-200 hover:text-white bg-[#13294B] hover:bg-[#193561] border border-[#294A7B] rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400"
          >
            <span>Source: MHA 112.gov.in</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}
