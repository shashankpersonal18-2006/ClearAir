import { useState, useEffect, useRef } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BookOpen,
  CheckSquare,
  Compass,
  Home,
  Languages,
  MapPin,
  Menu,
  MessageSquare,
  Moon,
  Search,
  SlidersHorizontal,
  Sun,
  TrendingUp,
  Users,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import type {
  AirQualityReport,
  GeoLocation,
  HouseholdProfile,
  ManualPollutantInput,
  NavSection,
  SmogPresetId,
} from "../types/air";
import { SUPPORTED_LANGUAGES, getUiStrings } from "../i18n/translations";
import { SMOG_PRESETS, pm10ToUsAqi, pm25ToUsAqi, usAqiToPm25 } from "../utils/airCalculations";
import { parseFiniteNumber, safeReadJsonResponse } from "../utils/security";

interface SidebarLayoutProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  language: string;
  onChangeLanguage: (code: string) => void;
  theme: "light" | "dark";
  onToggleTheme: () => void;
  smogPreset: SmogPresetId;
  onChangeSmogPreset: (preset: SmogPresetId) => void;
  manualPollutants: ManualPollutantInput;
  onChangeManualPollutants: (next: ManualPollutantInput) => void;
  airReport: AirQualityReport | null;
  activeLocation: GeoLocation;
  onSelectLocation: (loc: GeoLocation) => void;
  onUseGeolocation: () => void;
  geolocating: boolean;
  isSpeaking: boolean;
  onToggleSpeak: () => void;
  alertsDrawerOpen: boolean;
  onToggleAlertsDrawer: () => void;
  profile: HouseholdProfile;
  onOpenProfileModal: () => void;
  planCompletionPct: number;
  children: React.ReactNode;
}

const PRESET_CITIES: GeoLocation[] = [
  { id: "delhi", name: "New Delhi", admin1: "Delhi", country: "India", latitude: 28.6139, longitude: 77.209 },
  { id: "slc", name: "Salt Lake City", admin1: "Utah", country: "United States", latitude: 40.7608, longitude: -111.891 },
  { id: "krakow", name: "Krakow", admin1: "Lesser Poland", country: "Poland", latitude: 50.0647, longitude: 19.945 },
  { id: "lahore", name: "Lahore", admin1: "Punjab", country: "Pakistan", latitude: 31.5204, longitude: 74.3587 },
];

