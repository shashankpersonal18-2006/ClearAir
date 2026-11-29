import { GoogleGenAI, Type, ThinkingLevel } from "@google/genai/web";
import type {
  AirQualityAlert,
  AirQualityReport,
  DailyForecastPoint,
  GeoLocation,
  GroundingSource,
  HouseholdProfile,
  HourlyAirPoint,
  MedicalFacility,
} from "../src/types/air.ts";

export interface CloudflareAiBinding {
  run(model: string, inputs: Record<string, unknown>): Promise<unknown>;
}

export interface WorkerEnv {
  GEMINI_API_KEY?: string;
  GOOGLE_GEMINI_API_KEY?: string;
  GOOGLE_API_KEY?: string;
  AI?: CloudflareAiBinding;
}

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function resolveGeminiApiKey(env: WorkerEnv): string {
  const candidates = [
    env.GEMINI_API_KEY,
    env.GOOGLE_GEMINI_API_KEY,
    env.GOOGLE_API_KEY,
    typeof process !== "undefined" ? process.env?.GEMINI_API_KEY : undefined,
    typeof process !== "undefined" ? process.env?.GOOGLE_GEMINI_API_KEY : undefined,
    typeof process !== "undefined" ? process.env?.GOOGLE_API_KEY : undefined,
  ];
  for (const raw of candidates) {
    if (typeof raw === "string") {
      const trimmed = raw.trim();
      if (trimmed && trimmed !== "MY_GEMINI_API_KEY") {
        return trimmed;
      }
    }
  }
  return "";
}

function getGeminiClient(env: WorkerEnv): GoogleGenAI {
  const apiKey = resolveGeminiApiKey(env);
  if (!apiKey) {
    throw new Error(
      "No AI provider configured: bind Cloudflare Workers AI (variable name AI) or add GEMINI_API_KEY as a Cloudflare secret."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function extractWorkersAiText(result: unknown): string {
  if (typeof result === "string") return result;
  if (!result || typeof result !== "object") return "";
  const rec = result as Record<string, unknown>;
  if (typeof rec.response === "string") return rec.response;
  if (Array.isArray(rec.choices)) {
    const first = rec.choices[0] as { message?: { content?: unknown }; text?: unknown } | undefined;
    if (typeof first?.message?.content === "string") return first.message.content;
    if (typeof first?.text === "string") return first.text;
  }
  return "";
}

function extractJsonObject(raw: string): Record<string, unknown> {
  const trimmed = raw.trim();
  const unfenced = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(unfenced) as Record<string, unknown>;
  } catch {
    const firstBrace = unfenced.indexOf("{");
    const lastBrace = unfenced.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1)) as Record<string, unknown>;
    }
    throw new Error("Model did not return valid JSON.");
  }
}

