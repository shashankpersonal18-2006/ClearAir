import { useState } from "react";
import type { AirQualityReport, TailoredPlan } from "../types/air";
import { SafeImage } from "./SafeImage";

interface IndoorAirSectionProps {
  airReport: AirQualityReport | null;
  plan: TailoredPlan | null;
}

export function IndoorAirSection({ airReport, plan }: IndoorAirSectionProps) {
  const [roomAreaSqm, setRoomAreaSqm] = useState(28);
  const [cadrM3h, setCadrM3h] = useState(420);
  const [sealFactor, setSealFactor] = useState<0.65 | 0.45 | 0.25>(0.45);
  const [indoorSourceUg, setIndoorSourceUg] = useState<0 | 18 | 45>(18);

  const outdoorPm25 = airReport?.current.pm25 ?? 55;
  const roomVolumeM3 = roomAreaSqm * 2.6;
  const achNatural = sealFactor === 0.65 ? 0.9 : sealFactor === 0.45 ? 0.5 : 0.25;
  const achFiltration = cadrM3h / roomVolumeM3;
  const depositionRate = 0.2;

  const baselineIndoorPm =
    (achNatural * sealFactor * outdoorPm25 + indoorSourceUg * 0.6) /
    (achNatural + depositionRate);

  const filteredIndoorPm =
    (achNatural * sealFactor * outdoorPm25 + indoorSourceUg * 0.6) /
    (achNatural + depositionRate + achFiltration);

  const reductionPct =
    baselineIndoorPm > 0
      ? Math.max(0, Math.min(95, Math.round(((baselineIndoorPm - filteredIndoorPm) / baselineIndoorPm) * 100)))
      : 0;

  return (
    <section id="indoor-air" className="py-12 border-b border-slate-200">
      <div className="mb-8">
        <p className="text-xs font-medium text-teal-700">Indoor Air Quality Lab</p>
        <h2
          className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
          style={{ textWrap: "balance" }}
        >
          Indoor Filtration Hacks &amp; Exposure Simulator
        </h2>
        <p className="mt-2 text-sm text-slate-600 max-w-2xl">
          Because families spend 80–90% of winter hours indoors, sealing infiltration drafts and boosting Clean Air Delivery Rate (CADR) dramatically lowers inhaled PM2.5 even during severe outdoor smog.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch mb-8">
        {/* Interactive Room Exposure Simulator */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200">
              <h3 className="text-base font-semibold text-slate-900">
                Room PM2.5 Mass-Balance Calculator
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                Outdoor PM2.5: {outdoorPm25.toFixed(1)} µg/m³
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <label htmlFor="room-size-range">Clean-Air Room Area</label>
                  <span className="font-mono tabular-nums text-slate-900">{roomAreaSqm} m²</span>
                </div>
                <input
                  id="room-size-range"
                  type="range"
                  min={12}
                  max={70}
                  step={2}
                  value={roomAreaSqm}
                  onChange={(e) => setRoomAreaSqm(Number(e.target.value))}
                  className="w-full accent-teal-700 cursor-pointer"
                />
                <div className="flex justify-between text-[11px] text-slate-400 font-mono mt-1">
                  <span>12 m² Bedroom</span>
                  <span>70 m² Living Space</span>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-medium text-slate-700 mb-1.5">
                  <label htmlFor="cadr-select">Purifier / DIY Box CADR</label>
                  <span className="font-mono tabular-nums text-slate-900">{cadrM3h} m³/h</span>
                </div>
                <select
                  id="cadr-select"
                  value={cadrM3h}
                  onChange={(e) => setCadrM3h(Number(e.target.value))}
                  className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
                >
                  <option value={0}>No Filtration (0 m³/h)</option>
                  <option value={220}>Compact Bedroom HEPA (220 m³/h)</option>
                  <option value={420}>Standard Living-Room HEPA (420 m³/h)</option>
                  <option value={780}>DIY 4-Filter Corsi-Rosenthal Box (780 m³/h)</option>
                </select>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Window &amp; Door Draft Sealing
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {[
                    { label: "Drafty", val: 0.65 as const },
                    { label: "Standard", val: 0.45 as const },
                    { label: "Sealed", val: 0.25 as const },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setSealFactor(opt.val)}
                      className={`py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                        sealFactor === opt.val
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-700 mb-1.5">
                  Indoor Combustion / Cooking
                </span>
                <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                  {[
                    { label: "Electric / Vented", val: 0 as const },
                    { label: "Gas Stove", val: 18 as const },
                    { label: "Incense / Fry", val: 45 as const },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => setIndoorSourceUg(opt.val)}
                      className={`py-1.5 px-1 text-xs font-medium rounded-md transition-colors truncate cursor-pointer ${
                        indoorSourceUg === opt.val
                          ? "bg-white text-slate-900 shadow-xs"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Calculated Telemetry Output */}
          <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-5">
            <div>
              <div className="text-xs text-slate-500">Unfiltered Indoor PM2.5</div>
              <div className="mt-1 text-2xl font-mono font-semibold text-slate-700 tabular-nums">
                {baselineIndoorPm.toFixed(1)}
                <span className="text-xs font-normal text-slate-500 ml-1">µg/m³</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">With Your Controls</div>
              <div className="mt-1 text-2xl font-mono font-semibold text-teal-800 tabular-nums">
                {filteredIndoorPm.toFixed(1)}
                <span className="text-xs font-normal text-teal-700 ml-1">µg/m³</span>
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Total Air Changes &amp; Drop</div>
              <div className="mt-1 text-2xl font-mono font-semibold text-slate-900 tabular-nums">
                {achFiltration.toFixed(1)} ACH · −{reductionPct}%
              </div>
            </div>
          </div>
        </div>

        {/* Architectural Cutaway Illustration */}
        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="aspect-[4/3] bg-slate-50">
            <SafeImage
              src="/src/assets/images/indoor_hepa_filtration_1795934561950.jpg"
              alt="Architectural cutaway showing HEPA air filtration and sealed double-glazed window airflow"
              fallbackTitle="Clean-Air Room Architecture"
              fallbackSubtitle="Combine perimeter weatherstripping with continuous HEPA recirculation"
              className="w-full h-full object-cover"
            />
          </div>
          <div className="p-6 flex-1">
            <h3 className="text-base font-semibold text-slate-900">
              Create One Protected Clean-Air Sleep Room
            </h3>
            <p className="mt-2 text-sm text-slate-600 leading-relaxed">
              If whole-home filtration is unaffordable, focus sealing tape and a single HEPA unit or DIY MERV-13 box fan inside the bedroom where children and elders sleep for 8+ hours nightly.
            </p>
          </div>
        </div>
      </div>

      {/* GenAI Tailored Indoor Air Quality Hacks */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
          <h3 className="text-sm font-semibold text-slate-900">
            Practical Indoor Air Quality Hacks
          </h3>
          <span className="text-xs text-slate-500">
            Tailored to your heating, cooking, and envelope setup
          </span>
        </div>

        {plan?.indoorHacks && plan.indoorHacks.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200">
            {plan.indoorHacks.map((hack, idx) => (
              <div
                key={idx}
                className={`p-6 ${idx >= 2 ? "border-t border-slate-200" : ""}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 mb-1.5">
                  <span className="font-semibold text-teal-700">{hack.costTier}</span>
                  <span>{hack.cadence}</span>
                </div>
                <h4 className="text-base font-semibold text-slate-900">{hack.title}</h4>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{hack.steps}</p>
                <p className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-700 leading-relaxed">
                  <span className="font-semibold text-slate-900">Direct Impact: </span>
                  {hack.impactExplanation}
                </p>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-8 text-sm text-slate-500">
            Tailored indoor air quality protocols will populate automatically once your location plan loads.
          </div>
        )}
      </div>
    </section>
  );
}
