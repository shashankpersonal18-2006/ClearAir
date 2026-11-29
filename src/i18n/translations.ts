export interface LanguageOption {
  code: string;
  label: string;
  nativeLabel: string;
  speechLang: string;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: "en", label: "English", nativeLabel: "English", speechLang: "en-US" },
  { code: "hi", label: "Hindi", nativeLabel: "हिन्दी", speechLang: "hi-IN" },
  { code: "bn", label: "Bengali", nativeLabel: "বাংলা", speechLang: "bn-IN" },
  { code: "ta", label: "Tamil", nativeLabel: "தமிழ்", speechLang: "ta-IN" },
  { code: "te", label: "Telugu", nativeLabel: "తెలుగు", speechLang: "te-IN" },
  { code: "mr", label: "Marathi", nativeLabel: "मराठी", speechLang: "mr-IN" },
  { code: "gu", label: "Gujarati", nativeLabel: "ગુજરાતી", speechLang: "gu-IN" },
  { code: "kn", label: "Kannada", nativeLabel: "ಕನ್ನಡ", speechLang: "kn-IN" },
  { code: "ml", label: "Malayalam", nativeLabel: "മലയാളം", speechLang: "ml-IN" },
  { code: "pa", label: "Punjabi", nativeLabel: "ਪੰਜਾਬੀ", speechLang: "pa-IN" },
  { code: "zh-CN", label: "Simplified Chinese", nativeLabel: "简体中文", speechLang: "zh-CN" },
  { code: "pl", label: "Polish", nativeLabel: "Polski", speechLang: "pl-PL" },
  { code: "de", label: "German", nativeLabel: "Deutsch", speechLang: "de-DE" },
  { code: "es", label: "Spanish", nativeLabel: "Español", speechLang: "es-ES" },
];

export interface UiStrings {
  nav: {
    today: string;
    plan: string;
    indoor: string;
    community: string;
    impact: string;
    coach: string;
    method: string;
  };
  topBar: {
    liveData: string;
    readAloud: string;
    stopReading: string;
    alerts: string;
    cityPlaceholder: string;
    useGps: string;
  };
  today: {
    coachSummaryTitle: string;
    whatsOkayTitle: string;
    next24Title: string;
    fiveDayTitle: string;
    routineTitle: string;
  };
}

const BASE_EN: UiStrings = {
  nav: {
    today: "Today",
    plan: "My plan",
    indoor: "Indoor air",
    community: "Community",
    impact: "Impact",
    coach: "Ask coach",
    method: "Data & method",
  },
  topBar: {
    liveData: "Live data",
    readAloud: "Read aloud",
    stopReading: "Stop audio",
    alerts: "Alerts",
    cityPlaceholder: "Search city (Delhi, Krakow, Salt Lake City...)",
    useGps: "Use GPS",
  },
  today: {
    coachSummaryTitle: "ClearAir Summary",
    whatsOkayTitle: "What's okay today?",
    next24Title: "Next 24 hours",
    fiveDayTitle: "5-day outlook",
    routineTitle: "Today's routine",
  },
};

