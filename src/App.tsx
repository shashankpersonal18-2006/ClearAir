import { useState, useEffect, useCallback, useRef } from "react";
import { Header } from "./components/Header";
import { LocationTelemetryHero, PRESET_CITIES } from "./components/LocationTelemetryHero";
import { RoutineImpactSection } from "./components/RoutineImpactSection";
import { IndoorAirSection } from "./components/IndoorAirSection";
import { MedicalAndAdvisorSection } from "./components/MedicalAndAdvisorSection";
import type { AirQualityReport, GeoLocation, HouseholdProfile, TailoredPlan } from "./types/air";

const DEFAULT_PROFILE: HouseholdProfile = {
  sensitiveGroups: ["School Children", "Asthma / COPD"],
  heatingSystem: "gas_furnace",
  cookingFuel: "gas_stove",
  filtrationSetup: "single_hepa",
  commuteMode: "solo_car",
  communityRole: "family_household",
  homeDraftiness: "moderate",
  customNotes: "",
};

export default function App() {
  const [selectedLocation, setSelectedLocation] = useState<GeoLocation>(() => {
    try {
      const saved = localStorage.getItem("clearair_location_v1");
      if (saved) return JSON.parse(saved) as GeoLocation;
    } catch {
      // ignore storage errors
    }
    return PRESET_CITIES[0];
  });

  const [profile, setProfile] = useState<HouseholdProfile>(() => {
    try {
      const saved = localStorage.getItem("clearair_profile_v1");
      if (saved) return JSON.parse(saved) as HouseholdProfile;
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PROFILE;
  });

  const [airReport, setAirReport] = useState<AirQualityReport | null>(null);
  const [airLoading, setAirLoading] = useState(true);
  const [airError, setAirError] = useState<string | null>(null);
  const [geolocating, setGeolocating] = useState(false);

  const [plan, setPlan] = useState<TailoredPlan | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [planError, setPlanError] = useState<string | null>(null);

  const profileRef = useRef<HTMLDivElement | null>(null);
  const lastPlannedKeyRef = useRef<string>("");

  useEffect(() => {
    try {
      localStorage.setItem("clearair_location_v1", JSON.stringify(selectedLocation));
    } catch {
      // ignore storage errors
    }
  }, [selectedLocation]);

  useEffect(() => {
    try {
      localStorage.setItem("clearair_profile_v1", JSON.stringify(profile));
    } catch {
      // ignore storage errors
    }
  }, [profile]);

  const buildPlanCacheKey = (report: AirQualityReport, prof: HouseholdProfile) => {
    const aqiBucket = Math.round(report.current.usAqi / 10) * 10;
    return `${report.location.latitude.toFixed(2)},${report.location.longitude.toFixed(2)}|${aqiBucket}|${JSON.stringify(prof)}`;
  };

  const generateTailoredPlan = useCallback(
    async (reportToUse: AirQualityReport, profileToUse: HouseholdProfile, forceRefresh = false) => {
      const cacheKey = buildPlanCacheKey(reportToUse, profileToUse);
      if (!forceRefresh) {
        try {
          const raw = localStorage.getItem("clearair_plan_cache_v1");
          if (raw) {
            const parsed = JSON.parse(raw) as Record<string, { expiresAt: number; plan: TailoredPlan }>;
            const hit = parsed[cacheKey];
            if (hit && hit.expiresAt > Date.now()) {
              setPlan(hit.plan);
              setPlanError(null);
              return;
            }
          }
        } catch {
          // ignore cache read errors
        }
      }

      setPlanLoading(true);
      setPlanError(null);
      try {
        const resp = await fetch("/api/assistant/routine", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ airReport: reportToUse, profile: profileToUse }),
        });
        const data = (await resp.json()) as TailoredPlan & { error?: string };
        if (!resp.ok) {
          setPlanError(data.error ?? "Unable to generate tailored routine.");
        } else {
          setPlan(data);
          try {
            const raw = localStorage.getItem("clearair_plan_cache_v1");
            const existing = raw ? (JSON.parse(raw) as Record<string, { expiresAt: number; plan: TailoredPlan }>) : {};
            existing[cacheKey] = { expiresAt: Date.now() + 30 * 60 * 1000, plan: data };
            const keys = Object.keys(existing);
            if (keys.length > 6) {
              delete existing[keys[0]];
            }
            localStorage.setItem("clearair_plan_cache_v1", JSON.stringify(existing));
          } catch {
            // ignore cache write errors
          }
        }
      } catch {
        setPlanError("Network error while generating your tailored plan.");
      } finally {
        setPlanLoading(false);
      }
    },
    []
  );

  const fetchAirQuality = useCallback(
    async (loc: GeoLocation) => {
      setAirLoading(true);
      setAirError(null);
      try {
        const params = new URLSearchParams({
          lat: String(loc.latitude),
          lon: String(loc.longitude),
          name: loc.name,
          country: loc.country,
        });
        if (loc.admin1) params.set("admin1", loc.admin1);

        const resp = await fetch(`/api/air-quality?${params.toString()}`);
        const data = (await resp.json()) as AirQualityReport & { error?: string };
        if (!resp.ok) {
          setAirError(data.error ?? "Could not load air quality data.");
          return;
        }
        setAirReport(data);

        const key = `${loc.latitude.toFixed(2)},${loc.longitude.toFixed(2)}`;
        if (lastPlannedKeyRef.current !== key) {
          lastPlannedKeyRef.current = key;
          generateTailoredPlan(data, profile, false);
        }
      } catch {
        setAirError("Network error loading live air quality telemetry.");
      } finally {
        setAirLoading(false);
      }
    },
    [generateTailoredPlan, profile]
  );

  useEffect(() => {
    fetchAirQuality(selectedLocation);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedLocation.latitude, selectedLocation.longitude, selectedLocation.name]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setAirError("Geolocation is not supported by your browser. Please search by city name.");
      return;
    }
    setGeolocating(true);
    setAirError(null);

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const resp = await fetch(
            `/api/location/reverse?lat=${pos.coords.latitude}&lon=${pos.coords.longitude}`
          );
          const data = (await resp.json()) as { location?: GeoLocation };
          if (data.location) {
            setSelectedLocation(data.location);
          } else {
            setSelectedLocation({
              id: "gps-current",
              name: "Current Location",
              country: "",
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
            });
          }
        } catch {
          setSelectedLocation({
            id: "gps-current",
            name: "Current Location",
            country: "",
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
          });
        } finally {
          setGeolocating(false);
        }
      },
      () => {
        setGeolocating(false);
        setAirError("Location permission was denied. You can search any city above.");
      },
      { timeout: 8000 }
    );
  };

  const handleOpenProfile = () => {
    profileRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-slate-900">
      <Header onOpenProfile={handleOpenProfile} />

      <main className="flex-1 mx-auto w-full max-w-[1320px] px-4 sm:px-6 lg:px-8">
        <LocationTelemetryHero
          selectedLocation={selectedLocation}
          airReport={airReport}
          loading={airLoading}
          error={airError}
          onSelectLocation={(loc) => setSelectedLocation(loc)}
          onRefresh={() => fetchAirQuality(selectedLocation)}
          onUseCurrentLocation={handleUseCurrentLocation}
          geolocating={geolocating}
        />

        <RoutineImpactSection
          profile={profile}
          onChangeProfile={setProfile}
          airReport={airReport}
          plan={plan}
          loading={planLoading}
          error={planError}
          onGeneratePlan={() => {
            if (airReport) {
              generateTailoredPlan(airReport, profile, true);
            }
          }}
          profileSectionRef={profileRef}
        />

        <IndoorAirSection airReport={airReport} plan={plan} />

        <MedicalAndAdvisorSection airReport={airReport} profile={profile} />
      </main>

      <footer className="border-t border-slate-200 bg-white py-8 mt-8">
        <div className="mx-auto max-w-[1320px] px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <span className="font-semibold text-slate-800">ClearAir</span>
            <span className="mx-2" aria-hidden="true">·</span>
            <span>Environmental health guidance is informational and does not replace clinical care.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <span>Air telemetry: Open-Meteo</span>
            <span aria-hidden="true">·</span>
            <span>Medical directory: OpenStreetMap</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