async function runWorkersAiText(
  aiBinding: CloudflareAiBinding,
  systemInstruction: string,
  prompt: string,
  jsonMode = false
): Promise<string> {
  const models = ["@cf/meta/llama-3.1-8b-instruct-fast", "@cf/meta/llama-3.1-8b-instruct"];
  let lastErr: unknown;
  for (const model of models) {
    try {
      const inputs: Record<string, unknown> = {
        messages: [
          {
            role: "system",
            content: jsonMode
              ? `${systemInstruction}\nReturn ONLY raw valid JSON with no markdown code fences or extra commentary.`
              : systemInstruction,
          },
          { role: "user", content: prompt },
        ],
        max_tokens: 1400,
      };
      if (jsonMode) {
        inputs.response_format = { type: "json_object" };
      }
      const res = await aiBinding.run(model, inputs);
      const text = extractWorkersAiText(res).trim();
      if (text) return text;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr ?? new Error("Cloudflare Workers AI returned an empty response.");
}

async function runWorkersAiVision(
  aiBinding: CloudflareAiBinding,
  systemInstruction: string,
  prompt: string,
  imageBase64: string,
  mimeType: string
): Promise<string> {
  const dataUri = `data:${mimeType};base64,${imageBase64}`;
  const res = await aiBinding.run("@cf/meta/llama-3.2-11b-vision-instruct", {
    messages: [
      {
        role: "system",
        content: `${systemInstruction}\nReturn ONLY raw valid JSON matching the requested schema.`,
      },
      {
        role: "user",
        content: [
          { type: "text", text: prompt },
          { type: "image_url", image_url: { url: dataUri } },
        ],
      },
    ],
    max_tokens: 900,
  });
  const text = extractWorkersAiText(res).trim();
  if (!text) throw new Error("Cloudflare Workers AI vision model returned an empty response.");
  return text;
}

function parseCoordinates(latRaw: unknown, lonRaw: unknown): { lat: number; lon: number } | null {
  const lat = Number(latRaw);
  const lon = Number(lonRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
  return { lat, lon };
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function classifyAqi(usAqi: number): AirQualityReport["category"] {
  if (usAqi <= 50) {
    return {
      label: "Good",
      shortLabel: "Good",
      tone: "emerald",
      healthSummary: "Air quality is satisfactory with minimal respiratory risk for the general public.",
    };
  }
  if (usAqi <= 100) {
    return {
      label: "Moderate",
      shortLabel: "Moderate",
      tone: "amber",
      healthSummary:
        "Acceptable air quality, though unusually sensitive individuals may experience mild airway irritation.",
    };
  }
  if (usAqi <= 150) {
    return {
      label: "Unhealthy for Sensitive Groups",
      shortLabel: "Sensitive Alert",
      tone: "orange",
      healthSummary:
        "Children, older adults, and anyone with asthma, COPD, or heart conditions should shorten outdoor exertion.",
    };
  }
  if (usAqi <= 200) {
    return {
      label: "Unhealthy",
      shortLabel: "Unhealthy",
      tone: "rose",
      healthSummary:
        "Everyone may begin to experience respiratory irritation. Move vigorous exercise indoors and seal drafts.",
    };
  }
  if (usAqi <= 300) {
    return {
      label: "Very Unhealthy",
      shortLabel: "Very Unhealthy",
      tone: "purple",
      healthSummary:
        "Health alert: significant risk of respiratory distress. Avoid non-essential outdoor exposure and run HEPA filtration continuously.",
    };
  }
  return {
    label: "Hazardous",
    shortLabel: "Hazardous",
    tone: "purple",
    healthSummary:
      "Emergency conditions. Remain indoors in a filtered clean-air room and keep rescue respiratory medications accessible.",
  };
}

function computeInversionRisk(
  tempC: number,
  windKmh: number,
  pressureHpa: number,
  pm25: number
): AirQualityReport["inversion"] {
  let score = 0;
  if (windKmh < 8) score += 2;
  else if (windKmh < 14) score += 1;

  if (pressureHpa >= 1020) score += 2;
  else if (pressureHpa >= 1015) score += 1;

  if (tempC <= 5) score += 2;
  else if (tempC <= 12) score += 1;

  if (pm25 >= 35) score += 1;

  if (score >= 5) {
    return {
      riskLevel: "High",
      explanation:
        "Calm surface winds, high barometric pressure, and cold air are forming a thermal lid that traps vehicle exhaust and heating smoke near street level.",
      boundaryNote: `Wind ${windKmh.toFixed(1)} km/h · Pressure ${Math.round(pressureHpa)} hPa · Temp ${tempC.toFixed(1)}°C`,
    };
  }
  if (score >= 3) {
    return {
      riskLevel: "Moderate",
      explanation:
        "Weak horizontal mixing may allow morning and evening traffic or heating plumes to linger in low-lying neighborhoods.",
      boundaryNote: `Wind ${windKmh.toFixed(1)} km/h · Pressure ${Math.round(pressureHpa)} hPa · Temp ${tempC.toFixed(1)}°C`,
    };
  }
  return {
    riskLevel: "Low",
    explanation:
      "Active atmospheric mixing or milder winds are helping disperse fine particulates vertically and horizontally.",
    boundaryNote: `Wind ${windKmh.toFixed(1)} km/h · Pressure ${Math.round(pressureHpa)} hPa · Temp ${tempC.toFixed(1)}°C`,
  };
}

function findCleanestWindow(hourly: HourlyAirPoint[]): AirQualityReport["cleanestWindow"] {
  const next24 = hourly.slice(0, 24);
  if (next24.length < 3) {
    const first = next24[0] ?? { time: new Date().toISOString(), usAqi: 0, pm25: 0 };
    return {
      startIso: first.time,
      endIso: first.time,
      label: "Next 3 hours",
      avgAqi: Math.round(first.usAqi),
      avgPm25: Math.round(first.pm25 * 10) / 10,
    };
  }

  let bestIdx = 0;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let i = 0; i <= next24.length - 3; i++) {
    const windowAvgAqi = (next24[i].usAqi + next24[i + 1].usAqi + next24[i + 2].usAqi) / 3;
    const windowAvgPm = (next24[i].pm25 + next24[i + 1].pm25 + next24[i + 2].pm25) / 3;
    const composite = windowAvgAqi + windowAvgPm;
    if (composite < bestScore) {
      bestScore = composite;
      bestIdx = i;
    }
  }

  const slice = next24.slice(bestIdx, bestIdx + 3);
  const avgAqi = Math.round(slice.reduce((acc, p) => acc + p.usAqi, 0) / slice.length);
  const avgPm25 = Math.round((slice.reduce((acc, p) => acc + p.pm25, 0) / slice.length) * 10) / 10;

  const formatHour = (iso: string) => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(11, 16);
    return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  };

  return {
    startIso: slice[0].time,
    endIso: slice[slice.length - 1].time,
    label: `${formatHour(slice[0].time)} – ${formatHour(slice[slice.length - 1].time)}`,
    avgAqi,
    avgPm25,
  };
}

function buildAlerts(
  usAqi: number,
  pm25: number,
  no2: number,
  inversion: AirQualityReport["inversion"],
  cleanestWindow: AirQualityReport["cleanestWindow"]
): AirQualityAlert[] {
  const alerts: AirQualityAlert[] = [];

  if (usAqi >= 201) {
    alerts.push({
      id: "aqi-emergency",
      severity: "critical",
      title: "Severe Urban Smog Alert",
      detail: `US AQI has reached ${Math.round(usAqi)}, indicating hazardous/very unhealthy particulate density for all residents.`,
      metric: `US AQI ${Math.round(usAqi)}`,
      actionTip:
        "Seal exterior doors/windows, run HEPA filtration on high, and wear a fitted N95/KF94 if stepping outside.",
    });
  } else if (usAqi >= 101) {
    alerts.push({
      id: "aqi-sensitive",
      severity: "warning",
      title: "Elevated Particulate Health Advisory",
      detail: `US AQI is ${Math.round(usAqi)}. Children, older adults, and people with asthma face heightened airway inflammation.`,
      metric: `US AQI ${Math.round(usAqi)}`,
      actionTip: `Schedule unavoidable errands during the ${cleanestWindow.label} cleaner-air window (est. AQI ${cleanestWindow.avgAqi}).`,
    });
  }

  if (pm25 > 15) {
    const ratio = (pm25 / 15).toFixed(1);
    alerts.push({
      id: "pm25-who",
      severity: pm25 >= 55 ? "critical" : pm25 >= 35 ? "warning" : "advisory",
      title: `PM2.5 is ${ratio}× WHO 24-Hour Guideline`,
      detail: `Fine particles (≤2.5 µm) penetrate deep into alveoli and bloodstream. Current concentration is ${pm25.toFixed(1)} µg/m³ (WHO guideline: 15 µg/m³).`,
      metric: `${pm25.toFixed(1)} µg/m³ PM2.5`,
      actionTip:
        "Avoid frying/grilling indoors without vented range extraction and switch off solid-fuel fireplaces.",
    });
  }

  if (no2 >= 40) {
    alerts.push({
      id: "no2-traffic",
      severity: no2 >= 100 ? "warning" : "advisory",
      title: "Nitrogen Dioxide Corridor Accumulation",
      detail: `Traffic and gas combustion byproducts are elevated at ${no2.toFixed(1)} µg/m³, which narrows bronchial passages in children.`,
      metric: `${no2.toFixed(1)} µg/m³ NO₂`,
      actionTip:
        "Keep kids' walking routes at least one block off arterial roads and avoid idling vehicles during school pickup.",
    });
  }

  if (inversion.riskLevel === "High" || inversion.riskLevel === "Moderate") {
    alerts.push({
      id: "inversion-trap",
      severity: inversion.riskLevel === "High" ? "warning" : "advisory",
      title: `${inversion.riskLevel} Winter Thermal Inversion Risk`,
      detail: inversion.explanation,
      metric: inversion.boundaryNote,
      actionTip:
        "Postpone cross-ventilation until midday sun breaks surface stagnation, and prioritize indoor source elimination.",
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      id: "nominal-air",
      severity: "nominal",
      title: "Nominal Dispersion Conditions",
      detail:
        "Current particulate and gas concentrations are within low-risk thresholds with healthy atmospheric mixing.",
      metric: `US AQI ${Math.round(usAqi)} · PM2.5 ${pm25.toFixed(1)} µg/m³`,
      actionTip:
        "Take advantage of clean ambient air for brief cross-ventilation to refresh indoor CO₂ levels.",
    });
  }

  return alerts;
}

const medicalCache = new Map<string, { expiresAt: number; facilities: MedicalFacility[] }>();
const routineCache = new Map<string, { expiresAt: number; data: Record<string, unknown> }>();
const routineInFlight = new Map<string, Promise<Record<string, unknown>>>();
const careSearchCache = new Map<
  string,
  { expiresAt: number; payload: { summaryMarkdown: string; sources: GroundingSource[]; queriedAt: string } }
>();
let hydrogenCooldownUntil = 0;
let searchGroundingCooldownUntil = 0;

function isTransientCapacityError(err: unknown): boolean {
  const raw = err instanceof Error ? err.message : String(err);
  return (
    raw.includes("429") ||
    raw.includes("RESOURCE_EXHAUSTED") ||
    raw.includes("503") ||
    raw.includes("UNAVAILABLE") ||
    raw.includes("high demand")
  );
}

function extractReadableErrorMessage(raw: string): string {
  const jsonStart = raw.indexOf("{");
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        error?: { message?: string };
        message?: string;
      };
      if (parsed?.error?.message) return parsed.error.message;
      if (parsed?.message) return parsed.message;
    } catch {
      // fall back
    }
  }
  return raw;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function generateWithResilience(
  ai: GoogleGenAI,
  params: {
    contents: unknown;
    systemInstruction?: string;
    responseMimeType?: string;
    responseSchema?: unknown;
    useSearchGrounding?: boolean;
  }
) {
  const buildConfig = (model: string, withSearch: boolean) => {
    const config: Record<string, unknown> = {
      thinkingConfig: {
        thinkingLevel:
          model === "gemini-3.1-flash-lite" ? ThinkingLevel.MINIMAL : ThinkingLevel.LOW,
      },
    };
    if (params.systemInstruction) config.systemInstruction = params.systemInstruction;
    if (withSearch) {
      config.tools = [{ googleSearch: {} }];
    } else {
      if (params.responseMimeType) config.responseMimeType = params.responseMimeType;
      if (params.responseSchema) config.responseSchema = params.responseSchema;
    }
    return config;
  };

  const now = Date.now();
  if (params.useSearchGrounding && now < searchGroundingCooldownUntil) {
    throw new Error("429 RESOURCE_EXHAUSTED: Search grounding in cooldown");
  }

  const modelsToTry = params.useSearchGrounding
    ? ["gemini-3.1-flash-lite"]
    : now < hydrogenCooldownUntil
    ? ["gemini-3.1-flash-lite"]
    : ["gemini-3.1-flash-lite", "gemini-4-hydrogen"];

  let lastErr: unknown;

  for (const model of modelsToTry) {
    const maxAttempts = params.useSearchGrounding ? 1 : 2;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await ai.models.generateContent({
          model,
          contents: params.contents as Parameters<typeof ai.models.generateContent>[0]["contents"],
          config: buildConfig(model, Boolean(params.useSearchGrounding)),
        });
      } catch (err) {
        lastErr = err;
        if (params.useSearchGrounding && isTransientCapacityError(err)) {
          searchGroundingCooldownUntil = Date.now() + 5 * 60 * 1000;
          throw err;
        }
        if (model === "gemini-4-hydrogen" && isTransientCapacityError(err)) {
          hydrogenCooldownUntil = Date.now() + 2 * 60 * 1000;
        }
        if (!isTransientCapacityError(err)) throw err;
        if (attempt < maxAttempts - 1) {
          const delayMs = 900 * (attempt + 1) + Math.floor(Math.random() * 250);
          await sleep(delayMs);
        }
      }
    }
  }

  throw lastErr;
}

