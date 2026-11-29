import { useState, useEffect } from "react";
import {
  Bell,
  BellOff,
  Bookmark,
  Check,
  Copy,
  ExternalLink,
  FileText,
  Globe,
  MapPin,
  Phone,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Trash2,
} from "lucide-react";
import type {
  AirQualityReport,
  HouseholdReadinessItem,
  LetterDraft,
  MedicalFacility,
  MedicalSearchIntel,
  NotificationSettings,
} from "../types/air";
import { getLanguageName } from "../i18n/translations";
import { DEFAULT_NOTIFICATION_SETTINGS } from "../utils/airCalculations";

interface CommunityViewProps {
  airReport: AirQualityReport | null;
  language: string;
  notifSettings: NotificationSettings;
  onChangeNotifSettings: React.Dispatch<React.SetStateAction<NotificationSettings>>;
  browserPermission: NotificationPermission | "unsupported";
  notifFeedback: string | null;
  onToggleMasterPush: () => void;
  onSendTestAlert: () => void;
  onMarkAlertShared: () => void;
  onMarkLetterWrote: () => void;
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

export function CommunityView({
  airReport,
  language,
  notifSettings,
  onChangeNotifSettings,
  browserPermission,
  notifFeedback,
  onToggleMasterPush,
  onSendTestAlert,
  onMarkAlertShared,
  onMarkLetterWrote,
}: CommunityViewProps) {
  // Share today's air alert
  const [audience, setAudience] = useState<"family" | "school" | "neighbors">("family");
  const [shareCopied, setShareCopied] = useState(false);

  // Ask for change: letter writer
  const [recipientType, setRecipientType] = useState("School Principal");
  const [recipientName, setRecipientName] = useState("");
  const [organization, setOrganization] = useState("");
  const [askSummary, setAskSummary] = useState(
    "Move outdoor recess/PE indoors when PM2.5 exceeds 55 µg/m³ and add classroom HEPA or MERV-13 box filtration."
  );
  const [contextNotes, setContextNotes] = useState("");
  const [letterLoading, setLetterLoading] = useState(false);
  const [letterError, setLetterError] = useState<string | null>(null);
  const [letterDraft, setLetterDraft] = useState<LetterDraft | null>(null);
  const [letterCopied, setLetterCopied] = useState(false);

  // Medical & Push Alerts Tracker
  const [medTab, setMedTab] = useState<"nearby" | "grounded" | "readiness" | "alerts">("nearby");
  const [facilities, setFacilities] = useState<MedicalFacility[]>([]);
  const [loadingFacilities, setLoadingFacilities] = useState(false);
  const [facilitiesError, setFacilitiesError] = useState<string | null>(null);
  const [facilityFilter, setFacilityFilter] = useState<"All" | MedicalFacility["category"]>("All");
  const [facilityQuery, setFacilityQuery] = useState("");

  const [searchFocus, setSearchFocus] = useState(
    "respiratory clinics, 24-hour pharmacies, and municipal clean-air shelters"
  );
  const [searchIntel, setSearchIntel] = useState<MedicalSearchIntel | null>(null);
  const [searchingWeb, setSearchingWeb] = useState(false);
  const [searchWebError, setSearchWebError] = useState<string | null>(null);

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

  useEffect(() => {
    try {
      localStorage.setItem("clearair_readiness_v1", JSON.stringify(readiness));
    } catch {
      // ignore
    }
  }, [readiness]);

  useEffect(() => {
    if (!airReport) return;
    let cancelled = false;
    const load = async () => {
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
        if (!cancelled) setFacilitiesError("Could not reach nearby medical directory.");
      } finally {
        if (!cancelled) setLoadingFacilities(false);
      }
    };
    load();
    setSearchIntel(null);
    return () => {
      cancelled = true;
    };
  }, [airReport?.location.latitude, airReport?.location.longitude]);

