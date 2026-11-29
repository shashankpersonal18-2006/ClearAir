import { useState, useEffect, useRef } from "react";
import {
  MapPin,
  Phone,
  ExternalLink,
  Search,
  Send,
  Plus,
  Check,
  Trash2,
  Globe,
  Bookmark,
  Bell,
  BellOff,
  RotateCcw,
} from "lucide-react";
import type {
  AirQualityReport,
  AssistantChatMessage,
  HouseholdProfile,
  HouseholdReadinessItem,
  MedicalFacility,
  MedicalSearchIntel,
  NotificationSettings,
} from "../types/air";

interface MedicalAndAdvisorSectionProps {
  airReport: AirQualityReport | null;
  profile: HouseholdProfile;
}

const NOTIFICATION_STORAGE_KEY = "clearair_notification_settings_v1";

const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
  pushEnabled: false,
  thresholds: [
    {
      id: "aqi-51",
      threshold: 51,
      label: "Moderate",
      description: "Alert unusually sensitive individuals to monitor symptoms.",
      enabled: false,
    },
    {
      id: "aqi-101",
      threshold: 101,
      label: "Unhealthy for Sensitive Groups",
      description: "Warn households with children, asthma, COPD, or older adults.",
      enabled: true,
    },
    {
      id: "aqi-151",
      threshold: 151,
      label: "Unhealthy",
      description: "Move outdoor exertion indoors and close ventilation dampers.",
      enabled: true,
    },
    {
      id: "aqi-201",
      threshold: 201,
      label: "Very Unhealthy",
      description: "High-priority winter smog alert; run HEPA filtration continuously.",
      enabled: true,
    },
    {
      id: "aqi-301",
      threshold: 301,
      label: "Hazardous",
      description: "Emergency air quality alert for all residents.",
      enabled: true,
    },
  ],
  customEnabled: false,
  customThreshold: 125,
  quietHoursEnabled: false,
  quietStart: "22:00",
  quietEnd: "07:00",
};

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

function isWithinQuietHours(start: string, end: string): boolean {
  const now = new Date();
  const currentMins = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = start.split(":").map(Number);
  const [eh, em] = end.split(":").map(Number);
  if (!Number.isFinite(sh) || !Number.isFinite(sm) || !Number.isFinite(eh) || !Number.isFinite(em)) {
    return false;
  }
  const startMins = sh * 60 + sm;
  const endMins = eh * 60 + em;
  if (startMins <= endMins) {
    return currentMins >= startMins && currentMins < endMins;
  }
  return currentMins >= startMins || currentMins < endMins;
}

const DEFAULT_READINESS_ITEMS: HouseholdReadinessItem[] = [
  {
    id: "n95-masks",
    label: "Fitted N95 / FFP2 / KF94 Masks (Adult & Child sizes)",
    category: "Respirators",
    quantityOrStatus: "14 days supply",
    ready: true,
    note: "Check nose-wire seal before outdoor commutes above AQI 100",
  },
  {
    id: "hepa-filter",
    label: "HEPA / MERV-13 Replacement Filter Cartridge",
    category: "Filtration",
    quantityOrStatus: "Installed · Inspect monthly",
    ready: true,
    note: "Heavy winter smog saturates filter pleats twice as fast",
  },
  {
    id: "rescue-inhaler",
    label: "Rescue Inhaler (Albuterol) & Spacer Chamber",
    category: "Medication",
    quantityOrStatus: "Verify expiry date",
    ready: false,
    note: "Confirm school nurse and travel bag each have a non-expired unit",
  },
  {
    id: "pulse-ox",
    label: "Fingertip Pulse Oximeter & Saline Nasal Spray",
    category: "Monitoring",
    quantityOrStatus: "Ready",
    ready: true,
    note: "Use saline rinse after high-PM2.5 commutes to clear nasal mucosa",
  },
];

const QUICK_CHAT_PROMPTS = [
  "Is it safe for children to walk to school today?",
  "How do I build a $40 DIY Corsi-Rosenthal air purifier?",
  "Are there active winter smog advisories or burn bans in this city?",
  "What symptoms mean we should visit urgent care during severe smog?",
];

