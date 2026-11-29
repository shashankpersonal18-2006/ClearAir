import type {
  AirQualityAlert,
  AirQualityReport,
  DailyForecastPoint,
  HourlyAirPoint,
  ImpactProgress,
  ManualPollutantInput,
  ModelAssumptions,
  NotificationSettings,
  PlanChecklistItem,
  SmogPresetId,
} from "../types/air";

export const DEFAULT_ASSUMPTIONS: ModelAssumptions = {
  openWindowRatio: 0.85,
  shutWindowRatio: 0.35,
  purifierReductionRatio: 0.68,
  n95FiltrationEfficiency: 0.85,
  inhalationRateM3PerHour: 0.65,
  carCo2GramsPerKm: 170,
};

export const SMOG_PRESETS: Array<{ id: SmogPresetId; label: string; pm25?: number }> = [
  { id: "live", label: "Live data" },
  { id: "pm20", label: "PM2.5 20", pm25: 20 },
  { id: "pm60", label: "PM2.5 60", pm25: 60 },
  { id: "pm150", label: "PM2.5 150", pm25: 150 },
  { id: "pm320", label: "PM2.5 320", pm25: 320 },
  { id: "custom", label: "Custom" },
];

const PM25_BREAKPOINTS = [
  { cLow: 0, cHigh: 12.0, iLow: 0, iHigh: 50 },
  { cLow: 12.1, cHigh: 35.4, iLow: 51, iHigh: 100 },
  { cLow: 35.5, cHigh: 55.4, iLow: 101, iHigh: 150 },
  { cLow: 55.5, cHigh: 150.4, iLow: 151, iHigh: 200 },
  { cLow: 150.5, cHigh: 250.4, iLow: 201, iHigh: 300 },
  { cLow: 250.5, cHigh: 500.4, iLow: 301, iHigh: 500 },
];

export function pm25ToUsAqi(pm25: number): number {
  if (!Number.isFinite(pm25)) return 0;
  const c = Math.max(0, Math.floor(pm25 * 10) / 10);
  for (const b of PM25_BREAKPOINTS) {
    if (c <= b.cHigh) {
      return Math.round(((b.iHigh - b.iLow) / (b.cHigh - b.cLow)) * (c - b.cLow) + b.iLow);
    }
  }
  return 500;
}

export function usAqiToPm25(usAqi: number): number {
  if (!Number.isFinite(usAqi)) return 0;
  const aqi = Math.max(0, Math.min(500, Math.round(usAqi)));
  for (const b of PM25_BREAKPOINTS) {
    if (aqi <= b.iHigh) {
      const val = ((aqi - b.iLow) / (b.iHigh - b.iLow)) * (b.cHigh - b.cLow) + b.cLow;
      return Math.round(val * 10) / 10;
    }
  }
  return 500.4;
}

export function pm10ToUsAqi(pm10: number): number {
  if (!Number.isFinite(pm10)) return 0;
  const c = Math.max(0, Math.floor(pm10));
  const bps = [
    { cLow: 0, cHigh: 54, iLow: 0, iHigh: 50 },
    { cLow: 55, cHigh: 154, iLow: 51, iHigh: 100 },
    { cLow: 155, cHigh: 254, iLow: 101, iHigh: 150 },
    { cLow: 255, cHigh: 354, iLow: 151, iHigh: 200 },
    { cLow: 355, cHigh: 424, iLow: 201, iHigh: 300 },
    { cLow: 425, cHigh: 604, iLow: 301, iHigh: 500 },
  ];
  for (const b of bps) {
    if (c <= b.cHigh) {
      return Math.round(((b.iHigh - b.iLow) / (b.cHigh - b.cLow)) * (c - b.cLow) + b.iLow);
    }
  }
  return 500;
}

