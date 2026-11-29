import { useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Home,
  Sliders,
  Sparkles,
  Upload,
} from "lucide-react";
import type {
  AirQualityReport,
  ModelAssumptions,
  PhotoCheckResult,
} from "../types/air";
import { getLanguageName } from "../i18n/translations";
import { estimateIndoorLevels } from "../utils/airCalculations";
import { parseFiniteNumber, safeReadJsonResponse, sanitizePlainText } from "../utils/security";
import { SafeImage } from "./SafeImage";

interface IndoorAirViewProps {
  airReport: AirQualityReport | null;
  assumptions: ModelAssumptions;
  language: string;
  onMarkSmogLensUsed: () => void;
}

const ROOM_GUIDES = [
  {
    room: "Bedroom",
    priority: "Highest Priority (8h Overnight)",
    steps: [
      "Keep bedroom windows latched after dusk when cold inversion layers peak.",
      "Position a true-HEPA purifier or DIY MERV-13 fan 30 cm away from walls near the bed.",
      "Avoid burning candles, incense, or ultrasonic fragrance diffusers overnight.",
    ],
  },
  {
    room: "Kitchen",
    priority: "Primary Indoor Spike Source",
    steps: [
      "Turn on your vented range hood before lighting burners and leave it on 10 minutes afterward.",
      "Use back burners with lids on, or switch boiling/simmering to an electric kettle or induction plate.",
      "If your hood only recirculates, crack a leeward window slightly only during high-heat frying, then reseal.",
    ],
  },
  {
    room: "Living room",
    priority: "Clean-Air Refuge Zone",
    steps: [
      "Designate one main shared room as the household clean-air zone during severe smog days.",
      "Use a damp microfiber cloth on floors and shelves twice a week instead of dry sweeping, which kicks up settled soot.",
      "Run ceiling fans on low upward winter mode to help mix air toward the purifier intake.",
    ],
  },
  {
    room: "Doors & Windows",
    priority: "Envelope Sealing",
    steps: [
      "Press adhesive foam weatherstripping along rattling window sashes and balcony door frames.",
      "Place a fabric draft stopper or rolled towel at the bottom gap of exterior hallway doors.",
      "Check trickle vents and dryer flap seals so cold polluted outdoor air isn't pulled indoors.",
    ],
  },
];

const MYTH_CHECKS = [
  {
    myth: "A few potted houseplants clean winter smog from a room.",
    reality:
      "Chamber tests show plants absorb gas trace slowly; you would need dozens of potted plants per square meter to match even a small HEPA purifier's particle removal rate.",
  },
  {
    myth: "Sleeping with a window cracked a few centimeters is always healthier.",
    reality:
      "During winter inversions, midnight outdoor PM2.5 often exceeds midday levels. Keep windows shut overnight and air out briefly at the cleanest midday hour instead.",
  },
  {
    myth: "Lighting scented candles or incense freshens smoky indoor air.",
    reality:
      "Combustion wicks and incense sticks emit ultrafine soot and VOCs that add directly to indoor PM2.5; use an activated-carbon + HEPA purifier for odors.",
  },
  {
    myth: "A loose blue surgical mask blocks fine winter smog.",
    reality:
      "Side gaps around the cheeks and nose bridge let smoky air bypass the cloth. Choose a head-strap N95, FFP2, or tightly fitted KF94 with a pinched nose wire.",
  },
];

