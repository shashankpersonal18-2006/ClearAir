import { useState, useEffect, useRef } from "react";
import {
  Search,
  MapPin,
  RefreshCw,
  AlertTriangle,
  ShieldAlert,
  CheckCircle2,
  Info,
  Clock,
  Wind,
  Thermometer,
} from "lucide-react";
import type { AirQualityReport, GeoLocation, HourlyAirPoint } from "../types/air";
import { SafeImage } from "./SafeImage";

export const PRESET_CITIES: GeoLocation[] = [
  {
    id: "preset-slc",
    name: "Salt Lake City",
    admin1: "Utah",
    country: "United States",
    latitude: 40.7608,
    longitude: -111.891,
  },
  {
    id: "preset-delhi",
    name: "New Delhi",
    admin1: "Delhi",
    country: "India",
    latitude: 28.6139,
    longitude: 77.209,
  },
  {
    id: "preset-krakow",
    name: "Krakow",
    admin1: "Lesser Poland",
    country: "Poland",
    latitude: 50.0647,
    longitude: 19.945,
  },
  {
    id: "preset-lahore",
    name: "Lahore",
    admin1: "Punjab",
    country: "Pakistan",
    latitude: 31.5204,
    longitude: 74.3587,
  },
];

interface LocationTelemetryHeroProps {
  selectedLocation: GeoLocation;
  airReport: AirQualityReport | null;
  loading: boolean;
  error: string | null;
  onSelectLocation: (loc: GeoLocation) => void;
  onRefresh: () => void;
  onUseCurrentLocation: () => void;
  geolocating: boolean;
}

function getToneClasses(tone: AirQualityReport["category"]["tone"]) {
  switch (tone) {
    case "emerald":
      return {
        text: "text-emerald-700",
        surface: "bg-emerald-50 border-emerald-200",
        glyph: "●",
      };
    case "amber":
      return {
        text: "text-amber-700",
        surface: "bg-amber-50 border-amber-200",
        glyph: "▲",
      };
    case "orange":
      return {
        text: "text-orange-700",
        surface: "bg-orange-50 border-orange-200",
        glyph: "▲",
      };
    case "rose":
      return {
        text: "text-rose-700",
        surface: "bg-rose-50 border-rose-200",
        glyph: "✖",
      };
    case "purple":
      return {
        text: "text-purple-800",
        surface: "bg-purple-50 border-purple-200",
        glyph: "✖",
      };
  }
}