  const buildAlertBulletin = () => {
    const city = airReport?.location.name ?? "our city";
    const pm = airReport ? airReport.current.pm25.toFixed(1) : "60.0";
    const aqi = airReport ? Math.round(airReport.current.usAqi) : 153;
    const status = airReport?.category.label ?? "Unhealthy";
    const cleanest = airReport?.cleanestWindow.label ?? "1:00 PM – 4:00 PM";

    if (audience === "school") {
      return `Clean-Air School Note (${city}): Current PM2.5 is ${pm} µg/m³ (US AQI ${aqi} — ${status}). Please shift PE/recess indoors if PM2.5 > 55 µg/m³, run classroom purifiers, and pack a fitted N95/KF94 mask for outdoor commutes. Cleanest window: ${cleanest}.`;
    }
    if (audience === "neighbors") {
      return `Neighborhood Air Advisory (${city}): Today's PM2.5 is ${pm} µg/m³ (US AQI ${aqi} — ${status}). Let's pause residential wood/trash burning, avoid vehicle idling, and bundle errands during the cleaner ${cleanest} window.`;
    }
    return `Family Air Update (${city}): Outdoor PM2.5 is ${pm} µg/m³ (US AQI ${aqi} — ${status}). Keep windows latched, run bedroom HEPA filtration, use range hood while cooking, and aim any essential walk for ${cleanest}.`;
  };

  const bulletinText = buildAlertBulletin();

