import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Wind,
  XCircle,
} from "lucide-react";
import type {
  AirQualityReport,
  ImpactProgress,
  ModelAssumptions,
  NavSection,
  TailoredPlan,
} from "../types/air";
import { getLocalizedCategoryLabel, getUiStrings } from "../i18n/translations";
import {
  cigaretteEquivalentsPerDay,
  estimateIndoorLevels,
  evaluateTrafficLightActivities,
} from "../utils/airCalculations";
import { SafeImage } from "./SafeImage";

interface TodayDashboardProps {
  airReport: AirQualityReport | null;
  loadingAir: boolean;
  airError: string | null;
  onRetryAir?: () => void;
  plan: TailoredPlan | null;
  loadingPlan: boolean;
  planError: string | null;
  onRefreshPlan: () => void;
  assumptions: ModelAssumptions;
  impact: ImpactProgress;
  language: string;
  onNavigate: (section: NavSection) => void;
}

function getSeverityAccent(tone: AirQualityReport["category"]["tone"]) {
  switch (tone) {
    case "emerald":
      return {
        stroke: "#10b981",
        text: "text-emerald-700 dark:text-emerald-400",
        surface: "bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800/70",
      };
    case "amber":
      return {
        stroke: "#d97706",
        text: "text-amber-700 dark:text-amber-400",
        surface: "bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70",
      };
    case "orange":
      return {
        stroke: "#ea580c",
        text: "text-orange-700 dark:text-orange-400",
        surface: "bg-orange-50 dark:bg-orange-950/50 border-orange-200 dark:border-orange-800/70",
      };
    case "rose":
      return {
        stroke: "#e11d48",
        text: "text-rose-700 dark:text-rose-400",
        surface: "bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70",
      };
    default:
      return {
        stroke: "#7c3aed",
        text: "text-purple-700 dark:text-purple-400",
        surface: "bg-purple-50 dark:bg-purple-950/50 border-purple-200 dark:border-purple-800/70",
      };
  }
}