export function classifyPm25OrAqi(usAqi: number): AirQualityReport["category"] {
  if (usAqi <= 50) {
    return {
      label: "Good",
      shortLabel: "Good",
      tone: "emerald",
      healthSummary: "Air quality is clean with low fine-particle burden for outdoor activity.",
    };
  }
  if (usAqi <= 100) {
    return {
      label: "Moderate",
      shortLabel: "Moderate",
      tone: "amber",
      healthSummary: "Fair winter air; unusually sensitive people should watch for mild throat or airway irritation.",
    };
  }
  if (usAqi <= 150) {
    return {
      label: "Unhealthy for Sensitive Groups",
      shortLabel: "Sensitive Alert",
      tone: "orange",
      healthSummary: "Children, older adults, and people with asthma or cardiac conditions should limit prolonged outdoor exertion.",
    };
  }
  if (usAqi <= 200) {
    return {
      label: "Unhealthy",
      shortLabel: "Unhealthy",
      tone: "rose",
      healthSummary: "Everyone faces elevated particulate irritation; move vigorous exercise indoors and keep windows shut.",
    };
  }
  if (usAqi <= 300) {
    return {
      label: "Very Unhealthy",
      shortLabel: "Very Unhealthy",
      tone: "purple",
      healthSummary: "Severe smog alert: stay indoors with HEPA filtration running and wear a fitted N95/FFP2 for unavoidable trips.",
    };
  }
  return {
    label: "Hazardous",
    shortLabel: "Hazardous",
    tone: "purple",
    healthSummary: "Emergency winter smog levels. Seal exterior drafts, run indoor purifiers continuously, and keep rescue inhalers handy.",
  };
}

export function buildSimulatedReport(
  base: AirQualityReport | null,
  presetId: SmogPresetId,
  customInput?: ManualPollutantInput
): AirQualityReport | null {
  if (!base || presetId === "live") return base;
  const targetPm =
    presetId === "custom" && customInput
      ? Math.max(0, Math.min(1000, Math.round(customInput.pm25 * 10) / 10))
      : SMOG_PRESETS.find((p) => p.id === presetId)?.pm25 ?? 60;
  const pm10 =
    presetId === "custom" && customInput
      ? Math.max(0, Math.min(1500, Math.round(customInput.pm10 * 10) / 10))
      : Math.round(targetPm * 1.45 * 10) / 10;
  const targetAqi =
    presetId === "custom" && customInput
      ? Math.max(0, Math.min(500, Math.round(customInput.aqi)))
      : Math.max(pm25ToUsAqi(targetPm), pm10ToUsAqi(pm10));
  const no2 = Math.round((14 + targetPm * 0.34) * 10) / 10;

  const now = new Date();
  const hourly: HourlyAirPoint[] = Array.from({ length: 24 }, (_, idx) => {
    const d = new Date(now.getTime() + idx * 3600_000);
    const hr = d.getHours();
    // Diurnal winter inversion curve: cleaner 13:00-16:00 afternoon window, heavier late night/morning rush
    const diurnalFactor = hr >= 12 && hr <= 16 ? 0.68 : hr >= 19 || hr <= 8 ? 1.16 : 0.96;
    const hPm = Math.round(targetPm * diurnalFactor * 10) / 10;
    return {
      time: d.toISOString(),
      usAqi: pm25ToUsAqi(hPm),
      pm25: hPm,
      pm10: Math.round(hPm * 1.45 * 10) / 10,
      no2: Math.round(no2 * diurnalFactor * 10) / 10,
      ozone: Math.round((22 + (hr >= 12 && hr <= 16 ? 18 : 4)) * 10) / 10,
    };
  });

  const dailyForecast: DailyForecastPoint[] = Array.from({ length: 5 }, (_, idx) => {
    const d = new Date(now.getTime() + idx * 86_400_000);
    const dayFactor = [1.0, 0.92, 0.78, 0.85, 0.72][idx] ?? 0.85;
    const avgPm = Math.round(targetPm * dayFactor * 10) / 10;
    const maxPm = Math.round(avgPm * 1.2 * 10) / 10;
    return {
      date: d.toISOString().slice(0, 10),
      label: idx === 0 ? "Today" : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" }),
      avgAqi: pm25ToUsAqi(avgPm),
      maxAqi: pm25ToUsAqi(maxPm),
      avgPm25: avgPm,
      maxPm25: maxPm,
    };
  });

  const alerts: AirQualityAlert[] = [];
  if (targetAqi >= 151) {
    alerts.push({
      id: "sim-severe",
      severity: "critical",
      title: `Simulated Severe Smog Scenario (${targetPm} µg/m³)`,
      detail: `Testing household response at US AQI ${targetAqi}. Indoor air filtration and N95 respiratory protection are critical.`,
      metric: `PM2.5 ${targetPm} µg/m³`,
      actionTip: "Keep windows sealed and verify HEPA purifier runs continuously in sleeping rooms.",
    });
  } else if (targetAqi >= 51) {
    alerts.push({
      id: "sim-moderate",
      severity: "warning",
      title: `Simulated Smog Scenario (${targetPm} µg/m³)`,
      detail: `Testing household response at US AQI ${targetAqi} (${(targetPm / 15).toFixed(1)}× WHO 24-hour guideline).`,
      metric: `US AQI ${targetAqi}`,
      actionTip: "Time brief ventilation and errands during midday dispersion hours.",
    });
  } else {
    alerts.push({
      id: "sim-clean",
      severity: "nominal",
      title: `Simulated Clean-Air Scenario (${targetPm} µg/m³)`,
      detail: "Low fine-particulate scenario suitable for fresh-air cross ventilation and outdoor play.",
      metric: `US AQI ${targetAqi}`,
      actionTip: "Open windows briefly to flush accumulated indoor CO₂.",
    });
  }

  return {
    ...base,
    isSimulated: true,
    simulationLabel:
      presetId === "custom"
        ? `Manual sensor · AQI ${targetAqi} · PM2.5 ${targetPm} · PM10 ${pm10} µg/m³`
        : `Manual simulation · PM2.5 ${targetPm} µg/m³`,
    current: {
      ...base.current,
      usAqi: targetAqi,
      pm25: targetPm,
      pm10,
      no2,
      temperatureC: targetPm >= 150 ? 3.5 : base.current.temperatureC,
      windSpeedKmh: targetPm >= 150 ? 4.2 : base.current.windSpeedKmh,
      surfacePressureHpa: targetPm >= 150 ? 1024 : base.current.surfacePressureHpa,
    },
    category: classifyPm25OrAqi(targetAqi),
    inversion: {
      riskLevel: targetPm >= 120 ? "High" : targetPm >= 45 ? "Moderate" : "Low",
      explanation:
        targetPm >= 120
          ? "Simulated strong winter boundary-layer lid trapping ground-level emissions near street level."
          : targetPm >= 45
          ? "Simulated weak afternoon dispersion with moderate morning and evening particulate buildup."
          : "Simulated active atmospheric mixing dispersing fine particulates cleanly.",
      boundaryNote: `Simulated PM2.5 ${targetPm} µg/m³`,
    },
    cleanestWindow: {
      ...base.cleanestWindow,
      label: "1:00 PM – 4:00 PM",
      avgAqi: pm25ToUsAqi(targetPm * 0.68),
      avgPm25: Math.round(targetPm * 0.68 * 10) / 10,
    },
    hourly,
    dailyForecast,
    alerts,
  };
}