export function SidebarLayout({
  activeSection,
  onSelectSection,
  language,
  onChangeLanguage,
  theme,
  onToggleTheme,
  smogPreset,
  onChangeSmogPreset,
  manualPollutants,
  onChangeManualPollutants,
  airReport,
  activeLocation,
  onSelectLocation,
  onUseGeolocation,
  geolocating,
  isSpeaking,
  onToggleSpeak,
  alertsDrawerOpen,
  onToggleAlertsDrawer,
  profile,
  onOpenProfileModal,
  planCompletionPct,
  children,
}: SidebarLayoutProps) {
  const ui = getUiStrings(language);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeoLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  // Manual AQI / PM2.5 / PM10 draft form state
  const [aqiDraft, setAqiDraft] = useState(String(manualPollutants.aqi));
  const [pm25Draft, setPm25Draft] = useState(String(manualPollutants.pm25));
  const [pm10Draft, setPm10Draft] = useState(String(manualPollutants.pm10));
  const [manualError, setManualError] = useState<string | null>(null);

  useEffect(() => {
    setAqiDraft(String(manualPollutants.aqi));
    setPm25Draft(String(manualPollutants.pm25));
    setPm10Draft(String(manualPollutants.pm10));
  }, [manualPollutants]);

  const handleApplyManualPollutants = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAqi = parseFiniteNumber(aqiDraft, 0, 500);
    const parsedPm25 = parseFiniteNumber(pm25Draft, 0, 1000);
    const parsedPm10 = parseFiniteNumber(pm10Draft, 0, 1500);

    if (parsedAqi === null) {
      setManualError("US AQI must be a number between 0 and 500.");
      return;
    }
    if (parsedPm25 === null) {
      setManualError("PM2.5 must be between 0 and 1000 µg/m³.");
      return;
    }
    if (parsedPm10 === null) {
      setManualError("PM10 must be between 0 and 1500 µg/m³.");
      return;
    }

    setManualError(null);
    onChangeManualPollutants({
      aqi: Math.round(parsedAqi),
      pm25: Math.round(parsedPm25 * 10) / 10,
      pm10: Math.round(parsedPm10 * 10) / 10,
    });
    onChangeSmogPreset("custom");
  };

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) {
      setResults([]);
      setSearchError(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      setSearchError(null);
      try {
        const resp = await fetch(`/api/location/search?q=${encodeURIComponent(q)}`);
        const parsed = await safeReadJsonResponse<{ locations?: GeoLocation[] }>(resp);
        if (!parsed.ok) {
          setResults([]);
          setSearchError(parsed.error ?? "Location search unavailable.");
        } else {
          setResults(parsed.data?.locations ?? []);
        }
        setDropdownOpen(true);
      } catch {
        setResults([]);
        setSearchError("Network error searching cities.");
        setDropdownOpen(true);
      } finally {
        setSearching(false);
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: string;
  }> = [
    { id: "today", label: ui.nav.today, icon: Activity },
    { id: "plan", label: ui.nav.plan, icon: CheckSquare, badge: `${planCompletionPct}%` },
    { id: "indoor", label: ui.nav.indoor, icon: Home },
    { id: "community", label: ui.nav.community, icon: Users },
    { id: "impact", label: ui.nav.impact, icon: TrendingUp },
    { id: "coach", label: ui.nav.coach, icon: MessageSquare },
    { id: "method", label: ui.nav.method, icon: BookOpen },
  ];

  const alertCount = airReport?.alerts.filter((a) => a.severity !== "nominal").length ?? 0;

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#15132B] text-slate-100 select-none">
      {/* Brand */}
      <div className="px-5 py-5 border-b border-indigo-950/80 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-teal-500 flex items-center justify-center shrink-0 shadow-xs">
            <Compass className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-base font-bold tracking-tight text-white truncate">
              ClearAir
            </div>
            <div className="text-[11px] text-indigo-300 truncate">
              Winter Smog Guidance
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-indigo-300 hover:text-white rounded cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Location Summary Card inside sidebar */}
      <div className="px-4 py-3.5 border-b border-indigo-950/70">
        <div className="text-[11px] font-medium text-indigo-300">Monitoring Location</div>
        <div className="mt-0.5 text-sm font-semibold text-white truncate">
          {activeLocation.name}
          {activeLocation.country ? `, ${activeLocation.country}` : ""}
        </div>
        {airReport && (
          <div className="mt-1.5 flex items-center gap-2 text-xs font-mono tabular-nums text-indigo-200">
            <span>PM2.5 {airReport.current.pm25.toFixed(1)} µg/m³</span>
            <span aria-hidden="true">·</span>
            <span>AQI {Math.round(airReport.current.usAqi)}</span>
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav aria-label="Primary sections" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                setMobileMenuOpen(false);
              }}
              aria-current={active ? "page" : undefined}
              className={`w-full px-3.5 py-2.5 rounded-lg text-sm font-medium flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                active
                  ? "bg-indigo-600/90 text-white shadow-xs"
                  : "text-indigo-200 hover:bg-indigo-950/80 hover:text-white"
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </span>
              {item.badge && (
                <span
                  className={`text-[11px] font-mono tabular-nums ${
                    active ? "text-indigo-100" : "text-indigo-200"
                  }`}
                >
                  {item.badge}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Household Profile Trigger + Language + Theme */}
      <div className="p-4 border-t border-indigo-950/80 space-y-3">
        <button
          type="button"
          onClick={() => {
            onOpenProfileModal();
            setMobileMenuOpen(false);
          }}
          className="w-full px-3 py-2 rounded-lg bg-indigo-950/80 hover:bg-indigo-900/80 border border-indigo-800/60 text-left transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-white">
            <span className="flex items-center gap-2">
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-400" aria-hidden="true" />
              <span>Household Setup</span>
            </span>
            <span className="text-[11px] text-indigo-300">Edit</span>
          </div>
          <div className="mt-1 text-[11px] text-indigo-300 truncate">
            {profile.sensitiveGroups.length > 0
              ? `${profile.sensitiveGroups.length} sensitive group · ${profile.commuteMode.replace("_", " ")}`
              : `${profile.heatingSystem.replace("_", " ")} · ${profile.commuteMode.replace("_", " ")}`}
          </div>
        </button>

        {/* Language Selector */}
        <div>
          <label
            htmlFor="sidebar-lang-select"
            className="flex items-center gap-1.5 text-[11px] font-medium text-indigo-300 mb-1"
          >
            <Languages className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Language</span>
          </label>
          <select
            id="sidebar-lang-select"
            value={language}
            onChange={(e) => onChangeLanguage(e.target.value)}
            className="w-full h-9 px-2.5 text-xs bg-[#1E1B3A] border border-indigo-800/80 rounded-lg text-white focus:outline-none focus:border-teal-400"
          >
            {SUPPORTED_LANGUAGES.map((lang) => (
              <option key={lang.code} value={lang.code}>
                {lang.nativeLabel} ({lang.label})
              </option>
            ))}
          </select>
        </div>

        {/* Theme Switch */}
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full h-9 px-3 rounded-lg bg-[#1E1B3A] hover:bg-indigo-900/70 border border-indigo-800/80 text-xs font-medium text-indigo-100 flex items-center justify-between cursor-pointer transition-colors"
        >
          <span className="flex items-center gap-2">
            {theme === "dark" ? (
              <Sun className="w-3.5 h-3.5 text-amber-300" aria-hidden="true" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-indigo-300" aria-hidden="true" />
            )}
            <span>{theme === "dark" ? "Light appearance" : "Dark appearance"}</span>
          </span>
          <span className="text-[11px] font-mono text-indigo-300">
            {theme === "dark" ? "Dark" : "Light"}
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F6F7FB] dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 z-30 border-r border-indigo-950">
        {sidebarContent}
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 min-w-0 flex flex-col">
        {/* Top Smog Simulation & Utility Bar */}
        <header className="no-print sticky top-0 z-20 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 space-y-2.5">
            {/* Row 1: Mobile Menu + City Search + GPS + Preset Cities + Read Aloud + Alerts */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 flex-1 min-w-[220px]">
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="lg:hidden h-9 w-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer shrink-0"
                >
                  <Menu className="w-4 h-4" />
                </button>

                <div ref={searchBoxRef} className="relative flex-1 max-w-md">
                  <Search
                    className="w-4 h-4 text-slate-500 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    id="topbar-city-search"
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onFocus={() => {
                      if (results.length > 0 || searchError) setDropdownOpen(true);
                    }}
                    placeholder={ui.topBar.cityPlaceholder}
                    aria-label="Search city for air quality"
                    className="w-full h-9 pl-9 pr-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-500 dark:placeholder:text-slate-400 focus:outline-none focus:border-indigo-600 dark:focus:border-teal-400"
                  />

                  {dropdownOpen && (results.length > 0 || searching || searchError) && (
                    <div className="absolute left-0 right-0 mt-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg shadow-lg z-40 max-h-64 overflow-y-auto">
                      {searching ? (
                        <div className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                          Searching cities...
                        </div>
                      ) : searchError ? (
                        <div className="px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                          {searchError}
                        </div>
                      ) : (
                        results.map((loc) => (
                          <button
                            key={loc.id}
                            type="button"
                            onClick={() => {
                              onSelectLocation(loc);
                              setQuery("");
                              setDropdownOpen(false);
                            }}
                            className="w-full px-4 py-2.5 text-left hover:bg-slate-50 dark:hover:bg-slate-800 border-b last:border-b-0 border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                                {loc.name}
                              </div>
                              <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                                {[loc.admin1, loc.country].filter(Boolean).join(", ")}
                              </div>
                            </div>
                            <span className="text-[11px] font-mono text-slate-600 dark:text-slate-400 shrink-0 tabular-nums">
                              {loc.latitude.toFixed(1)}, {loc.longitude.toFixed(1)}
                            </span>
                          </button>
                        ))
                      )}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={onUseGeolocation}
                  disabled={geolocating}
                  className="h-9 px-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                >
                  <MapPin className="w-3.5 h-3.5 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
                  <span className="hidden sm:inline">{geolocating ? "Locating..." : ui.topBar.useGps}</span>
                </button>
              </div>

              {/* Right Utility Buttons: Read Aloud + Alerts */}
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={onToggleSpeak}
                  className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    isSpeaking
                      ? "bg-indigo-600 border-indigo-600 text-white"
                      : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700"
                  }`}
                >
                  {isSpeaking ? (
                    <VolumeX className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{isSpeaking ? ui.topBar.stopReading : ui.topBar.readAloud}</span>
                </button>

                <button
                  type="button"
                  onClick={onToggleAlertsDrawer}
                  aria-expanded={alertsDrawerOpen}
                  className={`h-9 px-3 rounded-lg border text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer transition-colors ${
                    alertsDrawerOpen
                      ? "bg-amber-600 border-amber-600 text-white"
                      : alertCount > 0
                      ? "bg-amber-50 dark:bg-amber-950/60 border-amber-300 dark:border-amber-700 text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/60"
                      : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                  }`}
                >
                  {alertCount > 0 ? (
                    <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{ui.topBar.alerts}</span>
                  <span className="font-mono tabular-nums">({alertCount})</span>
                </button>
              </div>
            </div>

            {/* Row 2: Smog Simulation Bar + Quick City Shortcuts */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <div
                role="group"
                aria-label="Smog level simulation presets"
                className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg overflow-x-auto"
              >
                {SMOG_PRESETS.map((preset) => {
                  const active = smogPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onChangeSmogPreset(preset.id)}
                      className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer tabular-nums ${
                        active
                          ? preset.id === "live"
                            ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                            : "bg-indigo-600 text-white shadow-xs"
                          : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {preset.id === "live" ? ui.topBar.liveData : preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
                <span className="text-slate-600 dark:text-slate-400 hidden sm:inline">Cities:</span>
                {PRESET_CITIES.map((city) => {
                  const selected = activeLocation.name.toLowerCase() === city.name.toLowerCase();
                  return (
                    <button
                      key={city.id}
                      type="button"
                      onClick={() => onSelectLocation(city)}
                      className={`px-2.5 py-1 rounded-md border text-xs whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                        selected
                          ? "bg-indigo-50 dark:bg-indigo-950/70 border-indigo-300 dark:border-indigo-700 text-indigo-800 dark:text-indigo-200 font-medium"
                          : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      {city.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Row 3 (Expanded when Custom selected): Manual AQI / PM2.5 / PM10 sensor input */}
            {smogPreset === "custom" && (
              <form
                onSubmit={handleApplyManualPollutants}
                className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-end gap-2.5 text-xs"
              >
                <div>
                  <label
                    htmlFor="manual-aqi-input"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    US AQI (0–500)
                  </label>
                  <input
                    id="manual-aqi-input"
                    type="number"
                    min={0}
                    max={500}
                    step={1}
                    value={aqiDraft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setAqiDraft(val);
                      const num = parseFiniteNumber(val, 0, 500);
                      if (num !== null) {
                        const syncedPm = usAqiToPm25(num);
                        setPm25Draft(String(syncedPm));
                      }
                    }}
                    className="w-24 h-8 px-2.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-pm25-input"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    PM2.5 (µg/m³)
                  </label>
                  <input
                    id="manual-pm25-input"
                    type="number"
                    min={0}
                    max={1000}
                    step={0.1}
                    value={pm25Draft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPm25Draft(val);
                      const num = parseFiniteNumber(val, 0, 1000);
                      if (num !== null) {
                        const pm10Num = parseFiniteNumber(pm10Draft, 0, 1500) ?? 0;
                        setAqiDraft(String(Math.max(pm25ToUsAqi(num), pm10ToUsAqi(pm10Num))));
                      }
                    }}
                    className="w-28 h-8 px-2.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white tabular-nums"
                  />
                </div>

                <div>
                  <label
                    htmlFor="manual-pm10-input"
                    className="block font-medium text-slate-700 dark:text-slate-300 mb-1"
                  >
                    PM10 (µg/m³)
                  </label>
                  <input
                    id="manual-pm10-input"
                    type="number"
                    min={0}
                    max={1500}
                    step={0.1}
                    value={pm10Draft}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPm10Draft(val);
                      const num = parseFiniteNumber(val, 0, 1500);
                      if (num !== null) {
                        const pm25Num = parseFiniteNumber(pm25Draft, 0, 1000) ?? 0;
                        setAqiDraft(String(Math.max(pm25ToUsAqi(pm25Num), pm10ToUsAqi(num))));
                      }
                    }}
                    className="w-28 h-8 px-2.5 font-mono bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-white tabular-nums"
                  />
                </div>

                <button
                  type="submit"
                  className="h-8 px-3.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-md cursor-pointer whitespace-nowrap"
                >
                  Apply Reading
                </button>

                {manualError && (
                  <span role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                    {manualError}
                  </span>
                )}
              </form>
            )}
          </div>
        </header>

        {/* Active View Content */}
        <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
