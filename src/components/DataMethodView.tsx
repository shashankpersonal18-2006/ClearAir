import { BookOpen, Database, Lock, RotateCcw, Sliders } from "lucide-react";
import type { ModelAssumptions } from "../types/air";
import { DEFAULT_ASSUMPTIONS } from "../utils/airCalculations";

interface DataMethodViewProps {
  assumptions: ModelAssumptions;
  onChangeAssumptions: (next: ModelAssumptions) => void;
}

export function DataMethodView({ assumptions, onChangeAssumptions }: DataMethodViewProps) {
  const updateField = (key: keyof ModelAssumptions, val: number) => {
    onChangeAssumptions({
      ...assumptions,
      [key]: val,
    });
  };

  return (
    <div className="space-y-6">
      {/* Live Data Sources & Health Standards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
            <h1 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Live Data Sources
            </h1>
          </div>

          <ul className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <li>
              <strong className="text-slate-900 dark:text-white">
                Open-Meteo Air Quality API (CAMS):
              </strong>{" "}
              Supplies current and 5-day hourly modeled PM2.5, PM10, US &amp; European AQI, NO₂, SO₂, CO, O₃, and aerosol optical depth.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">
                Open-Meteo Weather Telemetry:
              </strong>{" "}
              Provides surface temperature (°C), 10m wind speed (km/h), relative humidity, and surface pressure (hPa) to score winter thermal inversion risk.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">
                Open-Meteo Geocoding &amp; OpenStreetMap Overpass:
              </strong>{" "}
              Resolves city coordinates, reverse-geocodes GPS checks, and maps hospitals, clinics, pharmacies, and public clean-air shelters within 7–10 km.
            </li>
          </ul>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Health &amp; Air Standards
            </h2>
          </div>

          <ul className="space-y-3 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
            <li>
              <strong className="text-slate-900 dark:text-white">
                US EPA PM2.5 &amp; AQI Breakpoints:
              </strong>{" "}
              Maps µg/m³ to Good (0–50), Moderate (51–100), Unhealthy for Sensitive Groups (101–150), Unhealthy (151–200), Very Unhealthy (201–300), and Hazardous (301+).
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">
                WHO 24-Hour Air Quality Guideline:
              </strong>{" "}
              Sets 15 µg/m³ PM2.5 as the 24-hour health reference threshold used in alerts and our 24-hour trend chart.
            </li>
            <li>
              <strong className="text-slate-900 dark:text-white">
                Berkeley Earth Cigarette-Equivalence Rule:
              </strong>{" "}
              Communicates daily particulate burden using the benchmark of ~22 µg/m³ PM2.5 over 24 hours ≈ 1 cigarette/day.
            </li>
          </ul>
        </div>
      </div>

      {/* Editable Model Assumptions */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Editable Exposure &amp; Filtration Model Assumptions
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Adjust these engineering estimates to match your building tightness, mask fit, and transport baseline. Changes update Today, Indoor Air, and Impact immediately.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onChangeAssumptions(DEFAULT_ASSUMPTIONS)}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset defaults</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label htmlFor="assumption-open-window" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Windows-open infiltration ratio
            </label>
            <input
              id="assumption-open-window"
              type="number"
              min={0.5}
              max={1}
              step={0.05}
              value={assumptions.openWindowRatio}
              onChange={(e) =>
                updateField("openWindowRatio", Math.min(1, Math.max(0.4, Number(e.target.value) || 0.85)))
              }
              className="mt-2 w-full h-9 px-3 font-mono text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md tabular-nums"
            />
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              Fraction of outdoor PM2.5 entering when open (default 0.85)
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label htmlFor="assumption-shut-window" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Windows-shut infiltration ratio
            </label>
            <input
              id="assumption-shut-window"
              type="number"
              min={0.1}
              max={0.8}
              step={0.05}
              value={assumptions.shutWindowRatio}
              onChange={(e) =>
                updateField("shutWindowRatio", Math.min(0.85, Math.max(0.1, Number(e.target.value) || 0.35)))
              }
              className="mt-2 w-full h-9 px-3 font-mono text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md tabular-nums"
            />
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              Tight modern ~0.25 · Older drafty ~0.50 (default 0.35)
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label htmlFor="assumption-purifier-drop" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              HEPA / Corsi-Rosenthal drop ratio
            </label>
            <input
              id="assumption-purifier-drop"
              type="number"
              min={0.2}
              max={0.95}
              step={0.05}
              value={assumptions.purifierReductionRatio}
              onChange={(e) =>
                updateField(
                  "purifierReductionRatio",
                  Math.min(0.95, Math.max(0.2, Number(e.target.value) || 0.68))
                )
              }
              className="mt-2 w-full h-9 px-3 font-mono text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md tabular-nums"
            />
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              Room particle reduction at 4–5 ACH (default 0.68)
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label htmlFor="assumption-n95" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              N95 / FFP2 effective filtration
            </label>
            <input
              id="assumption-n95"
              type="number"
              min={0.4}
              max={0.95}
              step={0.05}
              value={assumptions.n95FiltrationEfficiency}
              onChange={(e) =>
                updateField(
                  "n95FiltrationEfficiency",
                  Math.min(0.98, Math.max(0.3, Number(e.target.value) || 0.85))
                )
              }
              className="mt-2 w-full h-9 px-3 font-mono text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md tabular-nums"
            />
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              Real-world seal-adjusted reduction (default 0.85)
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label htmlFor="assumption-inhalation" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Breathing rate (m³/hour)
            </label>
            <input
              id="assumption-inhalation"
              type="number"
              min={0.3}
              max={2.0}
              step={0.05}
              value={assumptions.inhalationRateM3PerHour}
              onChange={(e) =>
                updateField(
                  "inhalationRateM3PerHour",
                  Math.min(2.5, Math.max(0.25, Number(e.target.value) || 0.65))
                )
              }
              className="mt-2 w-full h-9 px-3 font-mono text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md tabular-nums"
            />
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              Average rest/light-activity inhalation (default 0.65)
            </div>
          </div>

          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
            <label htmlFor="assumption-car-co2" className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              Car CO₂ factor (g/km)
            </label>
            <input
              id="assumption-car-co2"
              type="number"
              min={50}
              max={350}
              step={10}
              value={assumptions.carCo2GramsPerKm}
              onChange={(e) =>
                updateField("carCo2GramsPerKm", Math.min(400, Math.max(40, Number(e.target.value) || 170)))
              }
              className="mt-2 w-full h-9 px-3 font-mono text-sm bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-md tabular-nums"
            />
            <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-400">
              Average winter urban passenger car (default 170 g/km)
            </div>
          </div>
        </div>
      </div>

      {/* AI Processing & Privacy Disclosure */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Lock className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            AI Processing &amp; Local Privacy
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          ClearAir runs AI guidance server-side via Google Gemini API endpoints (<code className="font-mono text-xs">/api/assistant/*</code>) and seamlessly supports Cloudflare Workers AI (<code className="font-mono text-xs">env.AI</code>) when deployed on Cloudflare without a separate key. Checklist items, readiness kits, notification thresholds, model assumptions, and progress streaks are stored exclusively in your browser&apos;s <code className="font-mono text-xs">localStorage</code>—no user account or server database is required.
        </p>
      </div>
    </div>
  );
}