export function estimateIndoorLevels(outdoorPm25: number, assumptions: ModelAssumptions) {
  const openWindows = Math.round(outdoorPm25 * assumptions.openWindowRatio * 10) / 10;
  const shutWindows = Math.round(outdoorPm25 * assumptions.shutWindowRatio * 10) / 10;
  const shutPlusPurifier =
    Math.round(shutWindows * (1 - assumptions.purifierReductionRatio) * 10) / 10;
  return {
    outdoors: Math.round(outdoorPm25 * 10) / 10,
    openWindows,
    shutWindows,
    shutPlusPurifier,
  };
}

export function cigaretteEquivalentsPerDay(pm25: number): number {
  return Math.round((pm25 / 22) * 10) / 10;
}

export interface TrafficLightActivity {
  id: string;
  label: string;
  status: "Go" | "Caution" | "Avoid";
  reason: string;
}

export function evaluateTrafficLightActivities(report: AirQualityReport): TrafficLightActivity[] {
  const pm = report.current.pm25;
  const cleanly = report.cleanestWindow.label;

  return [
    {
      id: "walk",
      label: "Walk outside",
      status: pm <= 35 ? "Go" : pm <= 110 ? "Caution" : "Avoid",
      reason:
        pm <= 35
          ? "Low particulate risk on quieter side streets."
          : pm <= 110
          ? `Keep brisk walks under 30 min near ${cleanly}; pick low-traffic blocks.`
          : "Wear a fitted N95/FFP2 respirator and restrict walks to essential errands.",
    },
    {
      id: "exercise",
      label: "Outdoor exercise",
      status: pm <= 22 ? "Go" : pm <= 55 ? "Caution" : "Avoid",
      reason:
        pm <= 22
          ? "Safe for aerobic workouts away from busy roads."
          : pm <= 55
          ? "Deep breathing increases lung particle deposition; shorten intensity."
          : "Shift cardio, running, and team training indoors with filtration.",
    },
    {
      id: "kids-play",
      label: "Kids' outdoor play",
      status: pm <= 25 ? "Go" : pm <= 75 ? "Caution" : "Avoid",
      reason:
        pm <= 25
          ? "Fine particle load is mild for recess and outdoor games."
          : pm <= 75
          ? `Schedule shorter play sessions during ${cleanly} and watch for coughing.`
          : "Move school recess and after-school sports inside a filtered room.",
    },
    {
      id: "vent",
      label: "Open windows to air out",
      status: pm <= 20 ? "Go" : pm <= 55 ? "Caution" : "Avoid",
      reason:
        pm <= 20
          ? "Outdoor air helps clear indoor CO₂ and cooking moisture."
          : pm <= 55
          ? `Limit to a 10–15 min midday flush (${cleanly}) when haze dips.`
          : "Keep windows latched and sealed; rely on HEPA recirculation instead.",
    },
    {
      id: "laundry",
      label: "Dry laundry outside",
      status: pm <= 30 ? "Go" : pm <= 80 ? "Caution" : "Avoid",
      reason:
        pm <= 30
          ? "Low soot settling on damp fabric."
          : pm <= 80
          ? "Damp textiles capture airborne soot and traffic odor; bring in before dusk."
          : "Dry clothes indoors near a dehumidifier or cross-room fan.",
    },
    {
      id: "car-trips",
      label: "Non-essential car trips",
      status: pm <= 25 ? "Go" : pm <= 70 ? "Caution" : "Avoid",
      reason:
        pm <= 25
          ? "Prefer walking or transit when convenient to keep winter emissions low."
          : pm <= 70
          ? "Combine errands or swap short drives for rail/bus during stagnant air."
          : "Avoid cold-start driving; stagnant winter air traps tailpipe NO₂ and PM2.5.",
    },
  ];
}