async function resolveCityCoordinates(
  cityName: string,
  country: string
): Promise<{ lat: number; lon: number } | null> {
  try {
    const url = new URL("https://geocoding-api.open-meteo.com/v1/search");
    url.searchParams.set("name", country ? `${cityName} ${country}` : cityName);
    url.searchParams.set("count", "1");
    url.searchParams.set("language", "en");
    url.searchParams.set("format", "json");
    const resp = await fetch(url.toString(), { signal: AbortSignal.timeout(5000) });
    if (!resp.ok) return null;
    const data = (await resp.json()) as { results?: Array<{ latitude: number; longitude: number }> };
    const first = data.results?.[0];
    return first ? { lat: first.latitude, lon: first.longitude } : null;
  } catch {
    return null;
  }
}

async function fetchLiveCareAndSheltersFromOsm(lat: number, lon: number) {
  const query = `
    [out:json][timeout:10];
    (
      node["amenity"~"^(hospital|clinic|pharmacy|library|community_centre)$"](around:10000,${lat.toFixed(5)},${lon.toFixed(5)});
      way["amenity"~"^(hospital|clinic|pharmacy|library|community_centre)$"](around:10000,${lat.toFixed(5)},${lon.toFixed(5)});
    );
    out center 45;
  `;

  try {
    const resp = await fetch("https://overpass-api.de/api/interpreter", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
      body: new URLSearchParams({ data: query }).toString(),
      signal: AbortSignal.timeout(8000),
    });
    if (!resp.ok) return { hospitals: [], pharmacies: [], shelters: [] };

    const json = (await resp.json()) as {
      elements?: Array<{
        lat?: number;
        lon?: number;
        center?: { lat: number; lon: number };
        tags?: Record<string, string | undefined>;
      }>;
    };

    const hospitals: Array<{ name: string; address: string; phone?: string; osmUrl: string }> = [];
    const pharmacies: Array<{ name: string; address: string; hours?: string; osmUrl: string }> = [];
    const shelters: Array<{ name: string; kind: string; address: string; osmUrl: string }> = [];
    const seen = new Set<string>();

    for (const el of json.elements ?? []) {
      const tags = el.tags ?? {};
      const name = tags.name?.trim();
      if (!name || seen.has(name.toLowerCase())) continue;
      const elLat = el.lat ?? el.center?.lat;
      const elLon = el.lon ?? el.center?.lon;
      if (typeof elLat !== "number" || typeof elLon !== "number") continue;
      seen.add(name.toLowerCase());

      const address =
        [tags["addr:housenumber"], tags["addr:street"], tags["addr:suburb"] || tags["addr:city"]]
          .filter(Boolean)
          .join(" ") || "Listed on OpenStreetMap";
      const osmUrl = `https://www.openstreetmap.org/?mlat=${elLat.toFixed(5)}&mlon=${elLon.toFixed(5)}#map=16/${elLat.toFixed(5)}/${elLon.toFixed(5)}`;

      if (tags.amenity === "hospital" || tags.amenity === "clinic") {
        if (hospitals.length < 6) {
          hospitals.push({ name, address, phone: tags.phone || tags["contact:phone"], osmUrl });
        }
      } else if (tags.amenity === "pharmacy") {
        if (pharmacies.length < 6) {
          pharmacies.push({ name, address, hours: tags.opening_hours, osmUrl });
        }
      } else if (tags.amenity === "library" || tags.amenity === "community_centre") {
        if (shelters.length < 6) {
          shelters.push({
            name,
            kind: tags.amenity === "library" ? "Public Library" : "Community Center",
            address,
            osmUrl,
          });
        }
      }
    }

    return { hospitals, pharmacies, shelters };
  } catch {
    return { hospitals: [], pharmacies: [], shelters: [] };
  }
}

function formatOverpassCategory(tags: Record<string, string | undefined>): MedicalFacility["category"] {
  if (tags.amenity === "pharmacy") return "Pharmacy";
  if (tags.amenity === "hospital") return "Hospital";
  if (tags.healthcare === "urgent_care" || tags.emergency === "yes") return "Urgent Care";
  return "Clinic";
}

function formatGeminiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  const readable = extractReadableErrorMessage(raw);
  if (raw.includes("GEMINI_API_KEY is not configured") || raw.includes("No AI provider configured")) {
    return { status: 500, message: raw };
  }
  if (raw.includes("403") || raw.includes("PERMISSION_DENIED") || raw.includes("API_KEY_INVALID")) {
    return {
      status: 403,
      message: "Gemini API key was rejected. Please verify your Cloudflare secret GEMINI_API_KEY.",
    };
  }
  if (raw.includes("429") || raw.includes("RESOURCE_EXHAUSTED")) {
    return {
      status: 429,
      message: "Gemini API rate limit reached. Wait a moment and try again.",
    };
  }
  if (raw.includes("503") || raw.includes("UNAVAILABLE")) {
    return {
      status: 503,
      message: "Gemini service is experiencing temporary high demand. Please wait a moment and try again.",
    };
  }
  if (raw.includes("404") || raw.includes("NOT_FOUND")) {
    return { status: 404, message: "Requested Gemini model could not be found." };
  }
  return { status: 502, message: `Assistant request failed: ${readable}` };
}