async function compressImageFileToBase64(file: File): Promise<{ base64: string; mimeType: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported or corrupted image file."));
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas unavailable."));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.84);
        const base64 = dataUrl.split(",")[1] ?? "";
        resolve({ base64, mimeType: "image/jpeg", previewUrl: dataUrl });
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

export function IndoorAirView({
  airReport,
  assumptions,
  language,
  onMarkSmogLensUsed,
}: IndoorAirViewProps) {
  const outdoorPm = airReport?.current.pm25 ?? 60;
  const levels = estimateIndoorLevels(outdoorPm, assumptions);
  const maxBar = Math.max(25, levels.outdoors);

  // Purifier CADR Calculator state
  const [areaInput, setAreaInput] = useState("24");
  const [heightInput, setHeightInput] = useState("2.7");
  const validArea = parseFiniteNumber(areaInput, 4, 300);
  const validHeight = parseFiniteNumber(heightInput, 1.8, 8);
  const areaM2 = validArea ?? 24;
  const heightM = validHeight ?? 2.7;
  const purifierInputError =
    validArea === null
      ? "Enter room area between 4 and 300 m²."
      : validHeight === null
      ? "Enter ceiling height between 1.8 and 8.0 m."
      : null;

  const volumeM3 = Math.round(areaM2 * heightM * 10) / 10;
  const targetCadr4Ach = Math.round(volumeM3 * 4);
  const targetCadr5Ach = Math.round(volumeM3 * 5);

  // Smog Lens photo check state
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [photoBase64, setPhotoBase64] = useState<string | null>(null);
  const [photoMime, setPhotoMime] = useState<string>("image/jpeg");
  const [photoQuestion, setPhotoQuestion] = useState("");
  const [photoLoading, setPhotoLoading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoResult, setPhotoResult] = useState<PhotoCheckResult | null>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setPhotoResult(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      setPhotoError("Please select a JPEG, PNG, or WebP image file.");
      return;
    }
    if (file.size > 12 * 1024 * 1024) {
      setPhotoError("Selected image exceeds 12 MB. Please choose a smaller photo.");
      return;
    }
    try {
      const compressed = await compressImageFileToBase64(file);
      if (!compressed.base64) {
        setPhotoError("Could not encode photo.");
        return;
      }
      setPhotoPreview(compressed.previewUrl);
      setPhotoBase64(compressed.base64);
      setPhotoMime(compressed.mimeType);
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : "Failed to load image.");
    }
  };

  const handleAnalyzePhoto = async () => {
    if (!photoBase64 || photoLoading) return;
    setPhotoLoading(true);
    setPhotoError(null);
    try {
      const resp = await fetch("/api/assistant/photo-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: photoBase64,
          mimeType: photoMime,
          question: sanitizePlainText(photoQuestion, 500),
          airReport,
          language: getLanguageName(language),
        }),
      });
      const parsed = await safeReadJsonResponse<PhotoCheckResult>(resp);
      if (!parsed.ok || !parsed.data || !parsed.data.summary?.trim()) {
        setPhotoError(parsed.error ?? "Photo check returned an empty response. Please try again.");
      } else {
        setPhotoResult(parsed.data);
        onMarkSmogLensUsed();
      }
    } catch {
      setPhotoError("Network error while running Smog Lens.");
    } finally {
      setPhotoLoading(false);
    }
  };

  const comparisonRows = [
    { label: "Outdoors (Ambient)", val: levels.outdoors, bar: "bg-rose-500" },
    { label: "Indoors · Windows open", val: levels.openWindows, bar: "bg-amber-500" },
    { label: "Indoors · Windows shut", val: levels.shutWindows, bar: "bg-indigo-600" },
    { label: "Windows shut + HEPA purifier", val: levels.shutPlusPurifier, bar: "bg-emerald-600" },
  ];

  return (
    <div className="space-y-6">
      {/* Top Grid: Inside vs Outside + Purifier Size Calculator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Inside vs Outside Comparison */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
          <div>
            <p className="text-xs font-medium text-indigo-700 dark:text-teal-400">
              Ventilation &amp; Filtration Physics
            </p>
            <h1 className="mt-0.5 font-display text-2xl font-bold text-slate-900 dark:text-white">
              Inside vs outside
            </h1>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Estimated PM2.5 across room states based on current {outdoorPm.toFixed(1)} µg/m³ outdoor air (WHO 24h target: 15 µg/m³)
            </p>
          </div>

          <div className="space-y-4">
            {comparisonRows.map((row) => {
              const widthPct = Math.min(100, Math.max(6, Math.round((row.val / maxBar) * 100)));
              return (
                <div key={row.label} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200">
                      {row.label}
                    </span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums">
                      {row.val.toFixed(1)} µg/m³
                    </span>
                  </div>
                  <div className="h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full ${row.bar}`} style={{ width: `${widthPct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300">
            Closing exterior windows removes roughly{" "}
            <strong className="font-semibold text-slate-900 dark:text-white">
              {Math.round((1 - assumptions.shutWindowRatio) * 100)}%
            </strong>{" "}
            of outdoor PM2.5 drift; pairing sealed rooms with a sized HEPA unit cuts remaining particles by another{" "}
            <strong className="font-semibold text-slate-900 dark:text-white">
              {Math.round(assumptions.purifierReductionRatio * 100)}%
            </strong>
            .
          </div>
        </div>

        {/* Purifier Size Calculator */}
        <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col justify-between">
          <div className="p-6 space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Purifier size calculator
              </h2>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="room-area-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Room area (m²)
                </label>
                <input
                  id="room-area-input"
                  type="number"
                  min={4}
                  max={300}
                  step={1}
                  value={areaInput}
                  onChange={(e) => setAreaInput(e.target.value)}
                  className="w-full h-10 px-3 font-mono text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-indigo-600"
                />
              </div>
              <div>
                <label
                  htmlFor="ceiling-height-input"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1"
                >
                  Ceiling height (m)
                </label>
                <input
                  id="ceiling-height-input"
                  type="number"
                  min={1.8}
                  max={8}
                  step={0.1}
                  value={heightInput}
                  onChange={(e) => setHeightInput(e.target.value)}
                  className="w-full h-10 px-3 font-mono text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-indigo-600"
                />
              </div>
            </div>
            {purifierInputError && (
              <div role="alert" className="text-xs font-medium text-rose-700 dark:text-rose-300">
                {purifierInputError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                <div className="text-[11px] text-slate-500 dark:text-slate-400">Room volume</div>
                <div className="mt-1 font-mono text-xl font-bold text-slate-900 dark:text-white tabular-nums">
                  {volumeM3} m³
                </div>
              </div>
              <div className="p-3.5 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800">
                <div className="text-[11px] text-indigo-700 dark:text-teal-300">
                  Target CADR (4–5 ACH)
                </div>
                <div className="mt-1 font-mono text-xl font-bold text-indigo-900 dark:text-white tabular-nums">
                  {targetCadr4Ach}–{targetCadr5Ach} m³/h
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Check the purifier box for its <strong className="text-slate-800 dark:text-slate-200">Smoke / PM2.5 CADR</strong> (in m³/h) on medium/quiet speed—running a larger unit on medium avoids bedroom fan noise while still reaching 4–5 air changes per hour.
            </p>
          </div>

          <div className="aspect-[16/7] w-full overflow-hidden border-t border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-800">
            <SafeImage
              src="/src/assets/images/indoor_hepa_filtration_1795934561950.jpg"
              alt="Clean living space with HEPA filtration during winter haze"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      </div>

      {/* Smog Lens: Photo Check */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Camera className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Smog Lens: photo check
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Upload a photo of a window gap, kitchen stove, purifier placement, mask fit, or street haze to inspect exposure risks and practical fixes.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-3">
            <label
              htmlFor="smog-lens-file"
              className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-indigo-500 dark:hover:border-teal-400 rounded-xl p-5 text-center cursor-pointer transition-colors bg-slate-50 dark:bg-slate-800/50"
            >
              <input
                id="smog-lens-file"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                aria-label="Upload photo for Smog Lens air quality inspection"
                onChange={handleFileChange}
                className="sr-only"
              />
              {photoPreview ? (
                <img
                  src={photoPreview}
                  alt="Uploaded room or environment preview"
                  referrerPolicy="no-referrer"
                  className="max-h-48 mx-auto rounded-lg object-contain"
                />
              ) : (
                <div className="py-4 space-y-2">
                  <Upload className="w-7 h-7 mx-auto text-slate-500 dark:text-slate-400" aria-hidden="true" />
                  <div className="text-xs font-medium text-slate-700 dark:text-slate-200">
                    Click to choose a JPEG, PNG, or WebP photo
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400">
                    Automatically resized in your browser before analysis
                  </div>
                </div>
              )}
            </label>

            <div>
              <label htmlFor="smog-lens-question" className="sr-only">
                Optional question about the uploaded photo
              </label>
              <input
                id="smog-lens-question"
                type="text"
                value={photoQuestion}
                onChange={(e) => setPhotoQuestion(e.target.value)}
                placeholder="Optional question (e.g., Is this purifier too close to the wall?)"
                className="w-full h-10 px-3 text-xs sm:text-sm bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:border-indigo-600"
              />
            </div>

            <button
              type="button"
              onClick={handleAnalyzePhoto}
              disabled={!photoBase64 || photoLoading}
              className="w-full h-10 px-4 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>{photoLoading ? "Inspecting photo..." : "Analyze with Smog Lens"}</span>
            </button>
          </div>

          <div className="lg:col-span-7">
            {photoError && (
              <div
                role="alert"
                className="p-4 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs text-rose-800 dark:text-rose-200"
              >
                {photoError}
              </div>
            )}

            {photoResult ? (
              <div className="p-5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    Inspection Result
                  </span>
                  <span
                    className={`text-xs font-semibold ${
                      photoResult.riskLevel === "High"
                        ? "text-rose-700 dark:text-rose-400"
                        : photoResult.riskLevel === "Moderate"
                        ? "text-amber-700 dark:text-amber-400"
                        : "text-emerald-700 dark:text-emerald-400"
                    }`}
                  >
                    {photoResult.riskLevel} risk
                  </span>
                </div>

                <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                  {photoResult.summary}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-1.5">
                      Observed Factors
                    </div>
                    <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {photoResult.findings.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900 dark:text-white mb-1.5">
                      Recommended Fixes
                    </div>
                    <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 list-disc pl-4">
                      {photoResult.recommendedFixes.map((fix, i) => (
                        <li key={i}>{fix}</li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-xs text-teal-700 dark:text-teal-400 font-medium">
                  Estimated impact: {photoResult.estimatedImpact}
                </div>
              </div>
            ) : (
              <div className="p-6 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400 space-y-2">
                <div className="font-semibold text-slate-700 dark:text-slate-200">
                  Good photos to test with Smog Lens
                </div>
                <ul className="list-disc pl-4 space-y-1">
                  <li>A drafty window frame or balcony door seal</li>
                  <li>Your kitchen stove and range hood setup during cooking</li>
                  <li>Where your air purifier or Corsi-Rosenthal box sits in the bedroom</li>
                  <li>An N95/FFP2 respirator fit check (nose bridge &amp; cheek seal)</li>
                </ul>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Room by Room Guidance */}
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <Home className="w-4 h-4 text-indigo-600 dark:text-teal-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Room by room
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {ROOM_GUIDES.map((guide) => (
            <div
              key={guide.room}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                  {guide.room}
                </h3>
                <span className="text-[11px] font-medium text-indigo-700 dark:text-teal-400">
                  {guide.priority}
                </span>
              </div>
              <ul className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                {guide.steps.map((s, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2
                      className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 mt-0.5 shrink-0"
                      aria-hidden="true"
                    />
                    <span>{s}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {/* Myth Check */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Myth check
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {MYTH_CHECKS.map((item, idx) => (
            <div
              key={idx}
              className="p-4 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 space-y-1.5"
            >
              <div className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                Myth: &ldquo;{item.myth}&rdquo;
              </div>
              <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                <strong className="font-semibold text-emerald-700 dark:text-emerald-400">
                  Evidence:
                </strong>{" "}
                {item.reality}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