export const DEFAULT_PLAN_CHECKLIST: PlanChecklistItem[] = [
  {
    id: "kids-indoors",
    category: "Daily routine",
    title: "Move children's vigorous play & PE indoors when PM2.5 > 55 µg/m³",
    whyItWorks: "Children breathe more air per kilogram of body weight and develop airways rapidly; intense outdoor breathing multiplies fine-particle deposition.",
    doseReduction: "~40–55% less daytime inhaled PM2.5 for kids",
    costEffort: "Zero cost · Schedule change",
    co2SavedKg: 0,
    completed: false,
  },
  {
    id: "n95-commute",
    category: "Daily routine",
    title: "Wear a snug N95, FFP2, or KF94 respirator on smoky commutes",
    whyItWorks: "Electrostatic melt-blown polypropylene media captures ≥94% of 0.3–2.5 µm soot particles when sealed along the nose bridge and jawline.",
    doseReduction: "~80–85% cut in outdoor commute dose",
    costEffort: "Low cost · ~$1.50 per reusable week",
    co2SavedKg: 0,
    completed: false,
  },
  {
    id: "midday-flush",
    category: "Indoor air",
    title: "Latch windows during rush-hour inversions; air out briefly at cleanest midday hour",
    whyItWorks: "Afternoon solar warming lifts the boundary-layer lid so outdoor smog is lowest before evening rush and night cooling trap smoke again.",
    doseReduction: "~35–50% drop in indoor particulate drift",
    costEffort: "Zero cost · 10-min habit",
    co2SavedKg: 0,
    completed: false,
  },
  {
    id: "hepa-bedroom",
    category: "Indoor air",
    title: "Run true-HEPA or DIY Corsi-Rosenthal box continuously in sleeping rooms",
    whyItWorks: "4–5 air changes per hour inside a closed bedroom cuts indoor PM2.5 by ~65–80% across 8 overnight hours of recovery breathing.",
    doseReduction: "~65% overnight inhaled particle drop",
    costEffort: "$40 DIY box or $90+ HEPA unit",
    co2SavedKg: 0,
    completed: false,
  },
  {
    id: "cooking-exhaust",
    category: "Indoor air",
    title: "Run vented range hood + back burners or electric kettle/induction for meals",
    whyItWorks: "High-heat frying and open gas flames spike indoor PM2.5 and NO₂ above street smog levels within minutes if unvented.",
    doseReduction: "~50–70% lower indoor cooking spikes",
    costEffort: "Zero cost · Habit swap",
    co2SavedKg: 0.4,
    completed: false,
  },
  {
    id: "draft-seal",
    category: "Indoor air",
    title: "Seal bottom door gaps and loose window frames with foam weatherstripping",
    whyItWorks: "Blocking pressure-driven cracks slows outdoor winter haze infiltration and reduces heating demand at the same time.",
    doseReduction: "~20–30% lower infiltration ratio",
    costEffort: "Low cost · ~$10 tape roll",
    co2SavedKg: 1.2,
    completed: false,
  },
  {
    id: "transit-swap",
    category: "Sustainable",
    title: "Swap solo cold-start car trips under 5 km for rail, bus, or bundled errands",
    whyItWorks: "Cold catalytic converters emit up to 4× more NOₓ and tailpipe particulates during the first 10 minutes of winter driving.",
    doseReduction: "Cuts street-canyon NO₂ + prevents ~2.4 kg CO₂/trip",
    costEffort: "Zero cost · Saves fuel",
    co2SavedKg: 2.4,
    completed: false,
  },
  {
    id: "no-wood-burn",
    category: "Sustainable",
    title: "Skip decorative wood/coal fires and leaf burning during inversion warnings",
    whyItWorks: "A single residential fireplace evening releases as much PM2.5 as dozens of modern diesel trucks along the same block.",
    doseReduction: "Prevents local smoke plume spikes + ~4.5 kg CO₂",
    costEffort: "Zero cost · Community impact",
    co2SavedKg: 4.5,
    completed: false,
  },
];