export function MedicalAndAdvisorSection({ airReport, profile }: MedicalAndAdvisorSectionProps) {
  const [activeTab, setActiveTab] = useState<"nearby" | "grounded" | "readiness" | "alerts">("nearby");

  // Nearby facilities from OpenStreetMap Overpass
  const [facilities, setFacilities] = useState<MedicalFacility[]>([]);
  const [loadingFacilities, setLoadingFacilities] = useState(false);
  const [facilitiesError, setFacilitiesError] = useState<string | null>(null);
  const [facilityFilter, setFacilityFilter] = useState<"All" | MedicalFacility["category"]>("All");
  const [facilityQuery, setFacilityQuery] = useState("");

  // Grounded Web Medical & Clean-Air Shelter Search
  const [searchFocus, setSearchFocus] = useState(
    "respiratory clinics, 24-hour pharmacies, and municipal clean-air shelters"
  );
  const [searchIntel, setSearchIntel] = useState<MedicalSearchIntel | null>(null);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const [searchWebError, setSearchWebError] = useState<string | null>(null);

  // Household Medical Readiness Kit (persisted in localStorage)
  const [readiness, setReadiness] = useState<HouseholdReadinessItem[]>(() => {
    try {
      const saved = localStorage.getItem("clearair_readiness_v1");
      if (saved) return JSON.parse(saved) as HouseholdReadinessItem[];
    } catch {
      // ignore storage errors
    }
    return DEFAULT_READINESS_ITEMS;
  });
  const [newItemLabel, setNewItemLabel] = useState("");
  const [newItemQty, setNewItemQty] = useState("");

  // AQI Push Notification Settings (persisted in localStorage)
  const [notifSettings, setNotifSettings] = useState<NotificationSettings>(loadNotificationSettings);
  const [browserPermission, setBrowserPermission] = useState<NotificationPermission | "unsupported">(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
    return Notification.permission;
  });
  const [notifFeedback, setNotifFeedback] = useState<string | null>(null);
  const lastNotifiedKeyRef = useRef<string>("");

  // Conversational GenAI Advisor
  const [messages, setMessages] = useState<AssistantChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [chatLoading, setChatLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem("clearair_readiness_v1", JSON.stringify(readiness));
    } catch {
      // ignore storage errors
    }
  }, [readiness]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTIFICATION_STORAGE_KEY, JSON.stringify(notifSettings));
    } catch {
      // ignore storage errors
    }
  }, [notifSettings]);

  // Evaluate live AQI against user's enabled Push notification thresholds
  useEffect(() => {
    if (!airReport || !notifSettings.pushEnabled) return;
    if (typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    if (
      notifSettings.quietHoursEnabled &&
      isWithinQuietHours(notifSettings.quietStart, notifSettings.quietEnd)
    ) {
      return;
    }

    const currentAqi = Math.round(airReport.current.usAqi);
    const activeThresholds = notifSettings.thresholds
      .filter((t) => t.enabled && currentAqi >= t.threshold)
      .map((t) => ({ threshold: t.threshold, label: t.label }));

    if (notifSettings.customEnabled && currentAqi >= notifSettings.customThreshold) {
      activeThresholds.push({
        threshold: notifSettings.customThreshold,
        label: `Custom Alert (AQI ≥ ${notifSettings.customThreshold})`,
      });
    }

    if (activeThresholds.length === 0) return;

    activeThresholds.sort((a, b) => b.threshold - a.threshold);
    const highest = activeThresholds[0];
    const notifyKey = `${airReport.location.id}-${highest.threshold}-${airReport.fetchedAt}`;
    if (lastNotifiedKeyRef.current === notifyKey) return;
    lastNotifiedKeyRef.current = notifyKey;

    try {
      new Notification(`ClearAir Alert: ${airReport.location.name} AQI ${currentAqi}`, {
        body: `${highest.label} threshold reached (≥ ${highest.threshold}). PM2.5 is ${airReport.current.pm25.toFixed(1)} µg/m³. Cleanest window: ${airReport.cleanestWindow.label}.`,
      });
    } catch {
      // ignore browser notification errors in restricted contexts
    }
  }, [airReport, notifSettings]);

  useEffect(() => {
    if (!airReport) return;
    let cancelled = false;

    const loadFacilities = async () => {
      setLoadingFacilities(true);
      setFacilitiesError(null);
      try {
        const resp = await fetch(
          `/api/medical/nearby?lat=${airReport.location.latitude}&lon=${airReport.location.longitude}`
        );
        const data = (await resp.json()) as { facilities?: MedicalFacility[]; error?: string };
        if (cancelled) return;
        if (!resp.ok) {
          setFacilitiesError(data.error ?? "Unable to load nearby clinics.");
          setFacilities([]);
        } else {
          setFacilities(data.facilities ?? []);
        }
      } catch {
        if (!cancelled) {
          setFacilitiesError("Could not reach nearby medical directory.");
        }
      } finally {
        if (!cancelled) setLoadingFacilities(false);
      }
    };

    loadFacilities();
    setSearchIntel(null);
    return () => {
      cancelled = true;
    };
  }, [airReport?.location.latitude, airReport?.location.longitude]);

  const handleGroundedCareSearch = async (customFocus?: string) => {
    if (!airReport) return;
    const focusToUse = customFocus ?? searchFocus;
    setSearchingWeb(true);
    setSearchWebError(null);
    try {
      const resp = await fetch("/api/medical/search-grounding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cityName: airReport.location.name,
          country: airReport.location.country,
          latitude: airReport.location.latitude,
          longitude: airReport.location.longitude,
          focus: focusToUse,
        }),
      });
      const data = (await resp.json()) as MedicalSearchIntel & { error?: string };
      if (!resp.ok) {
        setSearchWebError(data.error ?? "Live search failed.");
      } else {
        setSearchIntel(data);
      }
    } catch {
      setSearchWebError("Network error while searching live local resources.");
    } finally {
      setSearchingWeb(false);
    }
  };

  const handleSaveFacilityToKit = (facility: MedicalFacility) => {
    const id = `fac-${facility.id}`;
    if (readiness.some((r) => r.id === id)) return;
    setReadiness((prev) => [
      {
        id,
        label: `${facility.name} (${facility.category})`,
        category: "Monitoring",
        quantityOrStatus: `${facility.distanceKm} km away`,
        ready: true,
        note: [facility.address, facility.phone].filter(Boolean).join(" · "),
      },
      ...prev,
    ]);
    setActiveTab("readiness");
  };

  const handleAddReadinessItem = (e: React.FormEvent) => {
    e.preventDefault();
    const label = newItemLabel.trim();
    if (!label) return;
    setReadiness((prev) => [
      {
        id: `custom-${Date.now()}`,
        label,
        category: "Medication",
        quantityOrStatus: newItemQty.trim() || "Tracked",
        ready: false,
        note: "Custom family readiness item",
      },
      ...prev,
    ]);
    setNewItemLabel("");
    setNewItemQty("");
  };

  const handleSendChat = async (promptText?: string) => {
    const text = (promptText ?? chatInput).trim();
    if (!text || chatLoading) return;

    const userMsg: AssistantChatMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    if (!promptText) setChatInput("");
    setChatLoading(true);
    setChatError(null);

    try {
      const resp = await fetch("/api/assistant/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: text,
          airReport,
          profile,
          useSearchGrounding,
          history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
        }),
      });
      const data = (await resp.json()) as {
        reply?: string;
        sources?: AssistantChatMessage["sources"];
        error?: string;
      };
      if (!resp.ok) {
        setChatError(data.error ?? "Assistant could not reply right now.");
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            text: data.reply ?? "",
            sources: data.sources,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    } catch {
      setChatError("Network error reaching the ClearAir advisor.");
    } finally {
      setChatLoading(false);
    }
  };

  const handleToggleMasterPush = async () => {
    setNotifFeedback(null);
    if (!notifSettings.pushEnabled) {
      if (typeof window === "undefined" || !("Notification" in window)) {
        setBrowserPermission("unsupported");
        setNotifSettings((prev) => ({ ...prev, pushEnabled: true }));
        setNotifFeedback("Preferences saved locally. Browser push notifications are unavailable in this environment.");
        return;
      }

      if (Notification.permission === "default") {
        try {
          const perm = await Notification.requestPermission();
          setBrowserPermission(perm);
          if (perm === "denied") {
            setNotifFeedback("Browser notification permission was blocked. Enable notifications in your site settings to receive OS alerts; your preferences are saved below.");
          }
        } catch {
          setNotifFeedback("Preferences saved locally. Could not prompt for browser notification permission.");
        }
      } else {
        setBrowserPermission(Notification.permission);
      }

      setNotifSettings((prev) => ({ ...prev, pushEnabled: true }));
    } else {
      setNotifSettings((prev) => ({ ...prev, pushEnabled: false }));
      setNotifFeedback("Push notifications paused. Threshold selections remain saved.");
    }
  };

  const handleToggleThreshold = (id: string) => {
    setNotifSettings((prev) => ({
      ...prev,
      thresholds: prev.thresholds.map((t) =>
        t.id === id ? { ...t, enabled: !t.enabled } : t
      ),
    }));
  };

  const handleSendTestAlert = () => {
    const city = airReport?.location.name ?? "Your Area";
    const aqi = airReport ? Math.round(airReport.current.usAqi) : 142;

    if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
      try {
        new Notification(`ClearAir Test Alert: ${city} AQI ${aqi}`, {
          body: "Push notifications are active for your selected AQI thresholds.",
        });
        setNotifFeedback(`Test push alert sent for ${city} (US AQI ${aqi}).`);
        return;
      } catch {
        // fallback message below
      }
    }
    setNotifFeedback(
      `Simulated preview: "ClearAir Alert — ${city} reached US AQI ${aqi}." Grant browser notification permission for OS-level push alerts.`
    );
  };

  const filteredFacilities = facilities.filter((f) => {
    const matchesCat = facilityFilter === "All" || f.category === facilityFilter;
    const q = facilityQuery.trim().toLowerCase();
    const matchesQ =
      !q || f.name.toLowerCase().includes(q) || f.address.toLowerCase().includes(q);
    return matchesCat && matchesQ;
  });

  const readyCount = readiness.filter((r) => r.ready).length;
  const activeThresholdCount =
    notifSettings.thresholds.filter((t) => t.enabled).length +
    (notifSettings.customEnabled ? 1 : 0);

  return (
    <section id="medical-alerts" className="py-12">
      <div className="mb-8">
        <p className="text-xs font-medium text-teal-700">Healthcare &amp; Direct Advisory</p>
        <h2
          className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          style={{ textWrap: "balance" }}
        >
          Medical Resource Tracker &amp; Smog Advisor
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-2xl">
          Locate nearby hospitals, respiratory clinics, and pharmacies around{" "}
          {airReport ? airReport.location.name : "your selected city"}, verify household medical readiness, or ask our Gemini-powered advisor location-specific questions.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 Columns: Medical Resource Tracking */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg">
              <button
                type="button"
                onClick={() => setActiveTab("nearby")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "nearby"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Nearby Clinics ({facilities.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("grounded")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "grounded"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Care Search
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("readiness")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "readiness"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Family Kit ({readyCount}/{readiness.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("alerts")}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === "alerts"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Push Alerts ({activeThresholdCount})
              </button>
            </div>

            {airReport && (
              <span className="text-xs text-slate-500 font-mono">
                Radius 7 km · {airReport.location.name}
              </span>
            )}
          </div>

          {activeTab === "nearby" && (
            <div>
              <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={facilityQuery}
                    onChange={(e) => setFacilityQuery(e.target.value)}
                    placeholder="Filter facilities by name or street..."
                    aria-label="Filter nearby medical facilities"
                    className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 border border-slate-200 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
                  />
                </div>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {(["All", "Hospital", "Clinic", "Pharmacy", "Urgent Care"] as const).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFacilityFilter(cat)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        facilityFilter === cat
                          ? "bg-teal-700 text-white"
                          : "bg-slate-100 text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
              </div>

              {loadingFacilities ? (
                <div className="p-6 space-y-3 animate-pulse">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-14 bg-slate-100 rounded-lg" />
                  ))}
                </div>
              ) : facilitiesError ? (
                <div className="p-6 text-sm text-slate-600 space-y-3">
                  <p>{facilitiesError}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("grounded");
                      handleGroundedCareSearch();
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
                  >
                    Run Live Web Care Search Instead
                  </button>
                </div>
              ) : filteredFacilities.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No mapped {facilityFilter === "All" ? "medical facilities" : facilityFilter.toLowerCase()} matched within 7 km. Try{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab("grounded");
                      handleGroundedCareSearch();
                    }}
                    className="text-teal-700 font-medium underline underline-offset-2 cursor-pointer"
                  >
                    Live Web Care Search
                  </button>
                  .
                </div>
              ) : (
                <div className="divide-y divide-slate-200 max-h-[520px] overflow-y-auto">
                  {filteredFacilities.map((fac) => (
                    <div
                      key={fac.id}
                      className="px-6 py-4 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-teal-800">{fac.category}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums">{fac.distanceKm.toFixed(1)} km</span>
                          {fac.emergency && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-rose-700 font-medium">Emergency Care</span>
                            </>
                          )}
                        </div>
                        <div className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                          {fac.name}
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3 h-3 shrink-0" aria-hidden="true" />
                            {fac.address}
                          </span>
                          {fac.phone && (
                            <span className="inline-flex items-center gap-1 font-mono">
                              <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
                              {fac.phone}
                            </span>
                          )}
                          {fac.openingHours && <span>Hours: {fac.openingHours}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleSaveFacilityToKit(fac)}
                          title="Save to Family Readiness Kit"
                          className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Save</span>
                        </button>
                        <a
                          href={fac.osmUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 text-xs font-medium text-teal-800 bg-teal-50 border border-teal-200 hover:bg-teal-100 rounded-md inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <span>Map</span>
                          <ExternalLink className="w-3 h-3" aria-hidden="true" />
                        </a>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "grounded" && (
            <div className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">
                  Search live local medical, pharmacy, and clean-air shelter resources
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    value={searchFocus}
                    onChange={(e) => setSearchFocus(e.target.value)}
                    className="flex-1 h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                  />
                  <button
                    type="button"
                    onClick={() => handleGroundedCareSearch()}
                    disabled={searchingWeb || !airReport}
                    className="h-10 px-4 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 inline-flex items-center justify-center gap-1.5"
                  >
                    <Globe className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{searchingWeb ? "Searching..." : "Search Live Web"}</span>
                  </button>
                </div>

                <div className="mt-2.5 flex flex-wrap gap-2">
                  {[
                    "24-hour pharmacies & nebulizer supplies",
                    "Pediatric respiratory & asthma urgent care",
                    "Public clean-air libraries & winter smog shelters",
                  ].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => {
                        setSearchFocus(preset);
                        handleGroundedCareSearch(preset);
                      }}
                      className="px-2.5 py-1 text-xs text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              {searchWebError && (
                <div role="alert" className="p-3.5 text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-lg">
                  {searchWebError}
                </div>
              )}

              {searchingWeb ? (
                <div className="space-y-3 animate-pulse">
                  <div className="h-4 w-3/4 bg-slate-100 rounded" />
                  <div className="h-4 w-full bg-slate-100 rounded" />
                  <div className="h-4 w-5/6 bg-slate-100 rounded" />
                </div>
              ) : searchIntel ? (
                <div className="space-y-4">
                  <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                    {searchIntel.summaryMarkdown}
                  </div>
                  {searchIntel.sources.length > 0 && (
                    <div>
                      <div className="text-xs font-semibold text-slate-700 mb-2">
                        Verified Grounding Sources
                      </div>
                      <ul className="space-y-1.5">
                        {searchIntel.sources.map((src) => (
                          <li key={src.uri}>
                            <a
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 text-xs text-teal-700 hover:underline"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                              <span className="truncate max-w-md">{src.title}</span>
                            </a>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-xs text-slate-500">
                  Run a live search to retrieve current respiratory clinics, 24-hour pharmacies, and municipal clean-air shelter directories for{" "}
                  {airReport ? airReport.location.name : "this city"}.
                </p>
              )}
            </div>
          )}

          {activeTab === "readiness" && (
            <div className="p-6 space-y-5">
              <form onSubmit={handleAddReadinessItem} className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={newItemLabel}
                  onChange={(e) => setNewItemLabel(e.target.value)}
                  placeholder="Add medication, clinic contact, or supply..."
                  className="flex-1 h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                />
                <input
                  type="text"
                  value={newItemQty}
                  onChange={(e) => setNewItemQty(e.target.value)}
                  placeholder="Qty / status"
                  className="sm:w-36 h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                />
                <button
                  type="submit"
                  className="h-10 px-4 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Add Item</span>
                </button>
              </form>

              <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg">
                {readiness.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 flex items-start justify-between gap-3 bg-white"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setReadiness((prev) =>
                          prev.map((r) => (r.id === item.id ? { ...r, ready: !r.ready } : r))
                        )
                      }
                      aria-label={`Mark ${item.label} as ${item.ready ? "needs attention" : "ready"}`}
                      className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                        item.ready
                          ? "bg-teal-700 border-teal-700 text-white"
                          : "bg-white border-slate-300 text-transparent hover:border-teal-700"
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>

                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span>{item.category}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-slate-700">{item.quantityOrStatus}</span>
                        <span aria-hidden="true">·</span>
                        <span className={item.ready ? "text-emerald-700 font-medium" : "text-amber-700 font-medium"}>
                          {item.ready ? "Ready" : "Check / Restock"}
                        </span>
                      </div>
                      <div className="text-sm font-medium text-slate-900 mt-0.5">{item.label}</div>
                      {item.note && <p className="text-xs text-slate-500 mt-0.5">{item.note}</p>}
                    </div>

                    <button
                      type="button"
                      onClick={() => setReadiness((prev) => prev.filter((r) => r.id !== item.id))}
                      aria-label={`Remove ${item.label}`}
                      className="p-1.5 text-slate-400 hover:text-rose-700 rounded cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "alerts" && (
            <div className="p-6 space-y-6">
              {/* Master Push Toggle */}
              <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3">
                  {notifSettings.pushEnabled ? (
                    <Bell className="w-5 h-5 text-teal-700 mt-0.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <BellOff className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" aria-hidden="true" />
                  )}
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      AQI Threshold Push Notifications
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Receive browser alerts whenever {airReport ? airReport.location.name : "your city"} crosses an enabled AQI trigger. Preferences save automatically in local storage.
                    </p>
                    <div className="mt-1.5 text-[11px] font-mono text-slate-500">
                      Browser permission:{" "}
                      <span className="text-slate-800 font-medium">
                        {browserPermission === "unsupported"
                          ? "Not supported in this browser"
                          : browserPermission === "granted"
                          ? "Granted"
                          : browserPermission === "denied"
                          ? "Blocked in site settings"
                          : "Not requested yet"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={handleSendTestAlert}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md whitespace-nowrap cursor-pointer"
                  >
                    Test Alert
                  </button>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notifSettings.pushEnabled}
                    aria-label="Enable push notifications"
                    onClick={handleToggleMasterPush}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 ${
                      notifSettings.pushEnabled ? "bg-teal-700" : "bg-slate-300"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-150 ${
                        notifSettings.pushEnabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              </div>

              {notifFeedback && (
                <div className="p-3 bg-teal-50 border border-teal-200 rounded-lg text-xs text-teal-900">
                  {notifFeedback}
                </div>
              )}

              {/* Specific AQI Threshold Toggles */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-semibold text-slate-900">
                    Trigger Thresholds (US AQI Scale)
                  </h4>
                  {airReport && (
                    <span className="text-xs font-mono text-slate-500 tabular-nums">
                      Current: AQI {Math.round(airReport.current.usAqi)}
                    </span>
                  )}
                </div>

                <div className="divide-y divide-slate-200 border border-slate-200 rounded-lg bg-white">
                  {notifSettings.thresholds.map((item) => {
                    const currentlyBreached =
                      airReport !== null && Math.round(airReport.current.usAqi) >= item.threshold;

                    return (
                      <div
                        key={item.id}
                        className="p-4 flex items-center justify-between gap-4"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                              AQI ≥ {item.threshold}
                            </span>
                            <span className="text-xs text-slate-400" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-sm font-medium text-slate-800">
                              {item.label}
                            </span>
                            {currentlyBreached && (
                              <>
                                <span className="text-xs text-slate-400" aria-hidden="true">
                                  ·
                                </span>
                                <span className="text-xs font-medium text-amber-700">
                                  Active now
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{item.description}</p>
                        </div>

                        <button
                          type="button"
                          role="switch"
                          aria-checked={item.enabled}
                          aria-label={`Toggle push notifications for AQI ${item.threshold} and above`}
                          onClick={() => handleToggleThreshold(item.id)}
                          className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 ${
                            item.enabled ? "bg-teal-700" : "bg-slate-200"
                          }`}
                        >
                          <span
                            className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-150 ${
                              item.enabled ? "translate-x-5" : "translate-x-0"
                            }`}
                          />
                        </button>
                      </div>
                    );
                  })}

                  {/* Custom Numeric AQI Threshold */}
                  <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <label
                          htmlFor="custom-aqi-threshold"
                          className="text-sm font-semibold text-slate-900"
                        >
                          Custom Threshold
                        </label>
                        <input
                          id="custom-aqi-threshold"
                          type="number"
                          min={10}
                          max={500}
                          step={5}
                          value={notifSettings.customThreshold}
                          onChange={(e) => {
                            const nextVal = Math.max(10, Math.min(500, Number(e.target.value) || 10));
                            setNotifSettings((prev) => ({ ...prev, customThreshold: nextVal }));
                          }}
                          className="w-20 h-8 px-2 text-xs font-mono tabular-nums bg-slate-50 border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-teal-700"
                        />
                        <span className="text-xs text-slate-500 font-mono">US AQI</span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Set an exact numeric alert level for school pickups or medical sensitivity.
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={notifSettings.customEnabled}
                      aria-label="Toggle custom AQI threshold push notification"
                      onClick={() =>
                        setNotifSettings((prev) => ({
                          ...prev,
                          customEnabled: !prev.customEnabled,
                        }))
                      }
                      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2 ${
                        notifSettings.customEnabled ? "bg-teal-700" : "bg-slate-200"
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition duration-150 ${
                          notifSettings.customEnabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </button>
                  </div>
                </div>
              </div>

              {/* Quiet Hours & Reset */}
              <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={notifSettings.quietHoursEnabled}
                      onChange={(e) =>
                        setNotifSettings((prev) => ({
                          ...prev,
                          quietHoursEnabled: e.target.checked,
                        }))
                      }
                      className="accent-teal-700 rounded cursor-pointer"
                    />
                    <span>Quiet Hours</span>
                  </label>
                  {notifSettings.quietHoursEnabled && (
                    <div className="flex items-center gap-1.5 text-xs font-mono text-slate-700">
                      <input
                        type="time"
                        aria-label="Quiet hours start"
                        value={notifSettings.quietStart}
                        onChange={(e) =>
                          setNotifSettings((prev) => ({ ...prev, quietStart: e.target.value }))
                        }
                        className="h-8 px-2 bg-white border border-slate-300 rounded text-xs"
                      />
                      <span>to</span>
                      <input
                        type="time"
                        aria-label="Quiet hours end"
                        value={notifSettings.quietEnd}
                        onChange={(e) =>
                          setNotifSettings((prev) => ({ ...prev, quietEnd: e.target.value }))
                        }
                        className="h-8 px-2 bg-white border border-slate-300 rounded text-xs"
                      />
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNotifSettings(DEFAULT_NOTIFICATION_SETTINGS);
                    setNotifFeedback("Notification preferences reset to defaults.");
                  }}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 cursor-pointer self-start sm:self-auto"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reset Defaults</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Right 5 Columns: Conversational GenAI Smog & Health Advisor */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl flex flex-col h-[620px]">
          <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">ClearAir GenAI Advisor</h3>
              <p className="text-xs text-slate-500">
                Context: {airReport ? `${airReport.location.name} · AQI ${Math.round(airReport.current.usAqi)}` : "Loading..."}
              </p>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={useSearchGrounding}
                onChange={(e) => setUseSearchGrounding(e.target.checked)}
                className="accent-teal-700 rounded cursor-pointer"
              />
              <span>Live Web Search</span>
            </label>
          </div>

          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {messages.length === 0 ? (
              <div className="space-y-4">
                <p className="text-sm text-slate-600 leading-relaxed">
                  Ask anything about navigating today&apos;s winter smog—commute timing, mask fit for kids, DIY filtration, or local air pollution advisories.
                </p>
                <div className="space-y-2">
                  <div className="text-xs font-medium text-slate-500">Suggested Questions</div>
                  {QUICK_CHAT_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSendChat(q)}
                      className="w-full text-left px-3.5 py-2.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg transition-colors cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === "user" ? "items-end" : "items-start"
                  }`}
                >
                  <div
                    className={`max-w-[90%] rounded-lg px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                      msg.role === "user"
                        ? "bg-teal-700 text-white"
                        : "bg-slate-50 border border-slate-200 text-slate-800"
                    }`}
                  >
                    {msg.text}
                  </div>
                  {msg.sources && msg.sources.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 px-1">
                      {msg.sources.map((src) => (
                        <a
                          key={src.uri}
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] text-teal-700 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                          <span className="truncate max-w-[200px]">{src.title}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            {chatLoading && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-500">
                Analyzing live telemetry and preparing response...
              </div>
            )}

            {chatError && (
              <div role="alert" className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800">
                {chatError}
              </div>
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="p-4 border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask about smog alerts, masks, routes..."
              aria-label="Ask the ClearAir advisor"
              className="flex-1 h-10 px-3.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              aria-label="Send message"
              className="h-10 px-4 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Ask</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