function HourlyTrajectoryChart({
  hourly,
  cleanestStartIso,
  cleanestEndIso,
}: {
  hourly: HourlyAirPoint[];
  cleanestStartIso: string;
  cleanestEndIso: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const data = hourly.slice(0, 24);
  if (data.length === 0) return null;

  const width = 620;
  const height = 190;
  const padL = 38;
  const padR = 14;
  const padT = 18;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const maxPm = Math.max(50, ...data.map((d) => d.pm25)) * 1.15;
  const xFor = (i: number) => padL + (i / Math.max(1, data.length - 1)) * plotW;
  const yFor = (pm: number) => padT + plotH - (pm / maxPm) * plotH;

  const points = data.map((d, i) => `${xFor(i).toFixed(1)},${yFor(d.pm25).toFixed(1)}`).join(" ");
  const areaPath = `M ${xFor(0).toFixed(1)},${(padT + plotH).toFixed(1)} L ${points} L ${xFor(
    data.length - 1
  ).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;

  const cleanStartIdx = data.findIndex((d) => d.time === cleanestStartIso);
  const cleanEndIdx = data.findIndex((d) => d.time === cleanestEndIso);

  const activePoint = hoverIdx !== null ? data[hoverIdx] : data[0];
  const activeTime = new Date(activePoint.time);
  const activeTimeLabel = Number.isNaN(activeTime.getTime())
    ? activePoint.time.slice(11, 16)
    : activeTime.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

  return (
    <div className="pt-4 border-t border-slate-200">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">24-Hour PM2.5 Trajectory</h3>
          <p className="text-xs text-slate-500">
            Shaded teal band indicates lowest-exposure outdoor window
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-700 bg-slate-100 px-2.5 py-1 rounded">
          {activeTimeLabel} · PM2.5 {activePoint.pm25.toFixed(1)} µg/m³ · AQI {Math.round(activePoint.usAqi)}
        </div>
      </div>

      <div className="relative w-full">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full h-auto overflow-visible select-none"
          role="img"
          aria-label="24 hour PM2.5 particulate concentration forecast"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {[0, 0.5, 1].map((frac) => {
            const y = padT + plotH - frac * plotH;
            const val = Math.round(frac * maxPm);
            return (
              <g key={frac}>
                <line
                  x1={padL}
                  y1={y}
                  x2={width - padR}
                  y2={y}
                  stroke="#E2E8F0"
                  strokeDasharray="3 3"
                />
                <text
                  x={padL - 6}
                  y={y + 3}
                  textAnchor="end"
                  className="fill-slate-400 text-[10px] font-mono"
                >
                  {val}
                </text>
              </g>
            );
          })}

          {maxPm > 15 && (
            <g>
              <line
                x1={padL}
                y1={yFor(15)}
                x2={width - padR}
                y2={yFor(15)}
                stroke="#0F766E"
                strokeWidth="1"
                strokeDasharray="4 4"
                opacity="0.6"
              />
              <text
                x={width - padR}
                y={yFor(15) - 4}
                textAnchor="end"
                className="fill-teal-700 text-[9px] font-mono"
              >
                WHO 15 µg/m³
              </text>
            </g>
          )}

          {cleanStartIdx >= 0 && cleanEndIdx >= cleanStartIdx && (
            <rect
              x={xFor(cleanStartIdx)}
              y={padT}
              width={Math.max(12, xFor(cleanEndIdx) - xFor(cleanStartIdx))}
              height={plotH}
              fill="#0F766E"
              opacity="0.12"
              rx="2"
            />
          )}

          <path d={areaPath} fill="#0F766E" opacity="0.09" />
          <polyline
            fill="none"
            stroke="#0F766E"
            strokeWidth="2.2"
            strokeLinejoin="round"
            points={points}
          />

          {data.map((d, i) => {
            const cx = xFor(i);
            const cy = yFor(d.pm25);
            const isHovered = hoverIdx === i;
            const showTick = i === 0 || i === 6 || i === 12 || i === 18 || i === data.length - 1;
            const dt = new Date(d.time);
            const tickStr = Number.isNaN(dt.getTime())
              ? d.time.slice(11, 16)
              : dt.toLocaleTimeString("en-US", { hour: "numeric" });

            return (
              <g key={d.time}>
                {showTick && (
                  <text
                    x={cx}
                    y={height - 6}
                    textAnchor="middle"
                    className="fill-slate-400 text-[10px] font-mono"
                  >
                    {tickStr}
                  </text>
                )}
                {isHovered && (
                  <>
                    <line
                      x1={cx}
                      y1={padT}
                      x2={cx}
                      y2={padT + plotH}
                      stroke="#64748B"
                      strokeWidth="1"
                    />
                    <circle cx={cx} cy={cy} r="4" fill="#0F766E" stroke="#FFFFFF" strokeWidth="1.5" />
                  </>
                )}
                <rect
                  x={cx - plotW / (data.length * 2)}
                  y={padT}
                  width={plotW / data.length}
                  height={plotH}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => setHoverIdx(i)}
                />
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function LocationTelemetryHero({
  selectedLocation,
  airReport,
  loading,
  error,
  onSelectLocation,
  onRefresh,
  onUseCurrentLocation,
  geolocating,
}: LocationTelemetryHeroProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<GeoLocation[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const searchRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setSearchResults([]);
      return;
    }

    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const resp = await fetch(`/api/location/search?q=${encodeURIComponent(trimmed)}`);
        if (resp.ok) {
          const data = (await resp.json()) as { locations: GeoLocation[] };
          setSearchResults(data.locations ?? []);
          setDropdownOpen(true);
        }
      } catch {
        setSearchResults([]);
      } finally {
        setSearching(false);
      }
    }, 320);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const tone = airReport ? getToneClasses(airReport.category.tone) : null;

  return (
    <section id="overview" className="pt-8 pb-10 border-b border-slate-200">
      {/* Workspace Toolbar: Location Search + Preset Cities */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 mb-8 border-b border-slate-200">
        <div className="relative flex-1 max-w-xl" ref={searchRef}>
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onFocus={() => {
                  if (searchResults.length > 0) setDropdownOpen(true);
                }}
                placeholder="Search any city or town (e.g., Beijing, Milan, Fairbanks, Seoul)..."
                aria-label="Search city for air quality"
                className="w-full h-11 pl-10 pr-4 text-sm bg-white border border-slate-300 rounded-lg text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-teal-700 focus:ring-2 focus:ring-teal-700/20"
              />
            </div>

            <button
              type="button"
              onClick={onUseCurrentLocation}
              disabled={geolocating}
              className="h-11 px-3.5 inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <MapPin className="w-4 h-4 text-teal-700" aria-hidden="true" />
              <span>{geolocating ? "Locating..." : "Use GPS"}</span>
            </button>

            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              aria-label="Refresh live air quality telemetry"
              className="h-11 px-3.5 inline-flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-4 h-4 text-slate-600 ${loading ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          </div>

          {dropdownOpen && (searchResults.length > 0 || searching) && (
            <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-lg shadow-lg z-40 overflow-hidden">
              {searching && (
                <div className="px-4 py-2.5 text-xs text-slate-500">Searching locations...</div>
              )}
              {searchResults.map((loc) => (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    onSelectLocation(loc);
                    setSearchQuery("");
                    setDropdownOpen(false);
                  }}
                  className="w-full text-left px-4 py-2.5 hover:bg-slate-50 border-b last:border-b-0 border-slate-100 flex items-center justify-between gap-4 cursor-pointer"
                >
                  <span className="text-sm font-medium text-slate-900">
                    {loc.name}
                    {loc.admin1 ? `, ${loc.admin1}` : ""}
                  </span>
                  <span className="text-xs text-slate-500 whitespace-nowrap shrink-0">
                    {loc.country}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {PRESET_CITIES.map((city) => {
            const active = selectedLocation.name === city.name;
            return (
              <button
                key={city.id}
                type="button"
                onClick={() => onSelectLocation(city)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {city.name}
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-lg flex items-center justify-between gap-4"
        >
          <p className="text-sm text-rose-800">{error}</p>
          <button
            type="button"
            onClick={onRefresh}
            className="px-3 py-1.5 text-xs font-medium text-rose-900 bg-white border border-rose-300 rounded-md hover:bg-rose-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Primary Focal 2-Column Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        {/* Left Column: Live Air Quality Telemetry & Inversion Status */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mb-3">
              <span>
                {selectedLocation.name}
                {selectedLocation.admin1 ? `, ${selectedLocation.admin1}` : ""}
                {selectedLocation.country ? ` · ${selectedLocation.country}` : ""}
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {selectedLocation.latitude.toFixed(2)}°N, {selectedLocation.longitude.toFixed(2)}°E
              </span>
              {airReport && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    Updated{" "}
                    {new Date(airReport.fetchedAt).toLocaleTimeString("en-US", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </span>
                </>
              )}
            </div>

            <h1
              className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 max-w-xl"
              style={{ textWrap: "balance" }}
            >
              Winter Smog &amp; Community Air Intelligence
            </h1>

            {loading && !airReport ? (
              <div className="mt-8 space-y-4 animate-pulse">
                <div className="h-16 w-48 bg-slate-100 rounded-lg" />
                <div className="h-4 w-full bg-slate-100 rounded" />
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div key={n} className="h-16 bg-slate-100 rounded-lg" />
                  ))}
                </div>
              </div>
            ) : airReport && tone ? (
              <>
                <div className="mt-6 flex flex-wrap items-baseline gap-4">
                  <span className="text-6xl font-mono font-semibold tracking-tight text-slate-900 tabular-nums">
                    {Math.round(airReport.current.usAqi)}
                  </span>
                  <div>
                    <div className={`text-sm font-semibold ${tone.text}`}>
                      {tone.glyph} {airReport.category.label}
                    </div>
                    <div className="text-xs text-slate-500 font-mono tabular-nums mt-0.5">
                      US AQI Scale · EU AQI {Math.round(airReport.current.europeanAqi)}
                    </div>
                  </div>
                </div>

                <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-xl">
                  {airReport.category.healthSummary}
                </p>

                {/* 4-Column Precision Telemetry Grid */}
                <div className="mt-6 pt-6 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-5">
                  <div>
                    <div className="text-xs text-slate-500">PM2.5 Fine</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                      {airReport.current.pm25.toFixed(1)}
                      <span className="text-xs font-normal text-slate-500 ml-1">µg/m³</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">PM10 Coarse</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                      {airReport.current.pm10.toFixed(1)}
                      <span className="text-xs font-normal text-slate-500 ml-1">µg/m³</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">NO₂ Traffic</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                      {airReport.current.no2.toFixed(1)}
                      <span className="text-xs font-normal text-slate-500 ml-1">µg/m³</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-xs text-slate-500">Wind / Temp</div>
                    <div className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                      {airReport.current.windSpeedKmh.toFixed(0)}
                      <span className="text-xs font-normal text-slate-500 ml-0.5 mr-1.5">km/h</span>
                      {airReport.current.temperatureC.toFixed(0)}°C
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </div>

          {/* Inversion + Cleanest Window Summary */}
          {airReport && (
            <div className="mt-6 pt-5 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-lg">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
                  <Thermometer className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                  <span>Thermal Inversion: {airReport.inversion.riskLevel}</span>
                </div>
                <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                  {airReport.inversion.explanation}
                </p>
              </div>

              <div className="p-3.5 bg-teal-50/60 border border-teal-200 rounded-lg">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-teal-900">
                  <Clock className="w-3.5 h-3.5 text-teal-700" aria-hidden="true" />
                  <span>Cleanest 3h Window</span>
                </div>
                <div className="mt-1 text-sm font-mono font-semibold text-teal-900 tabular-nums">
                  {airReport.cleanestWindow.label}
                </div>
                <p className="mt-0.5 text-xs text-teal-800 font-mono tabular-nums">
                  Avg AQI {airReport.cleanestWindow.avgAqi} · PM2.5 {airReport.cleanestWindow.avgPm25} µg/m³
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Winter Inversion Editorial Photography + Interactive 24h Chart */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-5">
          <div className="relative rounded-lg overflow-hidden aspect-[16/9] bg-slate-100">
            <SafeImage
              src="/src/assets/images/winter_inversion_cityscape_1795934561887.jpg"
              alt="Winter urban skyline showing a low-lying thermal inversion smog layer"
              fallbackTitle="Winter Boundary-Layer Smog"
              fallbackSubtitle="Cold surface air traps urban particulates beneath warmer air aloft"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/85 via-slate-950/25 to-transparent flex flex-col justify-end p-5">
              <div className="text-xs font-mono text-slate-200 tabular-nums">
                {airReport
                  ? `${airReport.inversion.boundaryNote} · SO₂ ${airReport.current.so2.toFixed(1)} µg/m³`
                  : "Atmospheric boundary-layer telemetry"}
              </div>
              <p className="mt-1 text-sm font-medium text-white max-w-md">
                Winter inversions trap wood smoke and vehicle exhaust near breathing height until daytime heating breaks stagnation.
              </p>
            </div>
          </div>

          {airReport ? (
            <HourlyTrajectoryChart
              hourly={airReport.hourly}
              cleanestStartIso={airReport.cleanestWindow.startIso}
              cleanestEndIso={airReport.cleanestWindow.endIso}
            />
          ) : (
            <div className="h-44 bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center text-xs text-slate-500">
              <Wind className="w-4 h-4 mr-2 text-slate-400" aria-hidden="true" />
              Loading 24-hour particulate trajectory...
            </div>
          )}
        </div>
      </div>

      {/* Real-Time Air Quality Alerts Strip */}
      {airReport && airReport.alerts.length > 0 && (
        <div className="mt-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
            <h2 className="text-sm font-semibold text-slate-900">
              Real-Time Air Quality Alerts for {airReport.location.name}
            </h2>
            <span className="text-xs font-mono text-slate-500 tabular-nums">
              {airReport.alerts.length} active notice{airReport.alerts.length === 1 ? "" : "s"}
            </span>
          </div>

          <div className="divide-y divide-slate-200">
            {airReport.alerts.map((alert) => {
              const Icon =
                alert.severity === "critical"
                  ? ShieldAlert
                  : alert.severity === "warning"
                  ? AlertTriangle
                  : alert.severity === "nominal"
                  ? CheckCircle2
                  : Info;

              const colorClass =
                alert.severity === "critical"
                  ? "text-rose-700"
                  : alert.severity === "warning"
                  ? "text-amber-700"
                  : alert.severity === "nominal"
                  ? "text-emerald-700"
                  : "text-sky-700";

              const labelText =
                alert.severity === "critical"
                  ? "Critical Alert"
                  : alert.severity === "warning"
                  ? "Health Warning"
                  : alert.severity === "nominal"
                  ? "Nominal"
                  : "Advisory";

              return (
                <div
                  key={alert.id}
                  className="px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-6 items-start"
                >
                  <div className="lg:col-span-4 flex items-start gap-2.5">
                    <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${colorClass}`} aria-hidden="true" />
                    <div>
                      <div className={`text-xs font-semibold ${colorClass}`}>{labelText}</div>
                      <div className="text-sm font-semibold text-slate-900 mt-0.5">{alert.title}</div>
                      <div className="text-xs font-mono text-slate-500 tabular-nums mt-0.5">
                        {alert.metric}
                      </div>
                    </div>
                  </div>
                  <p className="lg:col-span-4 text-xs sm:text-sm text-slate-600 leading-relaxed">
                    {alert.detail}
                  </p>
                  <p className="lg:col-span-4 text-xs sm:text-sm text-slate-800 font-medium leading-relaxed">
                    Action: {alert.actionTip}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