  const handleCopyBulletin = async () => {
    try {
      await navigator.clipboard.writeText(bulletinText);
      setShareCopied(true);
      onMarkAlertShared();
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const handleNativeShare = async () => {
    onMarkAlertShared();
    if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
      try {
        await navigator.share({
          title: `Air Quality Advisory — ${airReport?.location.name ?? "Local"}`,
          text: bulletinText,
        });
        return;
      } catch {
        // user canceled or unsupported, fall back to copy
      }
    }
    handleCopyBulletin();
  };

  const handleDraftLetter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!askSummary.trim() || letterLoading) return;
    setLetterLoading(true);
    setLetterError(null);
    try {
      const resp = await fetch("/api/assistant/letter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientType,
          recipientName,
          organization,
          askSummary,
          contextNotes,
          airReport,
          language: getLanguageName(language),
        }),
      });
      const data = (await resp.json()) as LetterDraft & { error?: string };
      if (!resp.ok) {
        setLetterError(data.error ?? "Failed to draft letter.");
      } else {
        setLetterDraft(data);
        onMarkLetterWrote();
      }
    } catch {
      setLetterError("Network error while drafting letter.");
    } finally {
      setLetterLoading(false);
    }
  };

  const handleCopyLetter = async () => {
    if (!letterDraft) return;
    try {
      await navigator.clipboard.writeText(`Subject: ${letterDraft.subject}\n\n${letterDraft.body}`);
      setLetterCopied(true);
      window.setTimeout(() => setLetterCopied(false), 2000);
    } catch {
      // ignore
    }
  };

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
      if (!resp.ok) setSearchWebError(data.error ?? "Live search failed.");
      else setSearchIntel(data);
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
    setMedTab("readiness");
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

  const filteredFacilities = facilities.filter((f) => {
    const matchesCat = facilityFilter === "All" || f.category === facilityFilter;
    const q = facilityQuery.trim().toLowerCase();
    return matchesCat && (!q || f.name.toLowerCase().includes(q) || f.address.toLowerCase().includes(q));
  });

  const readyCount = readiness.filter((r) => r.ready).length;
  const activeThresholdCount =
    notifSettings.thresholds.filter((t) => t.enabled).length +
    (notifSettings.customEnabled ? 1 : 0);

  return (
    <div className="space-y-6">
      {/* Row 1: Share Today's Air Alert + Ask for Change Letter Writer */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Share Today's Air Alert */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <p className="text-xs font-medium text-indigo-700 dark:text-teal-400">
              Rapid Neighborhood &amp; Family Outreach
            </p>
            <h1 className="mt-0.5 font-display text-xl font-bold text-slate-900 dark:text-white">
              Share today&apos;s air alert
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Generate a ready-to-send message tailored for household chats, parents, or neighbors.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
            {(
              [
                { id: "family", label: "Families" },
                { id: "school", label: "Schools" },
                { id: "neighbors", label: "Neighbors" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAudience(opt.id)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer transition-colors ${
                  audience === opt.id
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
            {bulletinText}
          </div>

          <div className="no-print flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleCopyBulletin}
              className="h-9 px-3.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{shareCopied ? "Copied" : "Copy"}</span>
            </button>
            <button
              type="button"
              onClick={handleNativeShare}
              className="h-9 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onMarkAlertShared();
                window.print();
              }}
              className="h-9 px-3.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>
          </div>
        </div>

        {/* Ask for Change: Letter Writer */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                Ask for change: letter writer
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Draft a respectful, evidence-backed request using live local air telemetry
              </p>
            </div>
          </div>

          <form onSubmit={handleDraftLetter} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Recipient role
                </label>
                <select
                  value={recipientType}
                  onChange={(e) => setRecipientType(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option>School Principal</option>
                  <option>Landlord / Property Manager</option>
                  <option>Employer / Facilities Lead</option>
                  <option>City Council / Ward Representative</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  Recipient name (optional)
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="e.g., Principal Rivera"
                  className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                  School / Building / District
                </label>
                <input
                  type="text"
                  value={organization}
                  onChange={(e) => setOrganization(e.target.value)}
                  placeholder="e.g., Oakview Elementary"
                  className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1">
                What clean-air change are you asking for?
              </label>
              <input
                type="text"
                value={askSummary}
                onChange={(e) => setAskSummary(e.target.value)}
                className="w-full h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={contextNotes}
                onChange={(e) => setContextNotes(e.target.value)}
                placeholder="Optional local context (e.g., asthma triggers, pickup-lane idling, window gaps)"
                className="flex-1 h-9 px-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                disabled={letterLoading || !askSummary.trim()}
                className="h-9 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{letterLoading ? "Drafting..." : "Draft Letter"}</span>
              </button>
            </div>
          </form>

          {letterError && (
            <div className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200">
              {letterError}
            </div>
          )}

          {letterDraft && (
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">
                  Subject: {letterDraft.subject}
                </div>
                <div className="no-print flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLetter}
                    className="px-2.5 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    {letterCopied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    <span>{letterCopied ? "Copied" : "Copy"}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="px-2.5 py-1 text-xs font-medium bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded text-slate-700 dark:text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" />
                    <span>Print</span>
                  </button>
                </div>
              </div>
              <pre className="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                {letterDraft.body}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Local Medical Resources, Care Search, Family Readiness Kit & Push Alert Settings */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 rounded-lg overflow-x-auto">
            {(
              [
                { id: "nearby", label: `Nearby Clinics (${facilities.length})` },
                { id: "grounded", label: "Care & Shelter Search" },
                { id: "readiness", label: `Family Kit (${readyCount}/${readiness.length})` },
                { id: "alerts", label: `Push Thresholds (${activeThresholdCount})` },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setMedTab(t.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  medTab === t.id
                    ? "bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs"
                    : "text-slate-600 dark:text-slate-300"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {airReport && (
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
              Radius 7 km · {airReport.location.name}
            </span>
          )}
        </div>

        {medTab === "nearby" && (
          <div>
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={facilityQuery}
                  onChange={(e) => setFacilityQuery(e.target.value)}
                  placeholder="Filter facilities by name or street..."
                  className="w-full h-9 pl-9 pr-3 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex items-center gap-1 overflow-x-auto">
                {(["All", "Hospital", "Clinic", "Pharmacy", "Urgent Care"] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFacilityFilter(cat)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                      facilityFilter === cat
                        ? "bg-indigo-600 text-white"
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {loadingFacilities ? (
              <div className="p-6 space-y-3 animate-pulse">
                {[1, 2, 3].map((n) => (
                  <div key={n} className="h-14 bg-slate-100 dark:bg-slate-800 rounded-lg" />
                ))}
              </div>
            ) : facilitiesError ? (
              <div className="p-6 text-sm text-slate-600 dark:text-slate-300 space-y-3">
                <p>{facilitiesError}</p>
                <button
                  type="button"
                  onClick={() => {
                    setMedTab("grounded");
                    handleGroundedCareSearch();
                  }}
                  className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg cursor-pointer"
                >
                  Run Live Care &amp; Shelter Search
                </button>
              </div>
            ) : filteredFacilities.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
                No mapped facilities matched within 7 km.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800 max-h-[420px] overflow-y-auto">
                {filteredFacilities.map((fac) => (
                  <div
                    key={fac.id}
                    className="px-6 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-indigo-700 dark:text-teal-400">
                          {fac.category}
                        </span>
                        <span>·</span>
                        <span className="font-mono tabular-nums">{fac.distanceKm.toFixed(1)} km</span>
                        {fac.emergency && (
                          <>
                            <span>·</span>
                            <span className="text-rose-700 dark:text-rose-400 font-medium">
                              Emergency Care
                            </span>
                          </>
                        )}
                      </div>
                      <div className="mt-0.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {fac.name}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3 h-3 shrink-0" />
                          {fac.address}
                        </span>
                        {fac.phone && (
                          <span className="inline-flex items-center gap-1 font-mono">
                            <Phone className="w-3 h-3 shrink-0" />
                            {fac.phone}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleSaveFacilityToKit(fac)}
                        className="px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Bookmark className="w-3.5 h-3.5" />
                        <span>Save</span>
                      </button>
                      <a
                        href={fac.osmUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 text-xs font-medium text-indigo-800 dark:text-teal-300 bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 rounded-md inline-flex items-center gap-1"
                      >
                        <span>Map</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {medTab === "grounded" && (
          <div className="p-6 space-y-4">
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={searchFocus}
                onChange={(e) => setSearchFocus(e.target.value)}
                className="flex-1 h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <button
                type="button"
                onClick={() => handleGroundedCareSearch()}
                disabled={searchingWeb || !airReport}
                className="h-10 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>{searchingWeb ? "Searching..." : "Search Local Resources"}</span>
              </button>
            </div>

            {searchWebError && (
              <div className="p-3.5 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-lg">
                {searchWebError}
              </div>
            )}

            {searchIntel && (
              <div className="space-y-3">
                <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {searchIntel.summaryMarkdown}
                </div>
                {searchIntel.sources.length > 0 && (
                  <ul className="space-y-1 text-xs">
                    {searchIntel.sources.map((src) => (
                      <li key={src.uri}>
                        <a
                          href={src.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-indigo-700 dark:text-teal-400 hover:underline"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0" />
                          <span>{src.title}</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}

        {medTab === "readiness" && (
          <div className="p-6 space-y-4">
            <form onSubmit={handleAddReadinessItem} className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newItemLabel}
                onChange={(e) => setNewItemLabel(e.target.value)}
                placeholder="Add medication, clinic contact, or supply..."
                className="flex-1 h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <input
                type="text"
                value={newItemQty}
                onChange={(e) => setNewItemQty(e.target.value)}
                placeholder="Qty / status"
                className="sm:w-36 h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="h-10 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </button>
            </form>

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {readiness.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 flex items-start justify-between gap-3 bg-white dark:bg-slate-900"
                >
                  <button
                    type="button"
                    onClick={() =>
                      setReadiness((prev) =>
                        prev.map((r) => (r.id === item.id ? { ...r, ready: !r.ready } : r))
                      )
                    }
                    className={`mt-0.5 w-5 h-5 rounded border flex items-center justify-center shrink-0 cursor-pointer ${
                      item.ready
                        ? "bg-teal-600 border-teal-600 text-white"
                        : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent"
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {item.category} · <span className="font-mono">{item.quantityOrStatus}</span>
                    </div>
                    <div className="text-sm font-medium text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    {item.note && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{item.note}</p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setReadiness((prev) => prev.filter((r) => r.id !== item.id))}
                    className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {medTab === "alerts" && (
          <div className="p-6 space-y-5">
            <div className="p-4 bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                {notifSettings.pushEnabled ? (
                  <Bell className="w-5 h-5 text-indigo-600 dark:text-teal-400 mt-0.5 shrink-0" />
                ) : (
                  <BellOff className="w-5 h-5 text-slate-400 mt-0.5 shrink-0" />
                )}
                <div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    AQI Threshold Push Notifications
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                    Saved in browser localStorage. Permission:{" "}
                    <span className="font-mono font-medium">{browserPermission}</span>
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={onSendTestAlert}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-md cursor-pointer"
                >
                  Test Alert
                </button>
                <button
                  type="button"
                  role="switch"
                  aria-checked={notifSettings.pushEnabled}
                  onClick={onToggleMasterPush}
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                    notifSettings.pushEnabled ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white transition ${
                      notifSettings.pushEnabled ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
              </div>
            </div>

            {notifFeedback && (
              <div className="p-3 rounded-lg bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-xs text-teal-900 dark:text-teal-200">
                {notifFeedback}
              </div>
            )}

            <div className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
              {notifSettings.thresholds.map((t) => (
                <div key={t.id} className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-slate-900 dark:text-white font-mono tabular-nums">
                      AQI ≥ {t.threshold} · <span className="font-sans">{t.label}</span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">{t.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={t.enabled}
                    onClick={() =>
                      onChangeNotifSettings((prev) => ({
                        ...prev,
                        thresholds: prev.thresholds.map((item) =>
                          item.id === t.id ? { ...item, enabled: !item.enabled } : item
                        ),
                      }))
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors ${
                      t.enabled ? "bg-indigo-600" : "bg-slate-300 dark:bg-slate-700"
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white transition ${
                        t.enabled ? "translate-x-5" : "translate-x-0"
                      }`}
                    />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onChangeNotifSettings(DEFAULT_NOTIFICATION_SETTINGS)}
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset defaults</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
