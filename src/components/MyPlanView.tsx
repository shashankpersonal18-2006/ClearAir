import { useState } from "react";
import { Check, Plus, RefreshCw, Sparkles, Trash2 } from "lucide-react";
import type { AirQualityReport, PlanChecklistItem, TailoredPlan } from "../types/air";
import { sanitizePlainText } from "../utils/security";
import { SafeImage } from "./SafeImage";

interface MyPlanViewProps {
  checklist: PlanChecklistItem[];
  onToggleItem: (id: string) => void;
  onAddCustomItem: (item: {
    title: string;
    category: PlanChecklistItem["category"];
    whyItWorks: string;
    costEffort: string;
  }) => void;
  onRemoveItem: (id: string) => void;
  airReport: AirQualityReport | null;
  plan: TailoredPlan | null;
  loadingPlan: boolean;
  planError: string | null;
  onRefreshPlan: () => void;
}

type CategoryTab = "All" | PlanChecklistItem["category"];

export function MyPlanView({
  checklist,
  onToggleItem,
  onAddCustomItem,
  onRemoveItem,
  airReport,
  plan,
  loadingPlan,
  planError,
  onRefreshPlan,
}: MyPlanViewProps) {
  const [tab, setTab] = useState<CategoryTab>("All");
  const [newTitle, setNewTitle] = useState("");
  const [newCategory, setNewCategory] = useState<PlanChecklistItem["category"]>("Daily routine");
  const [newReason, setNewReason] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const completedCount = checklist.filter((item) => item.completed).length;
  const pct = checklist.length > 0 ? Math.round((completedCount / checklist.length) * 100) : 0;

  const filtered = checklist.filter((item) => tab === "All" || item.category === tab);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = sanitizePlainText(newTitle, 180);
    if (cleanedTitle.length < 3) {
      setFormError("Please enter an action title (at least 3 characters).");
      return;
    }
    setFormError(null);
    onAddCustomItem({
      title: cleanedTitle,
      category: newCategory,
      whyItWorks:
        sanitizePlainText(newReason, 280) ||
        "Reduces household particulate inhalation or winter neighborhood combustion emissions.",
      costEffort: "Custom action",
    });
    setNewTitle("");
    setNewReason("");
  };

  return (
    <div className="space-y-6">
      {/* Header + Completion Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-indigo-700 dark:text-teal-400">
              Actionable Daily &amp; Home Checklist
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Your clean-air plan
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {airReport
                ? `Calibrated for ${airReport.location.name} at PM2.5 ${airReport.current.pm25.toFixed(1)} µg/m³ (${airReport.category.label}).`
                : "Track daily habits, indoor filtration barriers, and low-emission swaps."}
            </p>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="font-mono text-2xl font-bold text-slate-900 dark:text-white tabular-nums">
                {pct}%
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {completedCount} of {checklist.length} active
              </div>
            </div>
            <button
              type="button"
              onClick={onRefreshPlan}
              disabled={loadingPlan}
              className="h-10 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingPlan ? "animate-spin" : ""}`} aria-hidden="true" />
              <span>{loadingPlan ? "Generating..." : "AI Personalize"}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-indigo-600 to-teal-500 rounded-full transition-all duration-300"
            style={{ width: `${pct}%` }}
          />
        </div>

        {planError && (
          <div className="mt-4 p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
            {planError}
          </div>
        )}
      </div>

      {/* Filter Tabs + Add Item */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter plan categories"
          className="flex items-center gap-1 p-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto"
        >
          {(["All", "Daily routine", "Indoor air", "Sustainable"] as const).map((category) => (
            <button
              key={category}
              type="button"
              role="tab"
              aria-selected={tab === category}
              onClick={() => setTab(category)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                tab === category
                  ? "bg-indigo-600 text-white"
                  : "text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
              }`}
            >
              {category}
            </button>
          ))}
        </div>
      </div>

      {/* Checklist Cards */}
      <div className="space-y-3">
        {filtered.map((item) => {
          const isCustom = item.id.startsWith("custom-");
          return (
            <div
              key={item.id}
              className={`p-5 rounded-xl border transition-colors ${
                item.completed
                  ? "bg-teal-50/50 dark:bg-teal-950/25 border-teal-200 dark:border-teal-800/70"
                  : "bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800"
              }`}
            >
              <div className="flex items-start gap-4">
                <button
                  type="button"
                  onClick={() => onToggleItem(item.id)}
                  aria-label={`Mark "${item.title}" as ${item.completed ? "incomplete" : "complete"}`}
                  className={`mt-0.5 w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                    item.completed
                      ? "bg-teal-600 border-teal-600 text-white"
                      : "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-transparent hover:border-indigo-600"
                  }`}
                >
                  <Check className="w-4 h-4" aria-hidden="true" />
                </button>

                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-medium text-indigo-700 dark:text-teal-400">
                      {item.category}
                      <span className="mx-1.5 text-slate-300 dark:text-slate-600">·</span>
                      <span className="text-slate-500 dark:text-slate-400">{item.costEffort}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                        {item.doseReduction}
                      </span>
                      {isCustom && (
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.id)}
                          aria-label={`Delete ${item.title}`}
                          className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  <h3
                    className={`text-sm sm:text-base font-semibold ${
                      item.completed
                        ? "line-through text-slate-500 dark:text-slate-400"
                        : "text-slate-900 dark:text-white"
                    }`}
                  >
                    {item.title}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <strong className="font-semibold text-slate-800 dark:text-slate-200">
                      Why it works:
                    </strong>{" "}
                    {item.whyItWorks}
                  </p>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Custom Checklist Action */}
      <form
        onSubmit={handleAdd}
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3"
      >
        <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
          Add a custom household or school action
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label htmlFor="custom-plan-title" className="sr-only">
              Custom action title
            </label>
            <input
              id="custom-plan-title"
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g., Run classroom Corsi-Rosenthal fan from 8am–3pm"
              className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
            />
          </div>
          <div className="sm:col-span-3">
            <label htmlFor="custom-plan-category" className="sr-only">
              Action category
            </label>
            <select
              id="custom-plan-category"
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value as PlanChecklistItem["category"])}
              className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
            >
              <option value="Daily routine">Daily routine</option>
              <option value="Indoor air">Indoor air</option>
              <option value="Sustainable">Sustainable</option>
            </select>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="custom-plan-reason" className="sr-only">
              Why it helps (optional)
            </label>
            <input
              id="custom-plan-reason"
              type="text"
              value={newReason}
              onChange={(e) => setNewReason(e.target.value)}
              placeholder="Why it helps (optional)"
              className="w-full h-10 px-3 text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
            />
          </div>
          <button
            type="submit"
            className="sm:col-span-2 h-10 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add</span>
          </button>
        </div>
        {formError && (
          <p role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
            {formError}
          </p>
        )}
      </form>

      {/* AI Sustainable Alternatives & Direct Impact */}
      {plan?.sustainableAlternatives && plan.sustainableAlternatives.length > 0 && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-8 p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                AI-Tailored Low-Emission Swaps
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {plan.sustainableAlternatives.map((alt, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
                >
                  <div className="text-xs font-mono font-semibold text-teal-700 dark:text-teal-400">
                    {alt.quantifiedMetric}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {alt.alternative}
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-medium">Personal:</span> {alt.personalBenefit}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <span className="font-medium">Neighborhood:</span> {alt.communityImpact}
                  </p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-200 dark:border-slate-800 flex flex-col">
            <div className="aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
              <SafeImage
                src="/src/assets/images/low_emission_commute_1795934563493.jpg"
                alt="Clean winter rail and electric transit helping clear neighborhood air"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-5 space-y-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Community Inversion Physics
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                {plan.impactExplainer.communityScaleNote}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
