import { useState, useEffect, useCallback, useRef, useMemo } from "react";
import { AlertTriangle, Bell, CheckCircle2, Info, ShieldAlert, X } from "lucide-react";
import { SidebarLayout } from "./components/SidebarLayout";
import { TodayDashboard } from "./components/TodayDashboard";
import { MyPlanView } from "./components/MyPlanView";
import { IndoorAirView } from "./components/IndoorAirView";
import { CommunityView } from "./components/CommunityView";
import { ImpactView } from "./components/ImpactView";
import { AskCoachView } from "./components/AskCoachView";
import { DataMethodView } from "./components/DataMethodView";
import type {
  AirQualityReport,
  GeoLocation,
  HouseholdProfile,
  ImpactProgress,
  ManualPollutantInput,
  ModelAssumptions,
  NavSection,
  NotificationSettings,
  PlanChecklistItem,
  SmogPresetId,
  TailoredPlan,
} from "./types/air";
import { SUPPORTED_LANGUAGES, getLanguageName } from "./i18n/translations";
import {
  DEFAULT_ASSUMPTIONS,
  DEFAULT_IMPACT_PROGRESS,
  DEFAULT_NOTIFICATION_SETTINGS,
  DEFAULT_PLAN_CHECKLIST,
  buildSimulatedReport,
  cigaretteEquivalentsPerDay,
  estimateIndoorLevels,
} from "./utils/airCalculations";
import { evaluateAlertThresholds } from "./utils/alerts";
import {
  readStoredString,
  resolveLanguageCode,
  resolveTheme,
  toggleThemeValue,
  writeStoredString,
} from "./utils/preferences";
import { safeReadJsonResponse, sanitizePlainText } from "./utils/security";

const DEFAULT_LOCATION: GeoLocation = {
  id: "delhi",
  name: "New Delhi",
  admin1: "Delhi",
  country: "India",
  latitude: 28.6139,
  longitude: 77.209,
};

const DEFAULT_PROFILE: HouseholdProfile = {
  sensitiveGroups: ["Children / Infants"],
  heatingSystem: "gas_furnace",
  cookingFuel: "gas_stove",
  filtrationSetup: "single_hepa",
  commuteMode: "public_transit",
  communityRole: "family_household",
  homeDraftiness: "moderate",
  customNotes: "",
};

const NOTIFICATION_STORAGE_KEY = "clearair_notification_settings_v1";