export const DEFAULT_IMPACT_PROGRESS: ImpactProgress = {
  streakDays: 3,
  daysTracked: 5,
  co2AvoidedWinterKg: 14.8,
  dailyCounts: [1, 2, 2, 3, 2, 4, 3],
  unlockedIds: ["first-step", "steady-streak"],
  usedSmogLens: false,
  wroteLetter: false,
  sharedAlert: false,
  usedSimulator: false,
};

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  criteriaLabel: string;
}

export const BADGE_DEFINITIONS: BadgeDefinition[] = [
  {
    id: "first-step",
    name: "First Breath",
    description: "Completed your first protective clean-air action in the checklist.",
    criteriaLabel: "1+ plan action",
  },
  {
    id: "steady-streak",
    name: "Steady Streak",
    description: "Checked air guidance and maintained clean-air habits across 3+ days.",
    criteriaLabel: "3+ day streak",
  },
  {
    id: "seal-fit-pro",
    name: "Seal & Fit Pro",
    description: "Committed to well-fitted N95/FFP2 protection during smoky commutes.",
    criteriaLabel: "Mask checklist active",
  },
  {
    id: "clean-commuter",
    name: "Clean Commuter",
    description: "Avoided cold-start solo driving emissions via transit or trip bundling.",
    criteriaLabel: "Transit swap active",
  },
  {
    id: "sanctuary-builder",
    name: "Clean-Air Sanctuary",
    description: "Activated three or more indoor air quality barriers at home.",
    criteriaLabel: "3+ indoor actions",
  },
  {
    id: "civic-voice",
    name: "Civic Voice",
    description: "Drafted a fact-based clean-air letter to a school, landlord, or council.",
    criteriaLabel: "Use Letter Writer",
  },
  {
    id: "smog-lens-spotter",
    name: "Smog Lens Spotter",
    description: "Scanned a room, window, kitchen, or respirator using Smog Lens.",
    criteriaLabel: "Use Smog Lens",
  },
  {
    id: "neighborhood-anchor",
    name: "Neighborhood Anchor",
    description: "Shared a local air alert or explored exposure trade-offs in the simulator.",
    criteriaLabel: "Share alert + Simulator",
  },
];

export const DEFAULT_NOTIFICATION_SETTINGS: NotificationSettings = {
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