export async function handleApiRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method.toUpperCase();

  if (method === "OPTIONS") {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }

  if (path === "/api/health" && method === "GET") {
    const geminiConfigured = Boolean(resolveGeminiApiKey(env));
    const workersAiBound = Boolean(env.AI);
    return jsonResponse({
      ok: true,
      runtime: "cloudflare",
      aiConfigured: geminiConfigured || workersAiBound,
      geminiConfigured,
      workersAiBound,
      timestamp: new Date().toISOString(),
    });
  }

  if (path === "/api/location/search" && method === "GET") {
    const query = (url.searchParams.get("q") ?? "").trim();
    if (query.length < 2 || query.length > 100) {
      return jsonResponse({ error: "Please enter at least 2 characters for a city or region." }, 400);
    }

    try {
      const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
      geoUrl.searchParams.set("name", query);
      geoUrl.searchParams.set("count", "6");
      geoUrl.searchParams.set("language", "en");
      geoUrl.searchParams.set("format", "json");

      const upstream = await fetch(geoUrl.toString(), { signal: AbortSignal.timeout(6000) });
      if (!upstream.ok) return jsonResponse({ error: "Location search service unavailable." }, 502);

      const data = (await upstream.json()) as {
        results?: Array<{
          id: number;
          name: string;
          admin1?: string;
          country?: string;
          latitude: number;
          longitude: number;
          timezone?: string;
          population?: number;
        }>;
      };

      const locations: GeoLocation[] = (data.results ?? []).map((item) => ({
        id: String(item.id),
        name: item.name,
        admin1: item.admin1,
        country: item.country ?? "",
        latitude: item.latitude,
        longitude: item.longitude,
        timezone: item.timezone,
        population: item.population,
      }));

      return jsonResponse({ locations });
    } catch (error) {
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to search locations." },
        502
      );
    }
  }

  if (path === "/api/location/reverse" && method === "GET") {
    const coords = parseCoordinates(url.searchParams.get("lat"), url.searchParams.get("lon"));
    if (!coords) return jsonResponse({ error: "Valid latitude and longitude are required." }, 400);

    try {
      const nomUrl = new URL("https://nominatim.openstreetmap.org/reverse");
      nomUrl.searchParams.set("format", "jsonv2");
      nomUrl.searchParams.set("lat", coords.lat.toFixed(5));
      nomUrl.searchParams.set("lon", coords.lon.toFixed(5));
      nomUrl.searchParams.set("zoom", "10");

      const upstream = await fetch(nomUrl.toString(), {
        headers: { "User-Agent": "ClearAir-Winter-Assistant/1.0" },
        signal: AbortSignal.timeout(5000),
      });

      if (!upstream.ok) {
        return jsonResponse({
          location: {
            id: `${coords.lat.toFixed(3)},${coords.lon.toFixed(3)}`,
            name: `Coordinates (${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)})`,
            country: "",
            latitude: coords.lat,
            longitude: coords.lon,
          },
        });
      }

      const data = (await upstream.json()) as {
        address?: {
          city?: string;
          town?: string;
          village?: string;
          county?: string;
          state?: string;
          country?: string;
        };
      };

      const addr = data.address ?? {};
      const city = addr.city || addr.town || addr.village || addr.county || "Current Location";

      return jsonResponse({
        location: {
          id: `${coords.lat.toFixed(3)},${coords.lon.toFixed(3)}`,
          name: city,
          admin1: addr.state,
          country: addr.country ?? "",
          latitude: coords.lat,
          longitude: coords.lon,
        } satisfies GeoLocation,
      });
    } catch {
      return jsonResponse({
        location: {
          id: `${coords.lat.toFixed(3)},${coords.lon.toFixed(3)}`,
          name: `Location (${coords.lat.toFixed(2)}, ${coords.lon.toFixed(2)})`,
          country: "",
          latitude: coords.lat,
          longitude: coords.lon,
        },
      });
    }
  }

  if (path === "/api/air-quality" && method === "GET") {
    const coords = parseCoordinates(url.searchParams.get("lat"), url.searchParams.get("lon"));
    if (!coords) return jsonResponse({ error: "Valid lat and lon query parameters are required." }, 400);

    const name = url.searchParams.get("name")?.trim() || "Selected City";
    const admin1 = url.searchParams.get("admin1")?.trim() || undefined;
    const country = url.searchParams.get("country")?.trim() || "";

    try {
      const aqUrl = new URL("https://air-quality-api.open-meteo.com/v1/air-quality");
      aqUrl.searchParams.set("latitude", coords.lat.toFixed(4));
      aqUrl.searchParams.set("longitude", coords.lon.toFixed(4));
      aqUrl.searchParams.set(
        "current",
        "us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,sulphur_dioxide,ozone,aerosol_optical_depth"
      );
      aqUrl.searchParams.set("hourly", "us_aqi,pm2_5,pm10,nitrogen_dioxide,ozone");
      aqUrl.searchParams.set("forecast_days", "5");
      aqUrl.searchParams.set("timezone", "auto");

      const weatherUrl = new URL("https://api.open-meteo.com/v1/forecast");
      weatherUrl.searchParams.set("latitude", coords.lat.toFixed(4));
      weatherUrl.searchParams.set("longitude", coords.lon.toFixed(4));
      weatherUrl.searchParams.set(
        "current",
        "temperature_2m,relative_humidity_2m,wind_speed_10m,surface_pressure"
      );
      weatherUrl.searchParams.set("timezone", "auto");

      const [aqResp, weatherResp] = await Promise.all([
        fetch(aqUrl.toString(), { signal: AbortSignal.timeout(8000) }),
        fetch(weatherUrl.toString(), { signal: AbortSignal.timeout(8000) }),
      ]);

      if (!aqResp.ok) return jsonResponse({ error: "Upstream air quality telemetry unavailable." }, 502);

      const aqJson = (await aqResp.json()) as {
        timezone?: string;
        current?: Record<string, number>;
        hourly?: {
          time: string[];
          us_aqi: Array<number | null>;
          pm2_5: Array<number | null>;
          pm10: Array<number | null>;
          nitrogen_dioxide: Array<number | null>;
          ozone: Array<number | null>;
        };
      };

      const weatherJson = weatherResp.ok
        ? ((await weatherResp.json()) as { current?: Record<string, number> })
        : { current: {} };

      const cur = aqJson.current ?? {};
      const wCur = weatherJson.current ?? {};

      const usAqi = Number(cur.us_aqi ?? 0);
      const pm25 = Number(cur.pm2_5 ?? 0);
      const no2 = Number(cur.nitrogen_dioxide ?? 0);
      const tempC = Number(wCur.temperature_2m ?? 6);
      const windKmh = Number(wCur.wind_speed_10m ?? 10);
      const pressureHpa = Number(wCur.surface_pressure ?? 1015);

      const hourlyRaw = aqJson.hourly;
      const hourly: HourlyAirPoint[] = [];
      if (hourlyRaw?.time) {
        const nowMs = Date.now() - 60 * 60 * 1000;
        for (let i = 0; i < hourlyRaw.time.length; i++) {
          const t = hourlyRaw.time[i];
          const tMs = new Date(t).getTime();
          if (!Number.isNaN(tMs) && tMs < nowMs) continue;
          hourly.push({
            time: t,
            usAqi: Number(hourlyRaw.us_aqi?.[i] ?? usAqi),
            pm25: Number(hourlyRaw.pm2_5?.[i] ?? pm25),
            pm10: Number(hourlyRaw.pm10?.[i] ?? 0),
            no2: Number(hourlyRaw.nitrogen_dioxide?.[i] ?? no2),
            ozone: Number(hourlyRaw.ozone?.[i] ?? 0),
          });
          if (hourly.length >= 24) break;
        }
      }

      const dailyBuckets = new Map<string, { aqis: number[]; pms: number[] }>();
      if (hourlyRaw?.time) {
        for (let i = 0; i < hourlyRaw.time.length; i++) {
          const dayKey = hourlyRaw.time[i].slice(0, 10);
          const aqiVal = Number(hourlyRaw.us_aqi?.[i] ?? usAqi);
          const pmVal = Number(hourlyRaw.pm2_5?.[i] ?? pm25);
          const bucket = dailyBuckets.get(dayKey) ?? { aqis: [], pms: [] };
          bucket.aqis.push(aqiVal);
          bucket.pms.push(pmVal);
          dailyBuckets.set(dayKey, bucket);
        }
      }

      const dailyForecast: DailyForecastPoint[] = Array.from(dailyBuckets.entries())
        .slice(0, 5)
        .map(([date, bucket], idx) => {
          const avgAqi = Math.round(bucket.aqis.reduce((s, v) => s + v, 0) / Math.max(1, bucket.aqis.length));
          const maxAqi = Math.round(Math.max(...bucket.aqis));
          const avgPm25 =
            Math.round((bucket.pms.reduce((s, v) => s + v, 0) / Math.max(1, bucket.pms.length)) * 10) / 10;
          const maxPm25 = Math.round(Math.max(...bucket.pms) * 10) / 10;
          const d = new Date(`${date}T12:00:00`);
          const label =
            idx === 0
              ? "Today"
              : Number.isNaN(d.getTime())
              ? date
              : d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
          return { date, label, avgAqi, maxAqi, avgPm25, maxPm25 };
        });

      const category = classifyAqi(usAqi);
      const inversion = computeInversionRisk(tempC, windKmh, pressureHpa, pm25);
      const cleanestWindow = findCleanestWindow(hourly);
      const alerts = buildAlerts(usAqi, pm25, no2, inversion, cleanestWindow);

      const report: AirQualityReport = {
        location: {
          id: `${coords.lat.toFixed(3)},${coords.lon.toFixed(3)}`,
          name,
          admin1,
          country,
          latitude: coords.lat,
          longitude: coords.lon,
          timezone: aqJson.timezone,
        },
        fetchedAt: new Date().toISOString(),
        current: {
          usAqi,
          europeanAqi: Number(cur.european_aqi ?? 0),
          pm25,
          pm10: Number(cur.pm10 ?? 0),
          no2,
          so2: Number(cur.sulphur_dioxide ?? 0),
          co: Number(cur.carbon_monoxide ?? 0),
          ozone: Number(cur.ozone ?? 0),
          aerosolOpticalDepth: Number(cur.aerosol_optical_depth ?? 0),
          temperatureC: tempC,
          humidityPercent: Number(wCur.relative_humidity_2m ?? 60),
          windSpeedKmh: windKmh,
          surfacePressureHpa: pressureHpa,
        },
        category,
        inversion,
        cleanestWindow,
        hourly,
        dailyForecast,
        alerts,
      };

      return jsonResponse(report);
    } catch (error) {
      return jsonResponse(
        { error: error instanceof Error ? error.message : "Failed to load air quality data." },
        502
      );
    }
  }

  if (path === "/api/medical/nearby" && method === "GET") {
    const coords = parseCoordinates(url.searchParams.get("lat"), url.searchParams.get("lon"));
    if (!coords) return jsonResponse({ error: "Valid lat and lon are required." }, 400);

    const cacheKey = `${coords.lat.toFixed(2)},${coords.lon.toFixed(2)}`;
    const cached = medicalCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return jsonResponse({ facilities: cached.facilities });
    }

    const overpassQuery = `
      [out:json][timeout:10];
      (
        node["amenity"~"^(hospital|clinic|pharmacy|doctors)$"](around:7000,${coords.lat.toFixed(5)},${coords.lon.toFixed(5)});
        way["amenity"~"^(hospital|clinic|pharmacy|doctors)$"](around:7000,${coords.lat.toFixed(5)},${coords.lon.toFixed(5)});
      );
      out center 40;
    `;

    try {
      const upstream = await fetch("https://overpass-api.de/api/interpreter", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8" },
        body: new URLSearchParams({ data: overpassQuery }).toString(),
        signal: AbortSignal.timeout(9000),
      });

      if (!upstream.ok) {
        return jsonResponse(
          {
            error:
              "Nearby medical directory temporarily busy. Use Live Web Search below for instant local facilities.",
          },
          502
        );
      }

      const json = (await upstream.json()) as {
        elements?: Array<{
          type: string;
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string | undefined>;
        }>;
      };

      const seen = new Set<string>();
      const facilities: MedicalFacility[] = [];

      for (const el of json.elements ?? []) {
        const tags = el.tags ?? {};
        const name = tags.name?.trim();
        if (!name) continue;
        const lat = el.lat ?? el.center?.lat;
        const lon = el.lon ?? el.center?.lon;
        if (typeof lat !== "number" || typeof lon !== "number") continue;

        const dedupKey = `${name.toLowerCase()}-${formatOverpassCategory(tags)}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);

        const addrParts = [
          tags["addr:housenumber"],
          tags["addr:street"],
          tags["addr:suburb"] || tags["addr:city"],
        ].filter(Boolean);

        facilities.push({
          id: `${el.type}-${el.id}`,
          name,
          category: formatOverpassCategory(tags),
          address: addrParts.length > 0 ? addrParts.join(" ") : "Address listed on map",
          phone: tags.phone || tags["contact:phone"],
          openingHours: tags.opening_hours,
          emergency: tags.emergency === "yes" || tags.amenity === "hospital",
          lat,
          lon,
          distanceKm: haversineKm(coords.lat, coords.lon, lat, lon),
          osmUrl: `https://www.openstreetmap.org/?mlat=${lat.toFixed(5)}&mlon=${lon.toFixed(5)}#map=16/${lat.toFixed(5)}/${lon.toFixed(5)}`,
        });
      }

      facilities.sort((a, b) => a.distanceKm - b.distanceKm);
      const top = facilities.slice(0, 18);
      medicalCache.set(cacheKey, { expiresAt: Date.now() + 10 * 60 * 1000, facilities: top });
      return jsonResponse({ facilities: top });
    } catch {
      return jsonResponse(
        {
          error: "Could not reach OpenStreetMap medical directory right now. Try Live Local Care Search below.",
        },
        502
      );
    }
  }

  if (path === "/api/medical/search-grounding" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    const cityName = typeof body.cityName === "string" ? body.cityName.trim() : "";
    const country = typeof body.country === "string" ? body.country.trim() : "";
    const focus =
      typeof body.focus === "string" && body.focus.trim()
        ? body.focus.trim()
        : "respiratory clinics, 24-hour pharmacies, and municipal clean-air shelters";
    const coordsInput = parseCoordinates(body.latitude, body.longitude);

    if (!cityName || cityName.length > 120) {
      return jsonResponse({ error: "A valid city name is required." }, 400);
    }

    const cacheKey = `${cityName.toLowerCase()}|${country.toLowerCase()}|${focus.toLowerCase()}`;
    const cached = careSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return jsonResponse(cached.payload);
    }

    try {
      const hasGemini = Boolean(resolveGeminiApiKey(env));
      const locationLabel = country ? `${cityName}, ${country}` : cityName;
      const basePrompt = `Find current, practical medical and community clean-air resources in ${locationLabel} focusing on: ${focus}. Include:
1. Key emergency respiratory / pulmonology hospitals or urgent care options.
2. 24-hour or major pharmacies for inhalers, nebulizers, and N95/FFP2 masks.
3. Public indoor clean-air refuges (libraries, community centers) and local air quality guidance.
Keep it concise, structured with clear bullet headings, and factual without inventing unverified phone numbers.`;

      let summaryText = "";
      const sources: GroundingSource[] = [];
      const seenUris = new Set<string>();

      let usedSearchGrounding = false;
      if (hasGemini && Date.now() >= searchGroundingCooldownUntil) {
        try {
          const ai = getGeminiClient(env);
          const response = await generateWithResilience(ai, {
            contents: basePrompt,
            useSearchGrounding: true,
          });
          usedSearchGrounding = true;
          summaryText = response.text ?? "";
          const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
          for (const chunk of chunks) {
            const uri = chunk.web?.uri;
            const title = chunk.web?.title;
            if (uri && (uri.startsWith("https://") || uri.startsWith("http://")) && !seenUris.has(uri)) {
              seenUris.add(uri);
              sources.push({ title: title || uri, uri });
            }
          }
        } catch (err) {
          if (!isTransientCapacityError(err)) throw err;
        }
      }

      if (!usedSearchGrounding) {
        const coords = coordsInput ?? (await resolveCityCoordinates(cityName, country));
        const osmData = coords
          ? await fetchLiveCareAndSheltersFromOsm(coords.lat, coords.lon)
          : { hospitals: [], pharmacies: [], shelters: [] };

        for (const h of osmData.hospitals.slice(0, 3)) {
          if (!seenUris.has(h.osmUrl)) {
            seenUris.add(h.osmUrl);
            sources.push({ title: `${h.name} (Hospital/Clinic Map)`, uri: h.osmUrl });
          }
        }
        for (const p of osmData.pharmacies.slice(0, 3)) {
          if (!seenUris.has(p.osmUrl)) {
            seenUris.add(p.osmUrl);
            sources.push({ title: `${p.name} (Pharmacy Map)`, uri: p.osmUrl });
          }
        }
        for (const s of osmData.shelters.slice(0, 2)) {
          if (!seenUris.has(s.osmUrl)) {
            seenUris.add(s.osmUrl);
            sources.push({ title: `${s.name} (${s.kind} Map)`, uri: s.osmUrl });
          }
        }

        const osmContext = [
          osmData.hospitals.length > 0
            ? `Mapped Hospitals/Clinics near ${locationLabel}:\n${osmData.hospitals
                .map((h) => `- ${h.name} (${h.address}${h.phone ? `, Tel: ${h.phone}` : ""})`)
                .join("\n")}`
            : "",
          osmData.pharmacies.length > 0
            ? `Mapped Pharmacies near ${locationLabel}:\n${osmData.pharmacies
                .map((p) => `- ${p.name} (${p.address}${p.hours ? `, Hours: ${p.hours}` : ""})`)
                .join("\n")}`
            : "",
          osmData.shelters.length > 0
            ? `Mapped Public Libraries & Community Centers (indoor clean-air refuges):\n${osmData.shelters
                .map((s) => `- ${s.name} (${s.kind}, ${s.address})`)
                .join("\n")}`
            : "",
        ]
          .filter(Boolean)
          .join("\n\n");

        const sysPrompt =
          "Synthesize the provided live OpenStreetMap facility records and known civic emergency respiratory infrastructure for the requested city. Be concise, accurate, and clearly note what families should request (e.g., spacer/nebulizer refills, N95/FFP2 masks, filtered indoor public libraries).";
        const fullPrompt = `${basePrompt}\n\nLIVE OPENSTREETMAP LOCAL DIRECTORY DATA FOR ${locationLabel}:\n${
          osmContext ||
          "No Overpass records returned; provide well-known major public hospitals, emergency respiratory numbers, and guidance for finding 24-hour pharmacies and municipal libraries/shelters in this city without inventing fake street addresses or phone numbers."
        }`;

        if (hasGemini) {
          try {
            const ai = getGeminiClient(env);
            const fallbackResponse = await generateWithResilience(ai, {
              contents: fullPrompt,
              systemInstruction: sysPrompt,
              useSearchGrounding: false,
            });
            summaryText = fallbackResponse.text ?? "";
          } catch (err) {
            if (env.AI && isTransientCapacityError(err)) {
              summaryText = await runWorkersAiText(env.AI, sysPrompt, fullPrompt, false);
            } else {
              throw err;
            }
          }
        } else if (env.AI) {
          summaryText = await runWorkersAiText(env.AI, sysPrompt, fullPrompt, false);
        } else {
          summaryText = osmContext
            ? `Live OpenStreetMap Directory for ${locationLabel}:\n\n${osmContext}`
            : "No AI binding or GEMINI_API_KEY configured for web summary.";
        }
      }

      const payload = {
        summaryMarkdown: summaryText || "No results returned.",
        sources: sources.slice(0, 8),
        queriedAt: new Date().toISOString(),
      };
      careSearchCache.set(cacheKey, { expiresAt: Date.now() + 15 * 60 * 1000, payload });
      return jsonResponse(payload);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return jsonResponse({ error: formatted.message }, formatted.status);
    }
  }

  if (path === "/api/assistant/routine" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    const airReport = body.airReport as AirQualityReport | undefined;
    const profile = body.profile as HouseholdProfile | undefined;
    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().slice(0, 40)
        : "English";

    if (!airReport?.location?.name || !airReport?.current || !profile) {
      return jsonResponse(
        { error: "Live air quality telemetry and household profile are required." },
        400
      );
    }

    const cacheKey = JSON.stringify({
      loc: `${airReport.location.latitude.toFixed(2)},${airReport.location.longitude.toFixed(2)}`,
      aqiBucket: Math.round(airReport.current.usAqi / 10) * 10,
      pmBucket: Math.round(airReport.current.pm25 / 5) * 5,
      inv: airReport.inversion.riskLevel,
      language,
      profile,
    });

    const cached = routineCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return jsonResponse(cached.data);
    }

    try {
      let pending = routineInFlight.get(cacheKey);
      if (!pending) {
        pending = (async () => {
          const hasGemini = Boolean(resolveGeminiApiKey(env));
          const prompt = `You are ClearAir, an environmental health and urban air quality specialist helping families and communities navigate severe winter smog.

LIVE LOCATION & TELEMETRY:
- City: ${airReport.location.name}${airReport.location.admin1 ? `, ${airReport.location.admin1}` : ""}, ${airReport.location.country}
- US AQI: ${Math.round(airReport.current.usAqi)} (${airReport.category.label})
- PM2.5: ${airReport.current.pm25.toFixed(1)} µg/m³ (WHO 24h guideline: 15 µg/m³)
- PM10: ${airReport.current.pm10.toFixed(1)} µg/m³
- NO2: ${airReport.current.no2.toFixed(1)} µg/m³ | SO2: ${airReport.current.so2.toFixed(1)} µg/m³ | CO: ${airReport.current.co.toFixed(0)} µg/m³
- Weather: ${airReport.current.temperatureC.toFixed(1)}°C, ${airReport.current.humidityPercent}% humidity, Wind ${airReport.current.windSpeedKmh.toFixed(1)} km/h, Pressure ${Math.round(airReport.current.surfacePressureHpa)} hPa
- Thermal Inversion Risk: ${airReport.inversion.riskLevel} (${airReport.inversion.explanation})
- Cleanest 3h Outdoor Window (next 24h): ${airReport.cleanestWindow.label} (avg US AQI ${airReport.cleanestWindow.avgAqi}, PM2.5 ${airReport.cleanestWindow.avgPm25} µg/m³)

HOUSEHOLD & LIFESTYLE PROFILE:
- Vulnerable / Sensitive Members: ${profile.sensitiveGroups.length > 0 ? profile.sensitiveGroups.join(", ") : "General adult household"}
- Heating System: ${profile.heatingSystem}
- Cooking Fuel: ${profile.cookingFuel}
- Indoor Filtration: ${profile.filtrationSetup}
- Primary Commute: ${profile.commuteMode}
- Home Envelope: ${profile.homeDraftiness}
- Community Role: ${profile.communityRole}
- Specific Notes: ${profile.customNotes || "None"}

Generate a realistic, scientifically accurate, location-aware daily plan. Clearly explain the direct health and emission impact of each choice in plain, empowering language. Write all descriptive text fields in ${language}.`;

          const sysInstruction = `Provide practical, evidence-based winter smog mitigation guidance tailored to the user's exact air telemetry and home/commute setup. Respond in ${language} for all narrative strings. Avoid generic clichés; quantify personal exposure and neighborhood emission impacts conservatively and transparently.`;

          const workersAiJsonPrompt = `${prompt}

Return a valid JSON object with exact keys:
{
  "summary": "2-3 sentence summary",
  "dailyRoutine": [{"timeWindow":"07:00 - 09:00","title":"...","action":"...","emissionChoice":"...","exposureReduction":"...","priority":"Essential|Recommended|Optional"}],
  "indoorHacks": [{"title":"...","costTier":"Zero Cost|Low Cost ($15–$40)|Equipment Upgrade","steps":"...","impactExplanation":"...","cadence":"..."}],
  "sustainableAlternatives": [{"currentHabit":"...","alternative":"...","personalBenefit":"...","communityImpact":"...","quantifiedMetric":"..."}],
  "impactExplainer": {"personalExposureDropPercent":45,"avoidedPm25GramsPerWeek":8,"avoidedCo2KgPerWeek":12,"atmosphericMechanism":"...","communityScaleNote":"..."}
}`;

          let parsed: Record<string, unknown>;
          const runViaWorkersAi = async () => {
            if (!env.AI) throw new Error("Workers AI binding unavailable.");
            const raw = await runWorkersAiText(env.AI, sysInstruction, workersAiJsonPrompt, true);
            const obj = extractJsonObject(raw);
            if (!obj || typeof obj.summary !== "string" || !obj.summary.trim()) {
              throw new Error("Workers AI returned an incomplete daily routine. Please try again.");
            }
            return obj;
          };

          if (hasGemini) {
            try {
              const ai = getGeminiClient(env);
              const response = await generateWithResilience(ai, {
                contents: prompt,
                systemInstruction: sysInstruction,
                responseMimeType: "application/json",
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    summary: { type: Type.STRING },
                    dailyRoutine: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          timeWindow: { type: Type.STRING },
                          title: { type: Type.STRING },
                          action: { type: Type.STRING },
                          emissionChoice: { type: Type.STRING },
                          exposureReduction: { type: Type.STRING },
                          priority: { type: Type.STRING },
                        },
                        required: [
                          "timeWindow",
                          "title",
                          "action",
                          "emissionChoice",
                          "exposureReduction",
                          "priority",
                        ],
                      },
                    },
                    indoorHacks: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          title: { type: Type.STRING },
                          costTier: { type: Type.STRING },
                          steps: { type: Type.STRING },
                          impactExplanation: { type: Type.STRING },
                          cadence: { type: Type.STRING },
                        },
                        required: ["title", "costTier", "steps", "impactExplanation", "cadence"],
                      },
                    },
                    sustainableAlternatives: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          currentHabit: { type: Type.STRING },
                          alternative: { type: Type.STRING },
                          personalBenefit: { type: Type.STRING },
                          communityImpact: { type: Type.STRING },
                          quantifiedMetric: { type: Type.STRING },
                        },
                        required: [
                          "currentHabit",
                          "alternative",
                          "personalBenefit",
                          "communityImpact",
                          "quantifiedMetric",
                        ],
                      },
                    },
                    impactExplainer: {
                      type: Type.OBJECT,
                      properties: {
                        personalExposureDropPercent: { type: Type.NUMBER },
                        avoidedPm25GramsPerWeek: { type: Type.NUMBER },
                        avoidedCo2KgPerWeek: { type: Type.NUMBER },
                        atmosphericMechanism: { type: Type.STRING },
                        communityScaleNote: { type: Type.STRING },
                      },
                      required: [
                        "personalExposureDropPercent",
                        "avoidedPm25GramsPerWeek",
                        "avoidedCo2KgPerWeek",
                        "atmosphericMechanism",
                        "communityScaleNote",
                      ],
                    },
                  },
                  required: [
                    "summary",
                    "dailyRoutine",
                    "indoorHacks",
                    "sustainableAlternatives",
                    "impactExplainer",
                  ],
                },
              });
              const rawText = (response.text ?? "").trim();
              if (!rawText) {
                throw new Error("AI model returned an empty response. Please try again.");
              }
              parsed = JSON.parse(rawText) as Record<string, unknown>;
              if (!parsed || typeof parsed.summary !== "string" || !parsed.summary.trim()) {
                throw new Error("AI model returned an incomplete daily routine. Please try again.");
              }
            } catch (err) {
              if (env.AI && isTransientCapacityError(err)) {
                parsed = await runViaWorkersAi();
              } else {
                throw err;
              }
            }
          } else if (env.AI) {
            parsed = await runViaWorkersAi();
          } else {
            throw getGeminiClient(env);
          }

          const payload = {
            generatedAt: new Date().toISOString(),
            ...parsed,
          };
          routineCache.set(cacheKey, { expiresAt: Date.now() + 30 * 60 * 1000, data: payload });
          return payload;
        })();

        routineInFlight.set(cacheKey, pending);
      }

      const result = await pending;
      routineInFlight.delete(cacheKey);
      return jsonResponse(result);
    } catch (err) {
      routineInFlight.delete(cacheKey);
      const formatted = formatGeminiError(err);
      return jsonResponse({ error: formatted.message }, formatted.status);
    }
  }

  if (path === "/api/assistant/chat" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    const question = typeof body.question === "string" ? body.question.trim() : "";
    const airReport = body.airReport as AirQualityReport | undefined;
    const profile = body.profile as HouseholdProfile | undefined;
    const useSearchGrounding = Boolean(body.useSearchGrounding);
    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().slice(0, 40)
        : "English";
    const history: unknown[] = Array.isArray(body.history) ? body.history : [];

    if (!question || question.length > 1500) {
      return jsonResponse({ error: "Please enter a question under 1500 characters." }, 400);
    }

    try {
      const hasGemini = Boolean(resolveGeminiApiKey(env));
      const contextBlock = airReport
        ? `Current Location: ${airReport.location.name}, ${airReport.location.country}
Live Air Quality: US AQI ${Math.round(airReport.current.usAqi)} (${airReport.category.label}), PM2.5 ${airReport.current.pm25.toFixed(1)} µg/m³, PM10 ${airReport.current.pm10.toFixed(1)} µg/m³, NO2 ${airReport.current.no2.toFixed(1)} µg/m³, Temp ${airReport.current.temperatureC.toFixed(1)}°C, Wind ${airReport.current.windSpeedKmh.toFixed(1)} km/h, Inversion Risk ${airReport.inversion.riskLevel}.
Cleanest 3h Window: ${airReport.cleanestWindow.label} (avg AQI ${airReport.cleanestWindow.avgAqi}).`
        : "No location selected yet.";

      const profileBlock = profile
        ? `Household: Sensitive groups [${profile.sensitiveGroups.join(", ") || "None"}], Heating: ${profile.heatingSystem}, Cooking: ${profile.cookingFuel}, Filtration: ${profile.filtrationSetup}, Commute: ${profile.commuteMode}, Role: ${profile.communityRole}.`
        : "";

      const recentHistory = history
        .slice(-6)
        .filter(
          (m): m is { role: string; text: string } =>
            typeof m === "object" &&
            m !== null &&
            typeof (m as { role?: unknown }).role === "string" &&
            typeof (m as { text?: unknown }).text === "string"
        )
        .map((m: { role: string; text: string }) => `${m.role === "user" ? "User" : "Advisor"}: ${m.text}`)
        .join("\n");

      const prompt = `${contextBlock}
${profileBlock}

${recentHistory ? `Conversation History:\n${recentHistory}\n\n` : ""}User Question: ${question}

Respond naturally in ${language}.`;

      const sysInstruction = `You are ClearAir, a practical, empathetic environmental health and community resilience specialist. Answer clearly in ${language} using the live local air quality readings and household setup. Explain the direct cause-and-effect impact of recommended actions. Include a brief medical disclaimer if symptoms like chest tightness, wheezing, or shortness of breath are mentioned.`;

      if (hasGemini) {
        const ai = getGeminiClient(env);
        let response;
        let searchFallbackUsed = false;
        try {
          response = await generateWithResilience(ai, {
            contents: prompt,
            systemInstruction: sysInstruction,
            useSearchGrounding,
          });
        } catch (err) {
          if (useSearchGrounding && isTransientCapacityError(err)) {
            searchFallbackUsed = true;
            try {
              response = await generateWithResilience(ai, {
                contents: prompt,
                systemInstruction: sysInstruction,
                useSearchGrounding: false,
              });
            } catch (innerErr) {
              if (env.AI && isTransientCapacityError(innerErr)) {
                const reply = await runWorkersAiText(env.AI, sysInstruction, prompt, false);
                return jsonResponse({ reply, sources: [] });
              }
              throw innerErr;
            }
          } else if (env.AI && isTransientCapacityError(err)) {
            const reply = await runWorkersAiText(env.AI, sysInstruction, prompt, false);
            return jsonResponse({ reply, sources: [] });
          } else {
            throw err;
          }
        }

        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
        const sources: GroundingSource[] = [];
        const seenUris = new Set<string>();
        for (const chunk of chunks) {
          const uri = chunk.web?.uri;
          const title = chunk.web?.title;
          if (uri && (uri.startsWith("https://") || uri.startsWith("http://")) && !seenUris.has(uri)) {
            seenUris.add(uri);
            sources.push({ title: title || uri, uri });
          }
        }

        const replyText = (response.text ?? "").trim();
        if (!replyText) {
          throw new Error("AI model returned an empty response. Please try again.");
        }
        return jsonResponse({
          reply: searchFallbackUsed
            ? `${replyText}\n\n(Answered using live Open-Meteo telemetry while web search quota resets.)`
            : replyText,
          sources: sources.slice(0, 6),
        });
      }

      if (env.AI) {
        const reply = await runWorkersAiText(env.AI, sysInstruction, prompt, false);
        return jsonResponse({ reply, sources: [] });
      }

      throw getGeminiClient(env);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return jsonResponse({ error: formatted.message }, formatted.status);
    }
  }

  if (path === "/api/assistant/photo-check" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    const imageBase64 = typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
    const mimeType = typeof body.mimeType === "string" ? body.mimeType.trim() : "";
    const question = typeof body.question === "string" ? body.question.trim().slice(0, 500) : "";
    const airReport = body.airReport as AirQualityReport | undefined;
    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().slice(0, 40)
        : "English";

    const allowedMimes = new Set(["image/jpeg", "image/png", "image/webp"]);
    if (!allowedMimes.has(mimeType)) {
      return jsonResponse({ error: "Please upload a JPEG, PNG, or WebP photo." }, 400);
    }
    if (!imageBase64 || imageBase64.length > 4_200_000) {
      return jsonResponse({ error: "Image payload is missing or exceeds the 3 MB limit." }, 400);
    }

    try {
      const hasGemini = Boolean(resolveGeminiApiKey(env));
      const contextLine = airReport
        ? `Current outdoor reading in ${airReport.location.name}: PM2.5 ${airReport.current.pm25.toFixed(1)} µg/m³, US AQI ${Math.round(airReport.current.usAqi)} (${airReport.category.label}).`
        : "";

      const prompt = `Inspect this household or street environment photo (could show windows, stove/kitchen exhaust, air purifier placement, mask fit, or outdoor haze) for winter smog and indoor air quality risks.
${contextLine}
${question ? `User question: ${question}` : "Identify air infiltration leaks, combustion smoke sources, filtration placement issues, or respirator fit gaps, and give practical low-cost fixes."}
Write summary, findings, recommendedFixes, and estimatedImpact in ${language}.`;

      const sysInstruction = `You are Smog Lens, an indoor air quality and respirator-fit inspector. Be honest about what is visible in the photo without inventing objects that are not shown. Keep fixes practical and respond in ${language}.`;
      const visionJsonPrompt = `${prompt}

Return ONLY valid JSON:
{"riskLevel":"High|Moderate|Low","summary":"...","findings":["..."],"recommendedFixes":["..."],"estimatedImpact":"..."}`;

      const runVisionViaWorkersAi = async () => {
        if (!env.AI) throw new Error("Workers AI binding unavailable.");
        const raw = await runWorkersAiVision(
          env.AI,
          sysInstruction,
          visionJsonPrompt,
          imageBase64,
          mimeType
        );
        const obj = extractJsonObject(raw);
        if (!obj || typeof obj.summary !== "string" || !obj.summary.trim()) {
          throw new Error("Workers AI returned an incomplete photo analysis. Please try again.");
        }
        return obj;
      };

      if (hasGemini) {
        try {
          const ai = getGeminiClient(env);
          const response = await generateWithResilience(ai, {
            contents: [
              {
                role: "user",
                parts: [
                  { inlineData: { data: imageBase64, mimeType } },
                  { text: prompt },
                ],
              },
            ],
            systemInstruction: sysInstruction,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                riskLevel: { type: Type.STRING, description: "Must be one of: High, Moderate, Low" },
                summary: { type: Type.STRING },
                findings: { type: Type.ARRAY, items: { type: Type.STRING } },
                recommendedFixes: { type: Type.ARRAY, items: { type: Type.STRING } },
                estimatedImpact: { type: Type.STRING },
              },
              required: ["riskLevel", "summary", "findings", "recommendedFixes", "estimatedImpact"],
            },
          });

          const rawText = (response.text ?? "").trim();
          if (!rawText) {
            throw new Error("AI model returned an empty photo analysis. Please try again.");
          }
          const parsed = JSON.parse(rawText) as Record<string, unknown>;
          if (!parsed || typeof parsed.summary !== "string" || !parsed.summary.trim()) {
            throw new Error("AI model returned an incomplete photo analysis. Please try again.");
          }
          return jsonResponse(parsed);
        } catch (err) {
          if (env.AI && isTransientCapacityError(err)) {
            return jsonResponse(await runVisionViaWorkersAi());
          }
          throw err;
        }
      }

      if (env.AI) {
        return jsonResponse(await runVisionViaWorkersAi());
      }

      throw getGeminiClient(env);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return jsonResponse({ error: formatted.message }, formatted.status);
    }
  }

  if (path === "/api/assistant/letter" && method === "POST") {
    let body: Record<string, unknown>;
    try {
      body = (await request.json()) as Record<string, unknown>;
    } catch {
      return jsonResponse({ error: "Invalid JSON body." }, 400);
    }

    const recipientType =
      typeof body.recipientType === "string" ? body.recipientType.trim().slice(0, 60) : "School Principal";
    const recipientName =
      typeof body.recipientName === "string" ? body.recipientName.trim().slice(0, 80) : "";
    const organization =
      typeof body.organization === "string" ? body.organization.trim().slice(0, 120) : "";
    const askSummary =
      typeof body.askSummary === "string" ? body.askSummary.trim().slice(0, 500) : "";
    const contextNotes =
      typeof body.contextNotes === "string" ? body.contextNotes.trim().slice(0, 600) : "";
    const airReport = body.airReport as AirQualityReport | undefined;
    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().slice(0, 40)
        : "English";

    if (!askSummary) {
      return jsonResponse({ error: "Please describe what clean-air action you are requesting." }, 400);
    }

    try {
      const hasGemini = Boolean(resolveGeminiApiKey(env));
      const airBlock = airReport
        ? `City: ${airReport.location.name}, ${airReport.location.country}; Current US AQI: ${Math.round(airReport.current.usAqi)} (${airReport.category.label}); PM2.5: ${airReport.current.pm25.toFixed(1)} µg/m³ (WHO 24h guideline: 15 µg/m³).`
        : "";

      const prompt = `Draft a constructive, polite, fact-based civic or community letter written in ${language}.
Recipient Role: ${recipientType}
${recipientName ? `Recipient Name: ${recipientName}` : ""}
${organization ? `Organization / School / Building: ${organization}` : ""}
${airBlock}
Primary Request: ${askSummary}
${contextNotes ? `Additional Context: ${contextNotes}` : ""}

Keep the tone collaborative, concise (under 250 words), grounded in public health evidence (WHO PM2.5 guideline 15 µg/m³ and classroom/workplace filtration benefits), and ready to copy and send.`;

      const sysInstruction = `Write clear, respectful civic advocacy letters in ${language} that cite real local AQI/PM2.5 data accurately and propose constructive solutions.`;
      const letterJsonPrompt = `${prompt}\n\nReturn ONLY valid JSON: {"subject":"...","body":"..."}`;

      const runLetterViaWorkersAi = async () => {
        if (!env.AI) throw new Error("Workers AI binding unavailable.");
        const raw = await runWorkersAiText(env.AI, sysInstruction, letterJsonPrompt, true);
        const obj = extractJsonObject(raw);
        if (!obj || typeof obj.body !== "string" || !obj.body.trim()) {
          throw new Error("Workers AI returned an incomplete letter draft. Please try again.");
        }
        return obj;
      };

      if (hasGemini) {
        try {
          const ai = getGeminiClient(env);
          const response = await generateWithResilience(ai, {
            contents: prompt,
            systemInstruction: sysInstruction,
            responseMimeType: "application/json",
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                subject: { type: Type.STRING },
                body: { type: Type.STRING },
              },
              required: ["subject", "body"],
            },
          });

          const rawText = (response.text ?? "").trim();
          if (!rawText) {
            throw new Error("AI model returned an empty letter draft. Please try again.");
          }
          const parsed = JSON.parse(rawText) as Record<string, unknown>;
          if (!parsed || typeof parsed.body !== "string" || !parsed.body.trim()) {
            throw new Error("AI model returned an incomplete letter draft. Please try again.");
          }
          return jsonResponse(parsed);
        } catch (err) {
          if (env.AI && isTransientCapacityError(err)) {
            return jsonResponse(await runLetterViaWorkersAi());
          }
          throw err;
        }
      }

      if (env.AI) {
        return jsonResponse(await runLetterViaWorkersAi());
      }

      throw getGeminiClient(env);
    } catch (err) {
      const formatted = formatGeminiError(err);
      return jsonResponse({ error: formatted.message }, formatted.status);
    }
  }

  return jsonResponse({ error: "API route not found." }, 404);
}