const TRANSLATIONS: Record<string, UiStrings> = {
  en: BASE_EN,
  hi: {
    nav: {
      today: "आज",
      plan: "मेरी योजना",
      indoor: "घर की हवा",
      community: "समुदाय",
      impact: "प्रभाव",
      coach: "कोच से पूछें",
      method: "डेटा व विधि",
    },
    topBar: {
      liveData: "लाइव डेटा",
      readAloud: "सुनें",
      stopReading: "रोकें",
      alerts: "अलर्ट",
      cityPlaceholder: "शहर खोजें (दिल्ली, लाहौर, क्राको...)",
      useGps: "जीपीएस",
    },
    today: {
      coachSummaryTitle: "ClearAir सारांश",
      whatsOkayTitle: "आज क्या सुरक्षित है?",
      next24Title: "अगले 24 घंटे",
      fiveDayTitle: "5-दिन का पूर्वानुमान",
      routineTitle: "आज की दिनचर्या",
    },
  },
  bn: {
    nav: {
      today: "আজ",
      plan: "আমার পরিকল্পনা",
      indoor: "ঘরের বাতাস",
      community: "সম্প্রদায়",
      impact: "প্রভাব",
      coach: "কোচকে জিজ্ঞাসা",
      method: "তথ্য ও পদ্ধতি",
    },
    topBar: {
      liveData: "লাইভ তথ্য",
      readAloud: "শুনে নিন",
      stopReading: "থামান",
      alerts: "সতর্কতা",
      cityPlaceholder: "শহর খুঁজুন...",
      useGps: "জিপিএস",
    },
    today: {
      coachSummaryTitle: "ClearAir সারসংক্ষেপ",
      whatsOkayTitle: "আজ কী কী নিরাপদ?",
      next24Title: "পরবর্তী ২৪ ঘণ্টা",
      fiveDayTitle: "৫ দিনের পূর্বাভাস",
      routineTitle: "আজকের রুটিন",
    },
  },
  ta: {
    nav: {
      today: "இன்று",
      plan: "என் திட்டம்",
      indoor: "உள்ளறை காற்று",
      community: "சமூகம்",
      impact: "தாக்கம்",
      coach: "ஆலோசகர்",
      method: "தரவு & முறை",
    },
    topBar: {
      liveData: "நேரடி தரவு",
      readAloud: "வாசிக்கவும்",
      stopReading: "நிறுத்து",
      alerts: "எச்சரிக்கை",
      cityPlaceholder: "நகரத்தை தேடவும்...",
      useGps: "ஜிபிஎஸ்",
    },
    today: {
      coachSummaryTitle: "ClearAir சுருக்கம்",
      whatsOkayTitle: "இன்று எது பாதுகாப்பானது?",
      next24Title: "அடுத்த 24 மணி நேரம்",
      fiveDayTitle: "5-நாள் முன்னறிவிப்பு",
      routineTitle: "இன்றைய அட்டவணை",
    },
  },
  te: {
    nav: {
      today: "ఈరోజు",
      plan: "నా ప్రణాళిక",
      indoor: "ఇంటి గాలి",
      community: "కమ్యూనిటీ",
      impact: "ప్రభావం",
      coach: "కోచ్‌ను అడగండి",
      method: "డేటా & పద్ధతి",
    },
    topBar: {
      liveData: "లైవ్ డేటా",
      readAloud: "వినండి",
      stopReading: "ఆపండి",
      alerts: "అలర్ట్‌లు",
      cityPlaceholder: "నగరాన్ని వెతకండి...",
      useGps: "జీపీఎస్",
    },
    today: {
      coachSummaryTitle: "ClearAir సారాంశం",
      whatsOkayTitle: "ఈరోజు ఏది సురక్షితం?",
      next24Title: "తదుపరి 24 గంటలు",
      fiveDayTitle: "5-రోజుల అంచనా",
      routineTitle: "నేటి దినచర్య",
    },
  },
  mr: {
    nav: {
      today: "आज",
      plan: "माझी योजना",
      indoor: "घरातील हवा",
      community: "समुदाय",
      impact: "प्रभाव",
      coach: "कोचला विचारा",
      method: "डेटा व पद्धत",
    },
    topBar: {
      liveData: "थेट डेटा",
      readAloud: "ऐका",
      stopReading: "थांबवा",
      alerts: "सूचना",
      cityPlaceholder: "शहर शोधा...",
      useGps: "जीपीएस",
    },
    today: {
      coachSummaryTitle: "ClearAir सारांश",
      whatsOkayTitle: "आज काय सुरक्षित आहे?",
      next24Title: "पुढील २४ तास",
      fiveDayTitle: "५-दिवसांचा अंदाज",
      routineTitle: "आजची दिनचर्या",
    },
  },
  gu: {
    nav: {
      today: "આજે",
      plan: "મારી યોજના",
      indoor: "ઘરની હવા",
      community: "સમુદાય",
      impact: "અસર",
      coach: "કોચને પૂછો",
      method: "ડેટા અને પદ્ધતિ",
    },
    topBar: {
      liveData: "લાઇવ ડેટા",
      readAloud: "સાંભળો",
      stopReading: "રોકો",
      alerts: "એલર્ટ",
      cityPlaceholder: "શહેર શોધો...",
      useGps: "જીપીએસ",
    },
    today: {
      coachSummaryTitle: "ClearAir સારાંશ",
      whatsOkayTitle: "આજે શું સુરક્ષિત છે?",
      next24Title: "આગામી ૨૪ કલાક",
      fiveDayTitle: "૫-દિવસનો અંદાજ",
      routineTitle: "આજની દિનચર્યા",
    },
  },
  kn: {
    nav: {
      today: "ಇಂದು",
      plan: "ನನ್ನ ಯೋಜನೆ",
      indoor: "ಒಳಾಂಗಣ ಗಾಳಿ",
      community: "ಸಮುದಾಯ",
      impact: "ಪರಿಣಾಮ",
      coach: "ಕೋಚ್ ಕೇಳಿ",
      method: "ಡೇಟಾ ಮತ್ತು ವಿಧಾನ",
    },
    topBar: {
      liveData: "ಲೈವ್ ಡೇಟಾ",
      readAloud: "ಕೇಳಿ",
      stopReading: "ನಿಲ್ಲಿಸಿ",
      alerts: "ಎಚ್ಚರಿಕೆ",
      cityPlaceholder: "ನಗರ ಹುಡುಕಿ...",
      useGps: "ಜಿಪಿಎಸ್",
    },
    today: {
      coachSummaryTitle: "ClearAir ಸಾರಾಂಶ",
      whatsOkayTitle: "ಇಂದು ಏನು ಸುರಕ್ಷಿತ?",
      next24Title: "ಮುಂದಿನ 24 ಗಂಟೆಗಳು",
      fiveDayTitle: "5-ದಿನದ ಮುನ್ಸೂಚನೆ",
      routineTitle: "ಇಂದಿನ ದಿನಚರಿ",
    },
  },
  ml: {
    nav: {
      today: "ഇന്ന്",
      plan: "എന്റെ പ്ലാൻ",
      indoor: "ഉള്ളിലെ വായു",
      community: "സമൂഹം",
      impact: "സ്വാധീനം",
      coach: "കോച്ചിനോട് ചോദിക്കുക",
      method: "ഡാറ്റയും രീതിയും",
    },
    topBar: {
      liveData: "ലൈവ് ഡാറ്റ",
      readAloud: "വായിക്കുക",
      stopReading: "നിർത്തുക",
      alerts: "മുന്നറിയിപ്പ്",
      cityPlaceholder: "നഗരം തിരയുക...",
      useGps: "ജിപിഎസ്",
    },
    today: {
      coachSummaryTitle: "ClearAir സംഗ്രഹം",
      whatsOkayTitle: "ഇന്ന് എന്താണ് സുരക്ഷിതം?",
      next24Title: "അടുത്ത 24 മണിക്കൂർ",
      fiveDayTitle: "5-ദിവസത്തെ പ്രവചനം",
      routineTitle: "ഇന്നത്തെ ദിനചര്യ",
    },
  },
  pa: {
    nav: {
      today: "ਅੱਜ",
      plan: "ਮੇਰੀ ਯੋਜਨਾ",
      indoor: "ਘਰ ਦੀ ਹਵਾ",
      community: "ਭਾਈਚਾਰਾ",
      impact: "ਪ੍ਰਭਾਵ",
      coach: "ਕੋਚ ਨੂੰ ਪੁੱਛੋ",
      method: "ਡੇਟਾ ਅਤੇ ਵਿਧੀ",
    },
    topBar: {
      liveData: "ਲਾਈਵ ਡੇਟਾ",
      readAloud: "ਸੁਣੋ",
      stopReading: "ਰੋਕੋ",
      alerts: "ਚੇਤਾਵਨੀ",
      cityPlaceholder: "ਸ਼ਹਿਰ ਖੋਜੋ...",
      useGps: "ਜੀਪੀਐਸ",
    },
    today: {
      coachSummaryTitle: "ClearAir ਸਾਰ",
      whatsOkayTitle: "ਅੱਜ ਕੀ ਸੁਰੱਖਿਅਤ ਹੈ?",
      next24Title: "ਅਗਲੇ 24 ਘੰਟੇ",
      fiveDayTitle: "5-ਦਿਨ ਦਾ ਅਨੁਮਾਨ",
      routineTitle: "ਅੱਜ ਦੀ ਰੁਟੀਨ",
    },
  },
  "zh-CN": {
    nav: {
      today: "今日空气",
      plan: "防护计划",
      indoor: "室内空气",
      community: "社区协作",
      impact: "影响追踪",
      coach: "咨询教练",
      method: "数据与方法",
    },
    topBar: {
      liveData: "实时数据",
      readAloud: "语音播报",
      stopReading: "停止播报",
      alerts: "警报",
      cityPlaceholder: "搜索城市（北京、德里、克拉科夫...）",
      useGps: "定位",
    },
    today: {
      coachSummaryTitle: "ClearAir 摘要",
      whatsOkayTitle: "今日活动建议",
      next24Title: "未来24小时趋势",
      fiveDayTitle: "5日空气展望",
      routineTitle: "今日低排放作息",
    },
  },
  pl: {
    nav: {
      today: "Dziś",
      plan: "Mój plan",
      indoor: "Powietrze w domu",
      community: "Społeczność",
      impact: "Wpływ",
      coach: "Zapytaj trenera",
      method: "Dane i metoda",
    },
    topBar: {
      liveData: "Dane na żywo",
      readAloud: "Czytaj na głos",
      stopReading: "Zatrzymaj",
      alerts: "Alerty",
      cityPlaceholder: "Szukaj miasta (Kraków, Warszawa...)",
      useGps: "Użyj GPS",
    },
    today: {
      coachSummaryTitle: "Podsumowanie ClearAir",
      whatsOkayTitle: "Co jest dziś bezpieczne?",
      next24Title: "Najbliższe 24 godziny",
      fiveDayTitle: "Prognoza 5-dniowa",
      routineTitle: "Plan dnia",
    },
  },
  de: {
    nav: {
      today: "Heute",
      plan: "Mein Plan",
      indoor: "Raumluft",
      community: "Gemeinschaft",
      impact: "Wirkung",
      coach: "Coach fragen",
      method: "Daten & Methodik",
    },
    topBar: {
      liveData: "Live-Daten",
      readAloud: "Vorlesen",
      stopReading: "Stopp",
      alerts: "Warnungen",
      cityPlaceholder: "Stadt suchen (Berlin, München, Krakau...)",
      useGps: "GPS nutzen",
    },
    today: {
      coachSummaryTitle: "ClearAir Zusammenfassung",
      whatsOkayTitle: "Was ist heute ratsam?",
      next24Title: "Nächste 24 Stunden",
      fiveDayTitle: "5-Tage-Ausblick",
      routineTitle: "Heutige Routine",
    },
  },
  es: {
    nav: {
      today: "Hoy",
      plan: "Mi plan",
      indoor: "Aire interior",
      community: "Comunidad",
      impact: "Impacto",
      coach: "Preguntar",
      method: "Datos y método",
    },
    topBar: {
      liveData: "Datos en vivo",
      readAloud: "Leer en voz alta",
      stopReading: "Detener",
      alerts: "Alertas",
      cityPlaceholder: "Buscar ciudad...",
      useGps: "Usar GPS",
    },
    today: {
      coachSummaryTitle: "Resumen de ClearAir",
      whatsOkayTitle: "¿Qué es seguro hoy?",
      next24Title: "Próximas 24 horas",
      fiveDayTitle: "Pronóstico a 5 días",
      routineTitle: "Rutina de hoy",
    },
  },
};

