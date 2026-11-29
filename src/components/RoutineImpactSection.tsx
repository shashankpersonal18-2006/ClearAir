import { ArrowRight, Sparkles, RefreshCw } from "lucide-react";
import type { AirQualityReport, HouseholdProfile, TailoredPlan } from "../types/air";
import { SafeImage } from "./SafeImage";

interface RoutineImpactSectionProps {
  profile: HouseholdProfile;
  onChangeProfile: (next: HouseholdProfile) => void;
  airReport: AirQualityReport | null;
  plan: TailoredPlan | null;
  loading: boolean;
  error: string | null;
  onGeneratePlan: () => void;
  profileSectionRef: React.RefObject<HTMLDivElement | null>;
}

const SENSITIVE_OPTIONS = [
  "Infants / Toddlers",
  "School Children",
  "Older Adults (65+)",
  "Asthma / COPD",
  "Outdoor Athlete / Worker",
];

export function RoutineImpactSection({
  profile,
  onChangeProfile,
  airReport,
  plan,
  loading,
  error,
  onGeneratePlan,
  profileSectionRef,
}: RoutineImpactSectionProps) {
  const toggleSensitive = (group: string) => {
    const exists = profile.sensitiveGroups.includes(group);
    const next = exists
      ? profile.sensitiveGroups.filter((g) => g !== group)
      : [...profile.sensitiveGroups, group];
    onChangeProfile({ ...profile, sensitiveGroups: next });
  };

  return (
    <section id="routine-impact" className="py-12 border-b border-slate-200">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
        <div>
          <p className="text-xs font-medium text-teal-700">Tailored Guidance &amp; Impact</p>
          <h2
            className="mt-1 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900"
            style={{ textWrap: "balance" }}
          >
            Low-Emission Daily Routine &amp; Direct Impact
          </h2>
          <p className="mt-2 text-sm text-slate-600 max-w-2xl">
            Configure your household setup below. Recommendations adapt to{" "}
            {airReport ? `${airReport.location.name}'s live PM2.5 curve and thermal inversion status` : "your local air telemetry"}{" "}
            while quantifying personal exposure reduction and community emissions saved.
          </p>
        </div>

        <button
          type="button"
          onClick={onGeneratePlan}
          disabled={loading || !airReport}
          className="h-11 px-5 inline-flex items-center justify-center gap-2 text-sm font-semibold text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 focus-visible:ring-offset-2"
        >
          {loading ? (
            <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
          ) : (
            <Sparkles className="w-4 h-4" aria-hidden="true" />
          )}
          <span>{loading ? "Generating Plan..." : "Update Tailored Plan"}</span>
        </button>
      </div>

      {/* Household & Lifestyle Configurator */}
      <div
        ref={profileSectionRef}
        id="household-config"
        className="bg-white border border-slate-200 rounded-xl p-6 mb-8"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 mb-5 border-b border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Household &amp; Lifestyle Profile</h3>
          <span className="text-xs text-slate-500">
            Select active conditions, then update your tailored plan
          </span>
        </div>

        <div className="mb-5">
          <div className="text-xs font-medium text-slate-700 mb-2">
            Sensitive Household Members (multi-select)
          </div>
          <div className="flex flex-wrap gap-2">
            {SENSITIVE_OPTIONS.map((opt) => {
              const active = profile.sensitiveGroups.includes(opt);
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => toggleSensitive(opt)}
                  aria-pressed={active}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? "bg-teal-700 text-white border-teal-700"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Home Heating</span>
            <select
              value={profile.heatingSystem}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  heatingSystem: e.target.value as HouseholdProfile["heatingSystem"],
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              <option value="gas_furnace">Natural Gas Furnace / Boiler</option>
              <option value="wood_solid">Wood Stove / Fireplace / Solid Fuel</option>
              <option value="electric_heatpump">Electric Heat Pump</option>
              <option value="district_radiator">District Steam / Radiator</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Cooking Fuel</span>
            <select
              value={profile.cookingFuel}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  cookingFuel: e.target.value as HouseholdProfile["cookingFuel"],
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              <option value="gas_stove">Gas Range / Stovetop</option>
              <option value="electric_induction">Electric / Induction</option>
              <option value="biomass_kerosene">Biomass / Kerosene / Coal</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Indoor Filtration</span>
            <select
              value={profile.filtrationSetup}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  filtrationSetup: e.target.value as HouseholdProfile["filtrationSetup"],
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              <option value="none">No Air Purifier Yet</option>
              <option value="single_hepa">1 Portable HEPA Purifier</option>
              <option value="multi_hepa">Multi-Room HEPA / MERV-13 HVAC</option>
              <option value="diy_corsi_rosenthal">DIY Corsi-Rosenthal Box</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Daily Commute</span>
            <select
              value={profile.commuteMode}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  commuteMode: e.target.value as HouseholdProfile["commuteMode"],
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              <option value="solo_car">Gasoline Car / School Drop-off</option>
              <option value="public_transit">Public Bus / Rail Transit</option>
              <option value="walk_bike">Walking / Cycling</option>
              <option value="carpool_ev">EV / Neighborhood Carpool</option>
              <option value="remote_home">Work / Study From Home</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Window &amp; Envelope Seal</span>
            <select
              value={profile.homeDraftiness}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  homeDraftiness: e.target.value as HouseholdProfile["homeDraftiness"],
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              <option value="drafty_older">Older / Drafty Windows</option>
              <option value="moderate">Moderate Weatherstripping</option>
              <option value="tight_modern">Tightly Sealed Double-Glazed</option>
            </select>
          </label>

          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">Community Focus</span>
            <select
              value={profile.communityRole}
              onChange={(e) =>
                onChangeProfile({
                  ...profile,
                  communityRole: e.target.value as HouseholdProfile["communityRole"],
                })
              }
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-teal-700"
            >
              <option value="family_household">Family Household</option>
              <option value="school_parent">School &amp; Parent Coordinator</option>
              <option value="neighborhood_lead">Neighborhood Resilience Lead</option>
            </select>
          </label>
        </div>

        <div className="mt-4">
          <label className="block">
            <span className="block text-xs font-medium text-slate-700 mb-1.5">
              Optional Daily Context (school hours, outdoor exercise, caregiver constraints)
            </span>
            <input
              type="text"
              value={profile.customNotes}
              onChange={(e) => onChangeProfile({ ...profile, customNotes: e.target.value })}
              placeholder="e.g., 7-year-old walks 15 minutes to school at 8:15 AM; basement apartment..."
              className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700"
            />
          </label>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-8 p-4 bg-rose-50 border border-rose-200 rounded-lg flex flex-wrap items-center justify-between gap-4"
        >
          <p className="text-sm text-rose-800">{error}</p>
          <button
            type="button"
            onClick={onGeneratePlan}
            className="px-3 py-1.5 text-xs font-medium text-rose-900 bg-white border border-rose-300 rounded-md hover:bg-rose-100 cursor-pointer"
          >
            Try Again
          </button>
        </div>
      )}

      {loading && !plan ? (
        <div className="bg-white border border-slate-200 rounded-xl p-8 space-y-6 animate-pulse">
          <div className="h-5 w-2/3 bg-slate-100 rounded" />
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="h-24 bg-slate-100 rounded-lg" />
            ))}
          </div>
          <div className="space-y-3">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="h-16 bg-slate-100 rounded-lg" />
            ))}
          </div>
        </div>
      ) : plan ? (
        <div className="space-y-8">
          {/* Direct Impact Explainer */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-6 sm:p-8 border-b border-slate-200">
              <div className="text-xs font-semibold text-teal-700">Direct Impact Summary</div>
              <p className="mt-2 text-base text-slate-800 leading-relaxed max-w-4xl">
                {plan.summary}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-200 bg-slate-50/70">
              <div className="p-6">
                <div className="text-xs text-slate-500">Personal Inhaled PM2.5 Reduction</div>
                <div className="mt-1.5 text-3xl font-mono font-semibold text-slate-900 tabular-nums">
                  −{Math.round(plan.impactExplainer.personalExposureDropPercent)}%
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Estimated daily respiratory dose reduction from timing &amp; indoor filtration
                </p>
              </div>
              <div className="p-6">
                <div className="text-xs text-slate-500">Direct Particulate Emissions Avoided</div>
                <div className="mt-1.5 text-3xl font-mono font-semibold text-slate-900 tabular-nums">
                  {plan.impactExplainer.avoidedPm25GramsPerWeek.toFixed(1)}
                  <span className="text-sm font-normal text-slate-500 ml-1">g PM2.5 / wk</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Primary fine soot and secondary aerosol precursors kept out of local air
                </p>
              </div>
              <div className="p-6">
                <div className="text-xs text-slate-500">Weekly Carbon Footprint Saved</div>
                <div className="mt-1.5 text-3xl font-mono font-semibold text-slate-900 tabular-nums">
                  {plan.impactExplainer.avoidedCo2KgPerWeek.toFixed(1)}
                  <span className="text-sm font-normal text-slate-500 ml-1">kg CO₂ / wk</span>
                </div>
                <p className="mt-1 text-xs text-slate-600">
                  Combined savings from low-emission commute and clean thermal habits
                </p>
              </div>
            </div>

            <div className="p-6 sm:px-8 border-t border-slate-200 grid grid-cols-1 lg:grid-cols-2 gap-6">
              <div>
                <h4 className="text-xs font-semibold text-slate-900">
                  Why These Choices Matter Today (Atmospheric Mechanism)
                </h4>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  {plan.impactExplainer.atmosphericMechanism}
                </p>
              </div>
              <div>
                <h4 className="text-xs font-semibold text-slate-900">
                  Community Scale Multiplier (100 Neighborhood Households)
                </h4>
                <p className="mt-1.5 text-sm text-slate-600 leading-relaxed">
                  {plan.impactExplainer.communityScaleNote}
                </p>
              </div>
            </div>
          </div>

          {/* Time-Blocked Daily Routine */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
              <h3 className="text-sm font-semibold text-slate-900">
                Low-Emission Daily Schedule
              </h3>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {plan.dailyRoutine.length} routine blocks
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {plan.dailyRoutine.map((step, index) => (
                <div
                  key={`${step.timeWindow}-${index}`}
                  className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-4 items-start"
                >
                  <div className="lg:col-span-3">
                    <div className="text-xs font-mono font-semibold text-teal-700 tabular-nums">
                      {String(index + 1).padStart(2, "0")}. {step.timeWindow}
                    </div>
                    <div className="mt-1 text-base font-semibold text-slate-900">{step.title}</div>
                    <div className="mt-1 text-xs text-slate-500">Priority: {step.priority}</div>
                  </div>

                  <div className="lg:col-span-5">
                    <div className="text-xs font-medium text-slate-500 mb-1">Protective Action</div>
                    <p className="text-sm text-slate-700 leading-relaxed">{step.action}</p>
                  </div>

                  <div className="lg:col-span-4 space-y-2">
                    <div>
                      <div className="text-xs font-medium text-slate-500">Low-Emission Choice</div>
                      <p className="text-xs text-slate-700 mt-0.5 leading-relaxed">
                        {step.emissionChoice}
                      </p>
                    </div>
                    <div>
                      <div className="text-xs font-medium text-teal-700">Direct Exposure Impact</div>
                      <p className="text-xs text-slate-800 font-medium mt-0.5 leading-relaxed">
                        {step.exposureReduction}
                      </p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Sustainable Alternatives & Community Swaps */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-slate-100">
                <SafeImage
                  src="/src/assets/images/low_emission_commute_1795934563493.jpg"
                  alt="Families and cyclists boarding an electric streetcar on a winter morning"
                  fallbackTitle="Low-Emission Urban Mobility"
                  fallbackSubtitle="Electric transit and carpool corridors cut cold-start exhaust"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="text-base font-semibold text-slate-900">
                    Why Cold-Start Vehicles &amp; Wood Smoke Dominate Winter Smog
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">
                    Cold engines run fuel-rich for the first 3–5 km before catalytic converters reach operating temperature, emitting disproportionately high PM2.5 and NO₂ right along school and neighborhood streets.
                  </p>
                </div>
                <div className="mt-4 pt-4 border-t border-slate-200 text-xs text-slate-500">
                  Community swaps focus on high-leverage morning and evening inversion hours.
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">
                  Tailored Sustainable Alternatives
                </h3>
              </div>

              <div className="divide-y divide-slate-200 flex-1">
                {plan.sustainableAlternatives.map((alt, idx) => (
                  <div key={idx} className="p-6 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="text-slate-500 line-through">{alt.currentHabit}</span>
                        <ArrowRight className="w-3.5 h-3.5 text-teal-700 shrink-0" aria-hidden="true" />
                        <span className="font-semibold text-slate-900">{alt.alternative}</span>
                      </div>
                      <span className="text-xs font-mono font-semibold text-teal-800 tabular-nums">
                        {alt.quantifiedMetric}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600 pt-1">
                      <div>
                        <span className="font-semibold text-slate-800">Personal Health: </span>
                        {alt.personalBenefit}
                      </div>
                      <div>
                        <span className="font-semibold text-slate-800">Community Effect: </span>
                        {alt.communityImpact}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
