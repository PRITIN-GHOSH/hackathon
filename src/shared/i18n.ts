import type { UiLanguage } from './types.ts';

export interface UiCopy {
  brandTagline: string;
  brandSubTagline: string;
  navAnalyze: string;
  navEvidence: string;
  navGraph: string;
  navVerification: string;
  navBrief: string;
  navEmergency: string;
  emergency112: string;
  simulationModeLabel: string;
  simulationBanner: string;
  realModeLabel: string;
  lightweightModeLabel: string;
  helpAboutButton: string;
  analyzeButton: string;
  analyzingButton: string;
  clearResultsButton: string;
  resetAllButton: string;
  confirmResetTitle: string;
  confirmResetBody: string;
  confirmResetAction: string;
  cancelAction: string;
  staleResultsNotice: string;
  textSectionTitle: string;
  clearTextButton: string;
  audioSectionTitle: string;
  clearAudioButton: string;
  imageSectionTitle: string;
  clearImagesButton: string;
  videoSectionTitle: string;
  clearVideosButton: string;
  locationSectionTitle: string;
  clearLocationButton: string;
  emergencyBannerEyebrow: string;
  emergencyBannerTitle: string;
  emergencyBannerBody: string;
  copyBrief: string;
  copiedBrief: string;
  shareBrief: string;
  downloadBrief: string;
  printBrief: string;
  conciseMode: string;
  fullMode: string;
}

export const UI_COPY: Record<UiLanguage, UiCopy> = {
  en: {
    brandTagline: 'Hear the danger behind the words.',
    brandSubTagline: 'Not everyone who needs help asks for it.',
    navAnalyze: 'Analyze',
    navEvidence: 'Evidence',
    navGraph: 'Graph',
    navVerification: 'Verification',
    navBrief: 'Brief',
    navEmergency: 'Emergency 112',
    emergency112: 'Call 112',
    simulationModeLabel: 'Practice',
    simulationBanner:
      'Practice reports are marked as examples. Your message and files are still sent to Google Gemini.',
    realModeLabel: 'Real situation',
    lightweightModeLabel: 'Reduce effects',
    helpAboutButton: 'Help & About',
    analyzeButton: 'Create summary',
    analyzingButton: 'Preparing summary…',
    clearResultsButton: 'Clear Results',
    resetAllButton: 'Reset All',
    confirmResetTitle: 'Reset entire workspace?',
    confirmResetBody:
      'This will clear your text, all attached images, audio, videos, location, transcripts, evidence graph, follow-up answers, and generated briefs.',
    confirmResetAction: 'Yes, Reset Everything',
    cancelAction: 'Keep Workspace',
    staleResultsNotice:
      'Your inputs changed after the previous analysis. Re-analyze to update findings for your current evidence.',
    textSectionTitle: 'Your message',
    clearTextButton: 'Clear Text',
    audioSectionTitle: 'Voice recording',
    clearAudioButton: 'Clear Audio',
    imageSectionTitle: 'Photos and screenshots',
    clearImagesButton: 'Clear Images',
    videoSectionTitle: 'Video',
    clearVideosButton: 'Clear Videos',
    locationSectionTitle: 'Location',
    clearLocationButton: 'Clear Location',
    emergencyBannerEyebrow: 'Emergency help in India',
    emergencyBannerTitle:
      'If someone is in immediate danger, call 112.',
    emergencyBannerBody:
      'This form prepares a summary. To request police, fire or ambulance assistance, contact emergency services directly.',
    copyBrief: 'Copy Brief',
    copiedBrief: 'Brief Copied',
    shareBrief: 'Share',
    downloadBrief: 'Download .txt',
    printBrief: 'Print',
    conciseMode: 'Concise SMS Mode',
    fullMode: 'Full Brief',
  },
  hi: {
    brandTagline: 'शब्दों के पीछे छिपे ख़तरे को सुनें।',
    brandSubTagline: 'हर ज़रूरतमंद व्यक्ति सीधे मदद नहीं माँगता।',
    navAnalyze: 'विश्लेषण',
    navEvidence: 'साक्ष्य',
    navGraph: 'ग्राफ़',
    navVerification: 'सत्यापन',
    navBrief: 'रिपोर्ट',
    navEmergency: 'आपातकाल 112',
    emergency112: '112 पर कॉल करें',
    simulationModeLabel: 'सिमुलेशन मोड',
    simulationBanner:
      'सिमुलेशन मोड सक्रिय — इनपुट वास्तविक Gemini पाइपलाइन से जाँचे जाते हैं और स्पष्ट रूप से प्रशिक्षण/डेमो के रूप में चिह्नित किए जाते हैं।',
    realModeLabel: 'सहायता मोड',
    lightweightModeLabel: 'लो-बैंडविड्थ',
    helpAboutButton: 'सहायता और जानकारी',
    analyzeButton: 'सारांश बनाएँ',
    analyzingButton: 'विश्लेषण और सत्यापन जारी...',
    clearResultsButton: 'परिणाम साफ़ करें',
    resetAllButton: 'सब कुछ रीसेट करें',
    confirmResetTitle: 'क्या पूरा कार्यक्षेत्र रीसेट करें?',
    confirmResetBody:
      'इससे आपका टेक्स्ट, सभी चित्र, ऑडियो, वीडियो, लोकेशन, ट्रांसक्रिप्ट, एविडेंस ग्राफ़ और रिपोर्ट साफ़ हो जाएँगे।',
    confirmResetAction: 'हाँ, सब साफ़ करें',
    cancelAction: 'रद्द करें',
    staleResultsNotice:
      'पिछले विश्लेषण के बाद आपके इनपुट बदल गए हैं। वर्तमान साक्ष्य के लिए पुनः विश्लेषण करें।',
    textSectionTitle: 'आपका संदेश',
    clearTextButton: 'टेक्स्ट हटाएँ',
    audioSectionTitle: '2. आवाज़ / ऑडियो',
    clearAudioButton: 'ऑडियो हटाएँ',
    imageSectionTitle: '3. फ़ोटो और स्क्रीनशॉट',
    clearImagesButton: 'चित्र हटाएँ',
    videoSectionTitle: '4. छोटा वीडियो',
    clearVideosButton: 'वीडियो हटाएँ',
    locationSectionTitle: '5. वैकल्पिक लोकेशन',
    clearLocationButton: 'लोकेशन हटाएँ',
    emergencyBannerEyebrow: 'तत्काल कार्रवाई मार्गदर्शन · भारत राष्ट्रीय आपातकालीन हेल्पलाइन',
    emergencyBannerTitle:
      'वास्तविक आपात स्थिति में AI विश्लेषण की प्रतीक्षा किए बिना तुरंत 112 पर कॉल करें',
    emergencyBannerBody:
      'RescueEcho परिवारों, स्वयंसेवकों और समन्वयकों को संदेशों, ऑडियो, चित्रों और वीडियो में संभावित जोखिम संकेतों को समझने में मदद करता है। यह कभी भी बचाव दल नहीं भेजता, चिकित्सा निदान नहीं करता, या सुरक्षा की गारंटी नहीं देता।',
    copyBrief: 'रिपोर्ट कॉपी करें',
    copiedBrief: 'कॉपी हो गई',
    shareBrief: 'शेयर करें',
    downloadBrief: '.txt डाउनलोड',
    printBrief: 'प्रिंट करें',
    conciseMode: 'संक्षिप्त SMS मोड',
    fullMode: 'पूर्ण रिपोर्ट',
  },
};