const CATEGORY_LABELS: Record<string, Record<string, string>> = {
  en: {
    Good: "Good",
    Moderate: "Moderate",
    "Unhealthy for Sensitive Groups": "Unhealthy for Sensitive Groups",
    Unhealthy: "Unhealthy",
    "Very Unhealthy": "Very Unhealthy",
    Hazardous: "Hazardous",
  },
  hi: {
    Good: "अच्छा",
    Moderate: "मध्यम",
    "Unhealthy for Sensitive Groups": "संवेदनशील समूहों के लिए अस्वास्थ्यकर",
    Unhealthy: "अस्वास्थ्यकर",
    "Very Unhealthy": "अत्यधिक अस्वास्थ्यकर",
    Hazardous: "खतरनाक",
  },
  bn: {
    Good: "ভালো",
    Moderate: "মাঝারি",
    "Unhealthy for Sensitive Groups": "সংবেদনশীলদের জন্য অস্বাস্থ্যকর",
    Unhealthy: "অস্বাস্থ্যকর",
    "Very Unhealthy": "খুবই অস্বাস্থ্যকর",
    Hazardous: "বিপজ্জনক",
  },
  ta: {
    Good: "நல்லது",
    Moderate: "மிதமானது",
    "Unhealthy for Sensitive Groups": "உணர்திறன் உள்ளவர்களுக்கு ஆரோக்கியமற்றது",
    Unhealthy: "ஆரோக்கியமற்றது",
    "Very Unhealthy": "மிகவும் ஆரோக்கியமற்றது",
    Hazardous: "ஆபத்தானது",
  },
  te: {
    Good: "మంచిది",
    Moderate: "మధ్యస్థం",
    "Unhealthy for Sensitive Groups": "సున్నితమైన వారికి అనారోగ్యకరం",
    Unhealthy: "అనారోగ్యకరం",
    "Very Unhealthy": "చాలా అనారోగ్యకరం",
    Hazardous: "ప్రమాదకరం",
  },
  mr: {
    Good: "चांगली",
    Moderate: "मध्यम",
    "Unhealthy for Sensitive Groups": "संवेदनशील गटांसाठी अस्वास्थ्यकर",
    Unhealthy: "अस्वास्थ्यकर",
    "Very Unhealthy": "अत्यंत अस्वास्थ्यकर",
    Hazardous: "धोकादायक",
  },
  gu: {
    Good: "સારું",
    Moderate: "મધ્યમ",
    "Unhealthy for Sensitive Groups": "સંવેદનશીલ જૂથો માટે બિનઆરોગ્યપ્રદ",
    Unhealthy: "બિનઆરોગ્યપ્રદ",
    "Very Unhealthy": "અત્યંત બિનઆરોગ્યપ્રદ",
    Hazardous: "જોખમી",
  },
  kn: {
    Good: "ಉತ್ತಮ",
    Moderate: "ಮಧ್ಯಮ",
    "Unhealthy for Sensitive Groups": "ಸೂಕ್ಷ್ಮ ಗುಂಪುಗಳಿಗೆ ಅನಾರೋಗ್ಯಕರ",
    Unhealthy: "ಅನಾರೋಗ್ಯಕರ",
    "Very Unhealthy": "ಅತ್ಯಂತ ಅನಾರೋಗ್ಯಕರ",
    Hazardous: "ಅಪಾಯಕಾರಿ",
  },
  ml: {
    Good: "നല്ലത്",
    Moderate: "മിതമായത്",
    "Unhealthy for Sensitive Groups": "സെൻസിറ്റീവ് വിഭാഗങ്ങൾക്ക് അനാരോഗ്യകരം",
    Unhealthy: "അനാരോഗ്യകരം",
    "Very Unhealthy": "വളരെ അനാരോഗ്യകരം",
    Hazardous: "അപകടകരം",
  },
  pa: {
    Good: "ਚੰਗਾ",
    Moderate: "ਦਰਮਿਆਨਾ",
    "Unhealthy for Sensitive Groups": "ਸੰਵੇਦਨਸ਼ੀਲ ਲੋਕਾਂ ਲਈ ਗੈਰ-ਸਿਹਤਮੰਦ",
    Unhealthy: "ਗੈਰ-ਸਿਹਤਮੰਦ",
    "Very Unhealthy": "ਬਹੁਤ ਗੈਰ-ਸਿਹਤਮੰਦ",
    Hazardous: "ਖ਼ਤਰਨਾਕ",
  },
  "zh-CN": {
    Good: "优",
    Moderate: "良 / 轻度敏感",
    "Unhealthy for Sensitive Groups": "对敏感人群不健康",
    Unhealthy: "不健康",
    "Very Unhealthy": "非常不健康",
    Hazardous: "严重污染",
  },
  pl: {
    Good: "Dobra",
    Moderate: "Umiarkowana",
    "Unhealthy for Sensitive Groups": "Niezdrowa dla grup wrażliwych",
    Unhealthy: "Niezdrowa",
    "Very Unhealthy": "Bardzo niezdrowa",
    Hazardous: "Niebezpieczna",
  },
  de: {
    Good: "Gut",
    Moderate: "Mäßig",
    "Unhealthy for Sensitive Groups": "Ungesund für empfindliche Gruppen",
    Unhealthy: "Ungesund",
    "Very Unhealthy": "Sehr ungesund",
    Hazardous: "Gesundheitsgefährdend",
  },
  es: {
    Good: "Buena",
    Moderate: "Moderada",
    "Unhealthy for Sensitive Groups": "Dañina para grupos sensibles",
    Unhealthy: "Dañina",
    "Very Unhealthy": "Muy dañina",
    Hazardous: "Peligrosa",
  },
};

export function getUiStrings(langCode: string): UiStrings {
  return TRANSLATIONS[langCode] ?? BASE_EN;
}

export function getLanguageName(langCode: string): string {
  return SUPPORTED_LANGUAGES.find((l) => l.code === langCode)?.label ?? "English";
}

export function getLocalizedCategoryLabel(langCode: string, englishLabel: string): string {
  return CATEGORY_LABELS[langCode]?.[englishLabel] ?? englishLabel;
}