function loadNotificationSettings(): NotificationSettings {
  try {
    const raw = localStorage.getItem(NOTIFICATION_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<NotificationSettings>;
    if (!Array.isArray(parsed.thresholds)) return DEFAULT_NOTIFICATION_SETTINGS;
    return {
      pushEnabled: Boolean(parsed.pushEnabled),
      thresholds: DEFAULT_NOTIFICATION_SETTINGS.thresholds.map((def) => {
        const match = parsed.thresholds?.find((t) => t.id === def.id);
        return match ? { ...def, enabled: Boolean(match.enabled) } : def;
      }),
      customEnabled: Boolean(parsed.customEnabled),
      customThreshold:
        typeof parsed.customThreshold === "number" &&
        parsed.customThreshold >= 10 &&
        parsed.customThreshold <= 500
          ? parsed.customThreshold
          : DEFAULT_NOTIFICATION_SETTINGS.customThreshold,
      quietHoursEnabled: Boolean(parsed.quietHoursEnabled),
      quietStart:
        typeof parsed.quietStart === "string" && parsed.quietStart
          ? parsed.quietStart
          : DEFAULT_NOTIFICATION_SETTINGS.quietStart,
      quietEnd:
        typeof parsed.quietEnd === "string" && parsed.quietEnd
          ? parsed.quietEnd
          : DEFAULT_NOTIFICATION_SETTINGS.quietEnd,
    };
  } catch {
    return DEFAULT_NOTIFICATION_SETTINGS;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>("today");
  const [language, setLanguage] = useState<string>(() =>
    resolveLanguageCode(
      readStoredString(typeof window !== "undefined" ? window.localStorage : undefined, "clearair_lang_v1", "en")
    )
  );
  const [theme, setTheme] = useState<"light" | "dark">(() =>
    resolveTheme(
      readStoredString(typeof window !== "undefined" ? window.localStorage : undefined, "clearair_theme_v1", "light")
    )
  );
  const [smogPreset, setSmogPreset] = useState<SmogPresetId>("live");
  const [manualPollutants, setManualPollutants] = useState<ManualPollutantInput>({
    aqi: 153,
    pm25: 60,
    pm10: 87,
  });

  const [activeLocation, setActiveLocation] = useState<GeoLocation>(DEFAULT_LOCATION);
  const [profile, setProfile] = useState<HouseholdProfile>(() => {
    try {
      const saved = localStorage.getItem("clearair_profile_v1");
      if (saved) return { ...DEFAULT_PROFILE, ...(JSON.parse(saved) as Partial<HouseholdProfile>) };
    } catch {
      // ignore
    }
    return DEFAULT_PROFILE;
  });

  const [assumptions, setAssumptions] = useState<ModelAssumptions>(() => {
    try {
      const saved = localStorage.getItem("clearair_assumptions_v1");
      if (saved) return { ...DEFAULT_ASSUMPTIONS, ...(JSON.parse(saved) as Partial<ModelAssumptions>) };
    } catch {
      // ignore
    }
    return DEFAULT_ASSUMPTIONS;
  });

  const [checklist, setChecklist] = useState<PlanChecklistItem[]>(() => {
    try {
      const saved = localStorage.getItem("clearair_checklist_v1");
      if (saved) return JSON.parse(saved) as PlanChecklistItem[];
    } catch {
      // ignore
    }
    return DEFAULT_PLAN_CHECKLIST;
  });

  const [impact, setImpact] = useState<ImpactProgress>(() => {
    try {
      const saved = localStorage.getItem("clearair_impact_v1");
      if (saved) return { ...DEFAULT_IMPACT_PROGRESS, ...(JSON.parse(saved) as Partial<ImpactProgress>) };
    } catch {
      // ignore
    }
    return DEFAULT_IMPACT_PROGRESS;
  });

  const [liveAirReport, setLiveAirReport] = useState<AirQualityReport | null>(null);
  const [loadingAir, setLoadingAir] = useState(true);
  const [airError, setAirError] = useState<string | null>(null);
  const [geolocating, setGeolocating] = useState(false);

  const [plan, setPlan] = useState<TailoredPlan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const [alertsDrawerOpen, setAlertsDrawerOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  // Push Notification State
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>(loadNotificationSettings);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const lastNotifiedKeyRef = useRef<string>("");

  const activeAirReport = useMemo(
    () => buildSimulatedReport(liveAirReport, smogPreset, manualPollutants),
    [liveAirReport, smogPreset, manualPollutants]
  );

  // Sync theme class on document root
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") root.classList.add("dark");
    else root.classList.remove("dark");
    writeStoredString(typeof window !== "undefined" ? window.localStorage : undefined, "clearair_theme_v1", theme);
  }, [theme]);

  useEffect(() => {
    writeStoredString(typeof window !== "undefined" ? window.localStorage : undefined, "clearair_lang_v1", language);
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem("clearair_profile_v1", JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, [profile]);

  useEffect(() => {
    try {
      localStorage.setItem("clearair_assumptions_v1", JSON.stringify(assumptions));
    } catch {
      // ignore
    }
  }, [assumptions]);

  useEffect(() => {
    try {
      localStorage.setItem("clearair_checklist_v1", JSON.stringify(checklist));
    } catch {
      // ignore
    }
  }, [checklist]);

  useEffect(() => {
    try {
      localStorage.setItem("clearair_impact_v1", JSON.stringify(impact));
    } catch {
      // ignore
    }
  }, [impact]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(notifSettings));
    } catch {
      // ignore
    }
  }, [notifSettings]);

  // Recompute badge unlocks dynamically
  useEffect(() => {
    const completed = checklist.filter((i) => i.completed);
    const indoorCompleted = completed.filter((i) => i.category === "Indoor air").length;
    const nextUnlocked = new Set<string>(impact.unlockedIds);

    if (completed.length >= 1) nextUnlocked.add("first-step");
    if (impact.streakDays >= 3) nextUnlocked.add("steady-streak");
    if (completed.some((i) => i.id === "n95-commute")) nextUnlocked.add("seal-fit-pro");
    if (completed.some((i) => i.id === "transit-swap")) nextUnlocked.add("clean-commuter");
    if (indoorCompleted >= 3) nextUnlocked.add("sanctuary-builder");
    if (impact.wroteLetter) nextUnlocked.add("civic-voice");
    if (impact.usedSmogLens) nextUnlocked.add("smog-lens-spotter");
    if (impact.sharedAlert && impact.usedSimulator) nextUnlocked.add("neighborhood-anchor");

    const updatedArr = Array.from(nextUnlocked);
    if (updatedArr.length !== impact.unlockedIds.length) {
      setImpact((prev) => ({ ...prev, unlockedIds: updatedArr }));
    }
  }, [checklist, impact.streakDays, impact.wroteLetter, impact.usedSmogLens, impact.sharedAlert, impact.usedSimulator, impact.unlockedIds.length]);

  const fetchAirQuality = useCallback(async (loc: GeoLocation) => {
    setLoadingAir(true);
    setAirError(null);
    try {
      const params = new URLSearchParams({
        lat: String(loc.latitude),
        lon: String(loc.longitude),
        name: loc.name,
        country: loc.country,
      });
      if (loc.admin1) params.set("admin1", loc.admin1);

      const resp = await fetch(`/api/air-quality?${params.toString()}`);
      const parsed = await safeReadJsonResponse<AirQualityReport>(resp);
      if (!parsed.ok || !parsed.data) {
        setAirError(parsed.error ?? "Unable to load live air quality telemetry.");
      } else {
        setLiveAirReport(parsed.data);
      }
    } catch {
      setAirError("Network error fetching local air quality data.");
    } finally {
      setLoadingAir(false);
    }
  }, []);

  useEffect(() => {
    fetchAirQuality(activeLocation);
  }, [activeLocation, fetchAirQuality]);

  const generateTailoredPlan = useCallback(
    async (reportToUse: AirQualityReport, profileToUse: HouseholdProfile, langCode: string) => {
      setLoadingPlan(true);
      setPlanError(null);
      try {
        const resp = await fetch("/api/assistant/routine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            airReport: reportToUse,
            profile: profileToUse,
            language: getLanguageName(langCode),
          }),
        });
        const parsed = await safeReadJsonResponse<TailoredPlan>(resp);
        if (!parsed.ok || !parsed.data || !parsed.data.summary?.trim()) {
          setPlanError(parsed.error ?? "Unable to personalize brief right now (empty AI response).");
        } else {
          setPlan(parsed.data);
        }
      } catch {
        setPlanError("Network error while personalizing brief.");
      } finally {
        setLoadingPlan(false);
      }
    },
    []
  );

  // Evaluate browser push notifications when AQI thresholds cross
  useEffect(() => {
    if (!activeAirReport || !notifSettings.pushEnabled) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;

    const currentAqi = Math.round(activeAirReport.current.usAqi);
    const evaluation = evaluateAlertThresholds(currentAqi, notifSettings, new Date());
    if (!evaluation.triggered || !evaluation.highestThreshold) return;

    const highest = evaluation.highestThreshold;
    const notifyKey = `${activeAirReport.location.id}-${highest.threshold}-${smogPreset}`;
    if (lastNotifiedKeyRef.current === notifyKey) return;
    lastNotifiedKeyRef.current = notifyKey;

    try {
      new Notification(`ClearAir: ${activeAirReport.location.name} AQI ${currentAqi}`, {
        body: `${highest.label} threshold reached. PM2.5 is ${activeAirReport.current.pm25.toFixed(1)} µg/m³. Cleanest window: ${activeAirReport.cleanestWindow.label}.`,
      });
    } catch {
      // ignore
    }
  }, [activeAirReport, notifSettings, smogPreset]);

  const handleUseGeolocation = () => {
    if (!navigator.geolocation) {
      setAirError("Geolocation is unavailable in this browser. Search a city above.");
      return;
    }
    setGeolocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const { latitude, longitude } = pos.coords;
          const resp = await fetch(`/api/location/reverse?lat=${latitude}&lon=${longitude}`);
          const data = (await resp.json()) as { location?: GeoLocation };
          if (data.location) setActiveLocation(data.location);
          else {
            setActiveLocation({
              id: `${latitude.toFixed(2)},${longitude.toFixed(2)}`,
              name: "Current Location",
              country: "",
              latitude,
              longitude,
            });
          }
        } catch {
          setAirError("Unable to resolve city name from GPS.");
        } finally {
          setGeolocating(false);
        }
      },
      () => {
        setGeolocating(false);
        setAirError("Location permission denied. Search any city above.");
      },
      { timeout: 8000 }
    );
  };

  const handleToggleSpeak = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }
    if (!activeAirReport) return;

    const indoor = estimateIndoorLevels(activeAirReport.current.pm25, assumptions);
    const cigs = cigaretteEquivalentsPerDay(activeAirReport.current.pm25);
    const text =
      plan?.summary && !activeAirReport.isSimulated
        ? `${activeAirReport.location.name}. PM2.5 is ${activeAirReport.current.pm25.toFixed(1)} micrograms per cubic meter, ${activeAirReport.category.label}. ${plan.summary}`
        : `${activeAirReport.location.name}. Fine particles are ${activeAirReport.current.pm25.toFixed(1)} micrograms per cubic meter, rated ${activeAirReport.category.label}, roughly ${cigs} cigarette equivalents per day. With windows shut indoor air drops near ${indoor.shutWindows} micrograms per cubic meter, or ${indoor.shutPlusPurifier} with HEPA filtration. Cleanest outdoor window is ${activeAirReport.cleanestWindow.label}.`;

    const utterance = new SpeechSynthesisUtterance(text);
    const langOpt = SUPPORTED_LANGUAGES.find((l) => l.code === language);
    if (langOpt) utterance.lang = langOpt.speechLang;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.cancel();
    setIsSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleToggleMasterPush = async () => {
    setNotifFeedback(null);
    if (!notifSettings.pushEnabled) {
      if (typeof window === "undefined" || !("Notification" in window)) {
        setBrowserPermission("unsupported");
        setNotifSettings((prev) => ({ ...prev, pushEnabled: true }));
        setNotifFeedback("Preferences saved locally.");
        return;
      }
      if (Notification.permission === "default") {
        try {
          const perm = await Notification.requestPermission();
          setBrowserPermission(perm);
        } catch {
          // ignore
        }
      } else {
        setBrowserPermission(Notification.permission);
      }
      setNotifSettings((prev) => ({ ...prev, pushEnabled: true }));
    } else {
      setNotifSettings((prev) => ({ ...prev, pushEnabled: false }));
    }
  };

  const handleSendTestAlert = () => {
    const city = activeAirReport?.location.name ?? "Your Area";
    const aqi = activeAirReport ? Math.round(activeAirReport.current.usAqi) : 142;
    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(`ClearAir Test: ${city} AQI ${aqi}`, {
          body: "Push notifications are active for your selected AQI thresholds.",
        });
        setNotifFeedback(`Test alert sent for ${city} (US AQI ${aqi}).`);
        return;
      } catch {
        // ignore
      }
    }
    setNotifFeedback(`Simulated preview: ${city} US AQI ${aqi}. Grant notification permission for OS alerts.`);
  };

  const handleToggleChecklistItem = (id: string) => {
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextCompleted = !item.completed;
        if (item.co2SavedKg > 0) {
          setImpact((imp) => ({
            ...imp,
            co2AvoidedWinterKg: Math.max(
              0,
              Math.round((imp.co2AvoidedWinterKg + (nextCompleted ? item.co2SavedKg : -item.co2SavedKg)) * 10) / 10
            ),
          }));
        }
        setImpact((imp) => {
          const nextDaily = [...imp.dailyCounts];
          nextDaily[6] = Math.max(0, (nextDaily[6] ?? 0) + (nextCompleted ? 1 : -1));
          return { ...imp, dailyCounts: nextDaily };
        });
        return { ...item, completed: nextCompleted };
      })
    );
  };

  const handleAddCustomChecklistItem = (newItem: {
    title: string;
    category: PlanChecklistItem["category"];
    whyItWorks: string;
    costEffort: string;
  }) => {
    const cleanTitle = sanitizePlainText(newItem.title, 180);
    if (!cleanTitle) return;
    const cleanReason =
      sanitizePlainText(newItem.whyItWorks, 280) ||
      "Reduces household particulate inhalation or winter neighborhood combustion emissions.";
    setChecklist((prev) => [
      {
        id: `custom-${Date.now()}`,
        title: cleanTitle,
        category: newItem.category,
        whyItWorks: cleanReason,
        doseReduction: "Household custom goal",
        costEffort: sanitizePlainText(newItem.costEffort, 60) || "Custom action",
        co2SavedKg: 0,
        completed: false,
      },
      ...prev,
    ]);
  };

  const planCompletionPct =
    checklist.length > 0
      ? Math.round((checklist.filter((c) => c.completed).length / checklist.length) * 100)
      : 0;

  return (
    <>
      <SidebarLayout
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        language={language}
        onChangeLanguage={(code) => setLanguage(resolveLanguageCode(code))}
        theme={theme}
        onToggleTheme={() => setTheme((t) => toggleThemeValue(t))}
        smogPreset={smogPreset}
        onChangeSmogPreset={setSmogPreset}
        manualPollutants={manualPollutants}
        onChangeManualPollutants={setManualPollutants}
        airReport={activeAirReport}
        activeLocation={activeLocation}
        onSelectLocation={(loc) => {
          setSmogPreset("live");
          setActiveLocation(loc);
          setPlan(null);
        }}
        onUseGeolocation={handleUseGeolocation}
        geolocating={geolocating}
        isSpeaking={isSpeaking}
        onToggleSpeak={handleToggleSpeak}
        alertsDrawerOpen={alertsDrawerOpen}
        onToggleAlertsDrawer={() => setAlertsDrawerOpen((o) => !o)}
        profile={profile}
        onOpenProfileModal={() => setProfileModalOpen(true)}
        planCompletionPct={planCompletionPct}
      >
        {/* Top Expandable Alerts Drawer */}
        {alertsDrawerOpen && activeAirReport && (
          <div className="mb-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  Active Air Quality Alerts · {activeAirReport.location.name}
                </h2>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setActiveSection("community");
                    setAlertsDrawerOpen(false);
                  }}
                  className="text-xs font-semibold text-indigo-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  Configure push thresholds →
                </button>
                <button
                  type="button"
                  onClick={() => setAlertsDrawerOpen(false)}
                  aria-label="Close alerts panel"
                  className="p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeAirReport.alerts.map((al) => {
                const Icon =
                  al.severity === "critical"
                    ? ShieldAlert
                    : al.severity === "warning"
                    ? AlertTriangle
                    : al.severity === "advisory"
                    ? Info
                    : CheckCircle2;
                return (
                  <div
                    key={al.id}
                    className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                        <Icon className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>{al.title}</span>
                      </span>
                      <span className="font-mono text-slate-500 dark:text-slate-400">{al.metric}</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{al.detail}</p>
                    <p className="text-xs font-medium text-indigo-700 dark:text-teal-400">
                      Action: {al.actionTip}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Active Navigation Section */}
        {activeSection === "today" && (
          <TodayDashboard
            airReport={activeAirReport}
            loadingAir={loadingAir}
            airError={airError}
            onRetryAir={() => fetchAirQuality(activeLocation)}
            plan={plan}
            loadingPlan={loadingPlan}
            planError={planError}
            onRefreshPlan={() => {
              if (activeAirReport) generateTailoredPlan(activeAirReport, profile, language);
            }}
            assumptions={assumptions}
            impact={impact}
            language={language}
            onNavigate={setActiveSection}
          />
        )}

        {activeSection === "plan" && (
          <MyPlanView
            checklist={checklist}
            onToggleItem={handleToggleChecklistItem}
            onAddCustomItem={handleAddCustomChecklistItem}
            onRemoveItem={(id) => setChecklist((prev) => prev.filter((item) => item.id !== id))}
            airReport={activeAirReport}
            plan={plan}
            loadingPlan={loadingPlan}
            planError={planError}
            onRefreshPlan={() => {
              if (activeAirReport) generateTailoredPlan(activeAirReport, profile, language);
            }}
          />
        )}

        {activeSection === "indoor" && (
          <IndoorAirView
            airReport={activeAirReport}
            assumptions={assumptions}
            language={language}
            onMarkSmogLensUsed={() => setImpact((p) => ({ ...p, usedSmogLens: true }))}
          />
        )}

        {activeSection === "community" && (
          <CommunityView
            airReport={activeAirReport}
            language={language}
            notifSettings={notifSettings}
            onChangeNotifSettings={setNotifSettings}
            browserPermission={browserPermission}
            notifFeedback={notifFeedback}
            onToggleMasterPush={handleToggleMasterPush}
            onSendTestAlert={handleSendTestAlert}
            onMarkAlertShared={() => setImpact((p) => ({ ...p, sharedAlert: true }))}
            onMarkLetterWrote={() => setImpact((p) => ({ ...p, wroteLetter: true }))}
          />
        )}

        {activeSection === "impact" && (
          <ImpactView
            airReport={activeAirReport}
            assumptions={assumptions}
            impact={impact}
            checklist={checklist}
            onMarkSimulatorUsed={() => setImpact((p) => ({ ...p, usedSimulator: true }))}
          />
        )}

        {activeSection === "coach" && (
          <AskCoachView airReport={activeAirReport} profile={profile} language={language} />
        )}

        {activeSection === "method" && (
          <DataMethodView assumptions={assumptions} onChangeAssumptions={setAssumptions} />
        )}
      </SidebarLayout>

      {/* Household Setup Modal */}
      {profileModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Household Setup"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Household Setup
              </h2>
              <button
                type="button"
                onClick={() => setProfileModalOpen(false)}
                aria-label="Close household setup modal"
                className="p-1 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                Sensitive household members
              </div>
              <div className="flex flex-wrap gap-2">
                {["Children / Infants", "Asthma / COPD", "Older Adults (65+)", "Outdoor Worker"].map(
                  (grp) => {
                    const active = profile.sensitiveGroups.includes(grp);
                    return (
                      <button
                        key={grp}
                        type="button"
                        aria-pressed={active}
                        onClick={() =>
                          setProfile((prev) => ({
                            ...prev,
                            sensitiveGroups: active
                              ? prev.sensitiveGroups.filter((g) => g !== grp)
                              : [...prev.sensitiveGroups, grp],
                          }))
                        }
                        className={`px-3 py-1.5 text-xs rounded-lg border cursor-pointer ${
                          active
                            ? "bg-indigo-600 border-indigo-600 text-white"
                            : "bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                        }`}
                      >
                        {grp}
                      </button>
                    );
                  }
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label htmlFor="profile-heating-select" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Heating system
                </label>
                <select
                  id="profile-heating-select"
                  value={profile.heatingSystem}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      heatingSystem: e.target.value as HouseholdProfile["heatingSystem"],
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="gas_furnace">Gas furnace / boiler</option>
                  <option value="wood_solid">Wood / solid fuel stove</option>
                  <option value="electric_heatpump">Electric heat pump</option>
                  <option value="district_radiator">District radiator heating</option>
                </select>
              </div>

              <div>
                <label htmlFor="profile-cooking-select" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Cooking fuel
                </label>
                <select
                  id="profile-cooking-select"
                  value={profile.cookingFuel}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      cookingFuel: e.target.value as HouseholdProfile["cookingFuel"],
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="gas_stove">Gas burner</option>
                  <option value="electric_induction">Electric / Induction</option>
                  <option value="biomass_kerosene">Biomass / Kerosene</option>
                </select>
              </div>

              <div>
                <label htmlFor="profile-filtration-select" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Indoor filtration
                </label>
                <select
                  id="profile-filtration-select"
                  value={profile.filtrationSetup}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      filtrationSetup: e.target.value as HouseholdProfile["filtrationSetup"],
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="none">No air purifier yet</option>
                  <option value="single_hepa">Single HEPA room unit</option>
                  <option value="multi_hepa">Multiple HEPA units</option>
                  <option value="diy_corsi_rosenthal">DIY Corsi-Rosenthal box</option>
                </select>
              </div>

              <div>
                <label htmlFor="profile-commute-select" className="block font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Primary commute
                </label>
                <select
                  id="profile-commute-select"
                  value={profile.commuteMode}
                  onChange={(e) =>
                    setProfile((p) => ({
                      ...p,
                      commuteMode: e.target.value as HouseholdProfile["commuteMode"],
                    }))
                  }
                  className="w-full h-9 px-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="public_transit">Public transit (Rail / Bus)</option>
                  <option value="solo_car">Solo car commute</option>
                  <option value="carpool_ev">Carpool / EV</option>
                  <option value="walk_bike">Walk / Bike</option>
                  <option value="remote_home">Remote / Home-based</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setProfileModalOpen(false);
                  if (activeAirReport) generateTailoredPlan(activeAirReport, profile, language);
                }}
                className="h-9 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
              >
                Save &amp; Update Coach Brief
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