export function TodayDashboard({
  airReport,
  loadingAir,
  airError,
  onRetryAir,
  plan,
  loadingPlan,
  planError,
  onRefreshPlan,
  assumptions,
  impact,
  language,
  onNavigate,
}: TodayDashboardProps) {
  const ui = getUiStrings(language);

  if (loadingAir && !airReport) {
    return (
      <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Loading air quality telemetry">
        <div className="h-56 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-28 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl"
            />
          ))}
        </div>
      </div>
    );
  }

  if (airError && !airReport) {
    return (
      <div
        role="alert"
        className="p-6 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl text-sm text-rose-800 dark:text-rose-200 flex flex-wrap items-center justify-between gap-3"
      >
        <span>{airError}</span>
        {onRetryAir && (
          <button
            type="button"
            onClick={onRetryAir}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-rose-700 hover:bg-rose-800 rounded-lg cursor-pointer"
          >
            Retry Telemetry
          </button>
        )}
      </div>
    );
  }

  if (!airReport) return null;

  const pm25 = airReport.current.pm25;
  const usAqi = Math.round(airReport.current.usAqi);
  const accent = getSeverityAccent(airReport.category.tone);
  const indoor = estimateIndoorLevels(pm25, assumptions);
  const cigsPerDay = cigaretteEquivalentsPerDay(pm25);
  const activities = evaluateTrafficLightActivities(airReport);

  // Arc gauge math (220° sweep scaled from 0..350 µg/m³)
  const clampedPm = Math.min(350, Math.max(0, pm25));
  const pct = clampedPm / 350;
  const radius = 64;
  const circumference = Math.PI * radius * 1.35;
  const dashOffset = circumference * (1 - pct);

  // 24-hour chart points
  const hourly = airReport.hourly.slice(0, 24);
  const maxHourlyPm = Math.max(35, ...hourly.map((h) => h.pm25));
  const chartW = 680;
  const chartH = 150;
  const padX = 24;
  const padY = 18;
  const plotW = chartW - padX * 2;
  const plotH = chartH - padY * 2;

  const points = hourly.map((h, i) => {
    const x = padX + (hourly.length <= 1 ? 0 : (i / (hourly.length - 1)) * plotW);
    const y = padY + plotH - (h.pm25 / maxHourlyPm) * plotH;
    return { x, y, ...h };
  });

  const polylinePts = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");
  const areaPath =
    points.length > 1
      ? `M ${points[0].x.toFixed(1)},${chartH - padY} ` +
        points.map((p) => `L ${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ") +
        ` L ${points[points.length - 1].x.toFixed(1)},${chartH - padY} Z`
      : "";

  const fallbackRoutinePeriods = [
    {
      period: "Morning",
      timeWindow: "06:30 – 10:00",
      title: pm25 > 55 ? "Low-exposure commute & indoor breakfast" : "Balanced start",
      action:
        pm25 > 55
          ? `Morning cold inversion holds street PM2.5 high. Keep windows latched, run range hood while cooking, and wear an N95/FFP2 if walking or biking.`
          : `Check midday window (${airReport.cleanestWindow.label}) for errands and avoid vehicle cold-start idling.`,
      priority: pm25 > 55 ? "Essential" : "Recommended",
    },
    {
      period: "Midday",
      timeWindow: airReport.cleanestWindow.label,
      title: "Cleanest dispersion window",
      action: `Outdoor air dips near PM2.5 ${airReport.cleanestWindow.avgPm25} µg/m³. Handle essential walks now and do a brief 10-minute cross-ventilation flush only if PM2.5 < 55 µg/m³.`,
      priority: "Recommended",
    },
    {
      period: "Evening",
      timeWindow: "17:00 – 21:00",
      title: "Seal building envelope & filter kitchen smoke",
      action: `Evening traffic and home heating push concentrations upward (${airReport.inversion.riskLevel.toLowerCase()} inversion risk). Keep windows closed and run HEPA filtration on medium-high.`,
      priority: pm25 > 35 ? "Essential" : "Recommended",
    },
    {
      period: "Night",
      timeWindow: "21:30 – 06:30",
      title: "Bedroom clean-air sanctuary",
      action: `Run bedroom purifier continuously so overnight indoor PM2.5 stays near ${indoor.shutPlusPurifier} µg/m³ while resting.`,
      priority: "Essential",
    },
  ];

  const routineCards =
    plan?.dailyRoutine && plan.dailyRoutine.length >= 4 && !airReport.isSimulated
      ? plan.dailyRoutine.slice(0, 4).map((step, i) => ({
          period: ["Morning", "Midday", "Evening", "Night"][i] ?? step.timeWindow,
          timeWindow: step.timeWindow,
          title: step.title,
          action: step.action,
          priority: step.priority,
        }))
      : fallbackRoutinePeriods;

  const deterministicCoachSummary = `${airReport.location.name} is at ${pm25.toFixed(1)} µg/m³ PM2.5 (US AQI ${usAqi}, ${airReport.category.label}). With windows closed, indoor air averages roughly ${indoor.shutWindows} µg/m³ vs ${indoor.openWindows} µg/m³ if left open—adding HEPA filtration brings it down toward ${indoor.shutPlusPurifier} µg/m³. Plan any necessary outdoor time during ${airReport.cleanestWindow.label}.`;

  return (
    <div className="space-y-6">
      {/* Row 1: Prominent PM2.5 Gauge Card + Coach Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* PM2.5 Gauge Card */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {airReport.isSimulated ? "Manual reading" : "Live data"} · {airReport.location.name}
              </div>
              <h1 className="mt-0.5 font-display text-xl font-bold text-slate-900 dark:text-white">
                Fine Particulate Load (PM2.5)
              </h1>
            </div>
            <span className={`text-xs font-semibold ${accent.text} text-right`}>
              {getLocalizedCategoryLabel(language, airReport.category.label)}
            </span>
          </div>

          <div className="my-4 flex flex-col items-center justify-center relative">
            <svg
              viewBox="0 0 180 120"
              className="w-56 h-36 overflow-visible"
              role="img"
              aria-label={`PM2.5 gauge reading ${pm25.toFixed(1)} micrograms per cubic meter`}
            >
              <g transform="translate(90, 92) rotate(157.5)">
                <circle
                  r={radius}
                  cx={0}
                  cy={0}
                  fill="none"
                  stroke="currentColor"
                  className="text-slate-200 dark:text-slate-800"
                  strokeWidth={12}
                  strokeDasharray={`${circumference} 500`}
                  strokeLinecap="round"
                />
                <circle
                  r={radius}
                  cx={0}
                  cy={0}
                  fill="none"
                  stroke={accent.stroke}
                  strokeWidth={12}
                  strokeDasharray={`${circumference} 500`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                />
              </g>
            </svg>
            <div className="-mt-14 text-center">
              <div className="font-mono text-4xl font-bold tracking-tight text-slate-900 dark:text-white tabular-nums">
                {pm25.toFixed(1)}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                µg/m³ · {(pm25 / 15).toFixed(1)}× WHO 24h
              </div>
            </div>
          </div>

          <div className={`p-3 rounded-lg border text-xs leading-relaxed ${accent.surface}`}>
            <span className="font-semibold text-slate-900 dark:text-white">
              {airReport.inversion.riskLevel} inversion risk:
            </span>{" "}
            <span className="text-slate-700 dark:text-slate-300">
              {airReport.category.healthSummary}
            </span>
          </div>
        </div>

        {/* AI Coach Summary Card */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between">
          <div className="p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
                <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                  {ui.today.coachSummaryTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={onRefreshPlan}
                disabled={loadingPlan}
                className="px-3 py-1.5 text-xs font-medium text-indigo-700 dark:text-teal-300 bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/70 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPlan ? "animate-spin" : ""}`} aria-hidden="true" />
                <span>{loadingPlan ? "Updating brief..." : "Personalize Brief"}</span>
              </button>
            </div>

            {planError && (
              <div className="p-3 text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-lg text-amber-900 dark:text-amber-200">
                {planError} — showing live telemetry analysis below.
              </div>
            )}

            <p className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
              {!airReport.isSimulated && plan?.summary ? plan.summary : deterministicCoachSummary}
            </p>

            {/* Outdoor vs Indoor Snapshot */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Indoors · Windows Open
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  ~{indoor.openWindows} µg/m³
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Indoors · Windows Shut
                </div>
                <div className="mt-1 font-mono text-lg font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                  ~{indoor.shutWindows} µg/m³
                </div>
              </div>
              <div className="p-3 rounded-lg bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800/70">
                <div className="text-[11px] font-medium text-teal-800 dark:text-teal-300">
                  Cleanest Window (24h)
                </div>
                <div className="mt-1 font-mono text-sm font-bold text-teal-900 dark:text-teal-200 tabular-nums">
                  {airReport.cleanestWindow.label}
                </div>
                <div className="text-[11px] font-mono text-teal-700 dark:text-teal-400 tabular-nums">
                  est. PM2.5 {airReport.cleanestWindow.avgPm25} µg/m³
                </div>
              </div>
            </div>
          </div>

          <div className="px-6 py-3 bg-slate-50 dark:bg-slate-800/60 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
            <span className="flex items-center gap-1.5">
              <Wind className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span>
                Temp {airReport.current.temperatureC.toFixed(1)}°C · Wind{" "}
                {airReport.current.windSpeedKmh.toFixed(1)} km/h · Humidity{" "}
                {Math.round(airReport.current.humidityPercent)}%
              </span>
            </span>
            <button
              type="button"
              onClick={() => onNavigate("plan")}
              className="font-semibold text-indigo-700 dark:text-teal-400 hover:underline cursor-pointer"
            >
              Open action checklist →
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: 4 Quick Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Cigarette-Equivalents / Day
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {cigsPerDay.toFixed(1)} cigs
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Berkeley Earth rule (22 µg/m³ ≈ 1/day)
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Est. Indoor PM2.5 (Shut / Open)
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {indoor.shutWindows} / {indoor.openWindows}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            µg/m³ · Shut + HEPA ≈ {indoor.shutPlusPurifier} µg/m³
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            US AQI · Traffic NO₂
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {usAqi} <span className="text-base font-normal text-slate-500 dark:text-slate-400">· {airReport.current.no2.toFixed(0)} µg/m³</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            PM10 {airReport.current.pm10.toFixed(0)} µg/m³
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Winter CO₂ Saved
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-teal-700 dark:text-teal-400 tabular-nums">
            {impact.co2AvoidedWinterKg.toFixed(1)} kg
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            From transit &amp; heating swaps ({impact.daysTracked} days)
          </div>
        </div>
      </div>

      {/* Row 3: "What's okay today?" Traffic-Light Guide + Visual Context */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {ui.today.whatsOkayTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Household traffic-light guide calibrated to {pm25.toFixed(1)} µg/m³ PM2.5
              </p>
            </div>
            <ShieldAlert className="w-4 h-4 text-slate-400" aria-hidden="true" />
          </div>

          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {activities.map((item) => {
              const statusColor =
                item.status === "Go"
                  ? "text-emerald-700 dark:text-emerald-400"
                  : item.status === "Caution"
                  ? "text-amber-700 dark:text-amber-400"
                  : "text-rose-700 dark:text-rose-400";
              const StatusIcon =
                item.status === "Go"
                  ? CheckCircle2
                  : item.status === "Caution"
                  ? AlertTriangle
                  : XCircle;

              return (
                <div
                  key={item.id}
                  className="px-6 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {item.label}
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {item.reason}
                    </div>
                  </div>
                  <div className={`inline-flex items-center gap-1.5 text-xs font-semibold shrink-0 ${statusColor}`}>
                    <StatusIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>{item.status}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
          <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
            <SafeImage
              src="/src/assets/images/winter_inversion_cityscape_1795934561887.jpg"
              alt="Winter thermal inversion trapping urban smog over a cold city basin"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-5 space-y-2">
            <div className="text-xs font-semibold text-indigo-700 dark:text-teal-400">
              Why winter haze spikes at dusk
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              {airReport.inversion.explanation}
            </p>
            <div className="pt-1 text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {airReport.inversion.boundaryNote}
            </div>
          </div>
        </div>
      </div>

      {/* Row 4: Next 24 Hours + 5-Day Outlook */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Next 24 Hours Curve */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {ui.today.next24Title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Hourly PM2.5 curve (µg/m³) · Dashed line marks WHO 24h guideline (15 µg/m³)
              </p>
            </div>
            <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
              Peak {Math.max(0, ...hourly.map((h) => h.pm25)).toFixed(1)} µg/m³
            </span>
          </div>

          <div className="w-full overflow-x-auto">
            <svg viewBox={`0 0 ${chartW} ${chartH + 22}`} className="w-full min-w-[460px] h-44">
              <defs>
                <linearGradient id="pmFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={accent.stroke} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={accent.stroke} stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* WHO 15 ug/m3 guideline line */}
              {(() => {
                const whoY = padY + plotH - (15 / maxHourlyPm) * plotH;
                return (
                  <line
                    x1={padX}
                    y1={whoY}
                    x2={chartW - padX}
                    y2={whoY}
                    stroke="#10b981"
                    strokeDasharray="4 4"
                    strokeWidth={1.2}
                  />
                );
              })()}

              {areaPath && <path d={areaPath} fill="url(#pmFill)" />}
              {polylinePts && (
                <polyline
                  fill="none"
                  stroke={accent.stroke}
                  strokeWidth={2.5}
                  points={polylinePts}
                />
              )}

              {points
                .filter((_, idx) => idx % 4 === 0 || idx === points.length - 1)
                .map((pt, i) => {
                  const d = new Date(pt.time);
                  const hrLabel = Number.isNaN(d.getTime())
                    ? pt.time.slice(11, 16)
                    : d.toLocaleTimeString("en-US", { hour: "numeric" });
                  return (
                    <g key={i}>
                      <circle cx={pt.x} cy={pt.y} r={3} fill={accent.stroke} />
                      <text
                        x={pt.x}
                        y={chartH + 12}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[10px] font-mono"
                      >
                        {hrLabel}
                      </text>
                    </g>
                  );
                })}
            </svg>
          </div>
        </div>

        {/* 5-Day Outlook */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {ui.today.fiveDayTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
            Daily mean &amp; peak PM2.5 outlook from CAMS forecast
          </p>

          <div className="space-y-3">
            {(airReport.dailyForecast ?? []).slice(0, 5).map((day) => {
              const barPct = Math.min(100, Math.round((day.avgPm25 / Math.max(80, pm25 * 1.25)) * 100));
              const barColor =
                day.avgAqi <= 50
                  ? "bg-emerald-500"
                  : day.avgAqi <= 100
                  ? "bg-amber-500"
                  : day.avgAqi <= 150
                  ? "bg-orange-500"
                  : day.avgAqi <= 200
                  ? "bg-rose-500"
                  : "bg-purple-600";

              return (
                <div key={day.date} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {day.label}
                    </span>
                    <span className="font-mono text-slate-600 dark:text-slate-400 tabular-nums">
                      Avg {day.avgPm25} µg/m³ · Peak {day.maxPm25} · AQI {day.avgAqi}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full ${barColor}`}
                      style={{ width: `${Math.max(8, barPct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Row 5: Today's Routine (Morning, Midday, Evening, Night) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              {ui.today.routineTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Morning, midday, evening, and overnight protective rhythm
            </p>
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Timed to local dispersion</span>
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {routineCards.map((card) => (
            <div
              key={card.period}
              className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 flex flex-col justify-between gap-3"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-indigo-700 dark:text-teal-400">
                    {card.period}
                  </span>
                  <span className="font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                    {card.timeWindow}
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {card.title}
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {card.action}
                </p>
              </div>
              <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Priority: {card.priority}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
