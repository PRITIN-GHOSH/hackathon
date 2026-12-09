import { PhoneCall } from 'lucide-react';
import { UI_COPY } from '../shared/i18n.ts';
import type { UiLanguage } from '../shared/types.ts';

interface TopHeaderProps {
  hasAnalysis: boolean;
  language: UiLanguage;
}

export function TopHeader({ hasAnalysis, language }: TopHeaderProps) {
  const t = UI_COPY[language];

  return (
    <header className="site-header bg-[#0B172B] text-white border-b border-[#1E3354] print:hidden">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 flex items-center justify-between gap-6">
        <a
          href="#intake"
          className="inline-flex items-center gap-2 font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded"
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M3 12H6.2L8.3 6.5L11.2 17.5L14 9.5L16.3 14.5L18.1 12H21"
              stroke="#2DD4BF"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
          <span>RescueEcho <span className="studio-wordmark">Studio</span></span>
        </a>

        {hasAnalysis && <nav
          aria-label="Primary navigation"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-slate-300"
        >
          <a
            href="#intake"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded"
          >
            {t.navAnalyze}
          </a>
          <a
            href={hasAnalysis ? '#evidence-explorer' : '#intake'}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded"
          >
            {t.navEvidence}
          </a>
          <a
            href={hasAnalysis ? '#evidence-graph' : '#intake'}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded"
          >
            {t.navGraph}
          </a>
          <a
            href={hasAnalysis ? '#verification' : '#intake'}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded"
          >
            {t.navVerification}
          </a>
          <a
            href={hasAnalysis ? '#rescue-brief' : '#emergency-112'}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-400 rounded"
          >
            {hasAnalysis ? t.navBrief : t.navEmergency}
          </a>
        </nav>}

        <div className="flex items-center shrink-0">
          <a
            href="tel:112"
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-600 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-teal-300"
          >
            <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.emergency112}</span>
          </a>
        </div>
      </div>
    </header>
  );
}
