import { useState, useMemo } from "react";
import { Award, Flame, Leaf, Sliders, TrendingDown } from "lucide-react";
import type {
  AirQualityReport,
  ImpactProgress,
  ModelAssumptions,
  PlanChecklistItem,
} from "../types/air";
import { BADGE_DEFINITIONS, estimateIndoorLevels } from "../utils/airCalculations";

interface ImpactViewProps {
  airReport: AirQualityReport | null;
  assumptions: ModelAssumptions;
  impact: ImpactProgress;
  checklist: PlanChecklistItem[];
  onMarkSimulatorUsed: () => void;
}

export function ImpactView({
  airReport,
  assumptions,
  impact,
  checklist,
  onMarkSimulatorUsed,
}: ImpactViewProps) {
  const defaultPm = Math.round(airReport?.current.pm25 ?? 60);

  // What-if simulator controls
  const [simPm25, setSimPm25] = useState<number>(defaultPm);
  const [outdoorHours, setOutdoorHours] = useState<number>(1.5);
  const [commuteHours, setCommuteHours] = useState<number>(1.0);
  const [commuteMode, setCommuteMode] = useState<"car" | "transit" | "walk_bike" | "remote">("transit");
  const [n95Outdoors, setN95Outdoors] = useState<boolean>(true);
  const [windowsShut, setWindowsShut] = useState<boolean>(true);
  const [purifierOn, setPurifierOn] = useState<boolean>(true);

  const completedActionsCount = checklist.filter((c) => c.completed).length;

  const touchSimulator = (fn: () => void) => {
    fn();
    onMarkSimulatorUsed();
  };

  // Compute daily inhaled PM2.5 dose (µg/day) across baseline vs simulated scenario
  const simResult = useMemo(() => {
    const rate = assumptions.inhalationRateM3PerHour;
    const indoor = estimateIndoorLevels(simPm25, assumptions);
    const totalOutdoorH = outdoorHours + (commuteMode === "remote" ? 0 : commuteHours);
    const indoorH = Math.max(0, 24 - totalOutdoorH);

    // Baseline: windows open, no purifier, no N95, driving car
    const baselineOutdoorDose = totalOutdoorH * simPm25 * rate;
    const baselineIndoorDose = indoorH * indoor.openWindows * rate;
    const baselineDose = baselineOutdoorDose + baselineIndoorDose;

    // Simulated outdoor concentration factor (car cabin slightly filters vs roadside walk, remote = indoor)
    const maskMult = n95Outdoors ? 1 - assumptions.n95FiltrationEfficiency : 1;
    const outdoorExposurePm = simPm25 * maskMult;
    const simOutdoorDose =
      (outdoorHours + (commuteMode === "remote" ? 0 : commuteHours * (commuteMode === "walk_bike" ? 1.15 : 0.9))) *
      outdoorExposurePm *
      rate;

    const chosenIndoorPm = windowsShut
      ? purifierOn
        ? indoor.shutPlusPurifier
        : indoor.shutWindows
      : indoor.openWindows;
    const simIndoorDose = indoorH * chosenIndoorPm * rate;
    const simulatedDose = simOutdoorDose + simIndoorDose;

    const dropPct =
      baselineDose > 0 ? Math.max(0, Math.round(((baselineDose - simulatedDose) / baselineDose) * 100)) : 0;

    // Rank impact levers individually
    const leverShut = indoorH * (indoor.openWindows - indoor.shutWindows) * rate;
    const leverPurifier = windowsShut
      ? indoorH * (indoor.shutWindows - indoor.shutPlusPurifier) * rate
      : 0;
    const leverMask = (outdoorHours + (commuteMode === "remote" ? 0 : commuteHours)) * simPm25 * assumptions.n95FiltrationEfficiency * rate;

    const levers = [
      { label: "Run HEPA purifier indoors", savedUg: Math.round(leverPurifier) },
      { label: "Keep windows sealed during haze", savedUg: Math.round(leverShut) },
      { label: "Wear fitted N95 outdoors", savedUg: Math.round(leverMask) },
    ].sort((a, b) => b.savedUg - a.savedUg);

    // Weekly CO2 avoided relative to solo car commute (assumes ~18 km/h avg city speed)
    const kmPerDay = commuteHours * 18;
    const co2FactorKg = assumptions.carCo2GramsPerKm / 1000;
    const modeSavingsRatio =
      commuteMode === "remote" ? 1 : commuteMode === "walk_bike" ? 1 : commuteMode === "transit" ? 0.65 : 0;
    const weeklyCo2SavedKg = Math.round(kmPerDay * 5 * co2FactorKg * modeSavingsRatio * 10) / 10;

    return {
      baselineDose: Math.round(baselineDose),
      simulatedDose: Math.round(simulatedDose),
      dropPct,
      levers,
      weeklyCo2SavedKg,
    };
  }, [simPm25, outdoorHours, commuteHours, commuteMode, n95Outdoors, windowsShut, purifierOn, assumptions]);

  const maxDailyCount = Math.max(4, ...impact.dailyCounts);
  const dayLabels = ["6d", "5d", "4d", "3d", "2d", "Yest", "Today"];

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium text-indigo-700 dark:text-teal-400">
          Exposure Reduction &amp; Personal Milestones
        </p>
        <h1 className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-white">
          Impact &amp; what-if simulator
        </h1>
      </div>

      {/* Progress KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Day streak</span>
            <Flame className="w-4 h-4 text-amber-500" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {impact.streakDays} days
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Consecutive check-ins</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Clean-air actions</span>
            <TrendingDown className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {completedActionsCount} / {checklist.length}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Active checklist habits</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>CO₂ avoided this winter</span>
            <Leaf className="w-4 h-4 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {impact.co2AvoidedWinterKg.toFixed(1)} kg
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Transport &amp; fuel swaps</div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>Days tracked</span>
            <Award className="w-4 h-4 text-indigo-500" aria-hidden="true" />
          </div>
          <div className="mt-1.5 font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
            {impact.daysTracked}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {impact.unlockedIds.length} of {BADGE_DEFINITIONS.length} badges unlocked
          </div>
        </div>
      </div>

      {/* 7-Day Activity Bar Chart + Badges */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* 7-Day Activity Bar Chart */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              7-day activity
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Daily clean-air actions completed over the past week
            </p>
          </div>

          <div className="my-6 flex items-end justify-between gap-2 h-40 pt-4 border-b border-slate-200 dark:border-slate-800">
            {impact.dailyCounts.slice(-7).map((count, idx) => {
              const heightPct = Math.max(8, Math.round((count / maxDailyCount) * 100));
              const isToday = idx === 6;
              return (
                <div key={idx} className="flex-1 flex flex-col items-center gap-2 h-full justify-end">
                  <span className="font-mono text-[11px] text-slate-600 dark:text-slate-400 tabular-nums">
                    {count}
                  </span>
                  <div
                    className={`w-full max-w-[32px] rounded-t-md transition-all ${
                      isToday ? "bg-indigo-600 dark:bg-teal-500" : "bg-indigo-200 dark:bg-indigo-900"
                    }`}
                    style={{ height: `${heightPct}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-500 dark:text-slate-400">
            {dayLabels.map((lbl) => (
              <span key={lbl} className="flex-1 text-center">
                {lbl}
              </span>
            ))}
          </div>
        </div>

        {/* 8 Unlockable Badges */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <div className="mb-4">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Badges
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Milestones unlocked by protective habits, home checks, and community sharing
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {BADGE_DEFINITIONS.map((badge) => {
              const unlocked = impact.unlockedIds.includes(badge.id);
              return (
                <div
                  key={badge.id}
                  className={`p-3.5 rounded-lg border transition-colors ${
                    unlocked
                      ? "bg-indigo-50/70 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800"
                      : "bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-75"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Award
                        className={`w-4 h-4 shrink-0 ${
                          unlocked
                            ? "text-indigo-600 dark:text-teal-400"
                            : "text-slate-400 dark:text-slate-600"
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-semibold text-slate-900 dark:text-white">
                        {badge.name}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        unlocked
                          ? "text-emerald-700 dark:text-emerald-400"
                          : "text-slate-500 dark:text-slate-500"
                      }`}
                    >
                      {unlocked ? "Unlocked" : badge.criteriaLabel}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-snug">
                    {badge.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interactive What-If Simulator */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                What-if simulator
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Test how daily habits change your inhaled PM2.5 dose (µg/day) and weekly CO₂ footprint
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <label htmlFor="sim-pm25-range" className="font-medium text-slate-700 dark:text-slate-300">
                  Outdoor PM2.5 (µg/m³)
                </label>
                <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                  {simPm25} µg/m³
                </span>
              </div>
              <input
                id="sim-pm25-range"
                type="range"
                min={5}
                max={350}
                step={5}
                value={simPm25}
                onChange={(e) => touchSimulator(() => setSimPm25(Number(e.target.value)))}
                className="w-full accent-indigo-600"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="sim-outdoor-hours" className="font-medium text-slate-700 dark:text-slate-300">
                    Outdoor hours / day
                  </label>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {outdoorHours.toFixed(1)} h
                  </span>
                </div>
                <input
                  id="sim-outdoor-hours"
                  type="range"
                  min={0}
                  max={6}
                  step={0.5}
                  value={outdoorHours}
                  onChange={(e) => touchSimulator(() => setOutdoorHours(Number(e.target.value)))}
                  className="w-full accent-indigo-600"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <label htmlFor="sim-commute-hours" className="font-medium text-slate-700 dark:text-slate-300">
                    Commute hours / day
                  </label>
                  <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                    {commuteHours.toFixed(1)} h
                  </span>
                </div>
                <input
                  id="sim-commute-hours"
                  type="range"
                  min={0}
                  max={4}
                  step={0.5}
                  value={commuteHours}
                  onChange={(e) => touchSimulator(() => setCommuteHours(Number(e.target.value)))}
                  className="w-full accent-indigo-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label htmlFor="sim-commute-mode" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  Commute mode
                </label>
                <select
                  id="sim-commute-mode"
                  value={commuteMode}
                  onChange={(e) =>
                    touchSimulator(() =>
                      setCommuteMode(e.target.value as "car" | "transit" | "walk_bike" | "remote")
                    )
                  }
                  className="w-full h-9 px-2.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
                >
                  <option value="car">Solo car</option>
                  <option value="transit">Bus / Rail transit</option>
                  <option value="walk_bike">Walk / Bike</option>
                  <option value="remote">Work / Study from home</option>
                </select>
              </div>

              <div className="flex flex-wrap gap-2 pt-4 sm:pt-5">
                {[
                  {
                    label: "N95 outdoors",
                    active: n95Outdoors,
                    toggle: () => touchSimulator(() => setN95Outdoors((v) => !v)),
                  },
                  {
                    label: "Windows shut",
                    active: windowsShut,
                    toggle: () => touchSimulator(() => setWindowsShut((v) => !v)),
                  },
                  {
                    label: "HEPA purifier",
                    active: purifierOn,
                    toggle: () => touchSimulator(() => setPurifierOn((v) => !v)),
                  },
                ].map((btn) => (
                  <button
                    key={btn.label}
                    type="button"
                    aria-pressed={btn.active}
                    onClick={btn.toggle}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg border cursor-pointer transition-colors ${
                      btn.active
                        ? "bg-indigo-600 border-indigo-600 text-white"
                        : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Live Readout + Biggest Levers */}
          <div className="lg:col-span-5 p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Simulated daily dose
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-indigo-700 dark:text-teal-400 tabular-nums">
                  {simResult.simulatedDose} µg
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  vs {simResult.baselineDose} µg unprotected
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Total exposure drop
                </div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                  -{simResult.dropPct}%
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                  ~{simResult.weeklyCo2SavedKg} kg CO₂/wk saved
                </div>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Biggest impact levers in this scenario
              </div>
              {simResult.levers.map((lever, i) => (
                <div key={lever.label} className="flex items-center justify-between text-xs">
                  <span className="text-slate-600 dark:text-slate-300">
                    {i + 1}. {lever.label}
                  </span>
                  <span className="font-mono font-semibold text-teal-700 dark:text-teal-400 tabular-nums">
                    -{lever.savedUg} µg/day
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
