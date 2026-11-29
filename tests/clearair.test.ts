import assert from "node:assert/strict";
import test from "node:test";
import {
  buildSimulatedReport,
  cigaretteEquivalentsPerDay,
  classifyPm25OrAqi,
  DEFAULT_ASSUMPTIONS,
  DEFAULT_NOTIFICATION_SETTINGS,
  estimateIndoorLevels,
  evaluateTrafficLightActivities,
  pm10ToUsAqi,
  pm25ToUsAqi,
  usAqiToPm25,
} from "../src/utils/airCalculations.ts";
import {
  evaluateAlertThresholds,
  isWithinQuietHours,
  validateCustomThreshold,
} from "../src/utils/alerts.ts";
import {
  readStoredString,
  resolveLanguageCode,
  resolveTheme,
  toggleThemeValue,
  writeStoredString,
} from "../src/utils/preferences.ts";
import {
  escapeHtml,
  parseFiniteNumber,
  safeExternalUrl,
  sanitizePlainText,
} from "../src/utils/security.ts";
import {
  getLanguageName,
  getLocalizedCategoryLabel,
  getUiStrings,
  SUPPORTED_LANGUAGES,
} from "../src/i18n/translations.ts";
import type { AirQualityReport, NotificationSettings } from "../src/types/air.ts";

function makeBaseReport(overrides: Partial<AirQualityReport["current"]> = {}): AirQualityReport {
  return {
    location: {
      id: "test-city",
      name: "Test City",
      country: "Testland",
      latitude: 40.76,
      longitude: -111.89,
    },
    fetchedAt: "2026-01-15T12:00:00.000Z",
    current: {
      usAqi: 82,
      europeanAqi: 55,
      pm25: 26.8,
      pm10: 44.0,
      no2: 24.5,
      so2: 4.0,
      co: 320,
      ozone: 31,
      aerosolOpticalDepth: 0.42,
      temperatureC: 1.5,
      humidityPercent: 68,
      windSpeedKmh: 5.5,
      surfacePressureHpa: 1022,
      ...overrides,
    },
    category: classifyPm25OrAqi(overrides.usAqi ?? 82),
    inversion: {
      riskLevel: "Moderate",
      explanation: "Test inversion note",
      boundaryNote: "Test boundary note",
    },
    cleanestWindow: {
      startIso: "2026-01-15T13:00:00.000Z",
      endIso: "2026-01-15T16:00:00.000Z",
      label: "1:00 PM – 4:00 PM",
      avgAqi: 64,
      avgPm25: 18.2,
    },
    hourly: [],
    dailyForecast: [],
    alerts: [],
  };
}

test("AQI classification covers all six EPA bands and edge values", () => {
  assert.equal(classifyPm25OrAqi(0).label, "Good");
  assert.equal(classifyPm25OrAqi(50).label, "Good");
  assert.equal(classifyPm25OrAqi(51).label, "Moderate");
  assert.equal(classifyPm25OrAqi(100).label, "Moderate");
  assert.equal(classifyPm25OrAqi(101).label, "Unhealthy for Sensitive Groups");
  assert.equal(classifyPm25OrAqi(150).label, "Unhealthy for Sensitive Groups");
  assert.equal(classifyPm25OrAqi(151).label, "Unhealthy");
  assert.equal(classifyPm25OrAqi(200).label, "Unhealthy");
  assert.equal(classifyPm25OrAqi(201).label, "Very Unhealthy");
  assert.equal(classifyPm25OrAqi(300).label, "Very Unhealthy");
  assert.equal(classifyPm25OrAqi(350).label, "Hazardous");
});

test("Pollutant conversions handle valid, boundary, negative, and NaN inputs", () => {
  assert.equal(pm25ToUsAqi(0), 0);
  assert.equal(pm25ToUsAqi(12), 50);
  assert.equal(pm25ToUsAqi(35.4), 100);
  assert.equal(pm25ToUsAqi(150.4), 200);
  assert.equal(pm25ToUsAqi(999), 500);
  assert.equal(pm25ToUsAqi(-10), 0);
  assert.equal(pm25ToUsAqi(Number.NaN), 0);

  assert.equal(usAqiToPm25(50), 12);
  assert.equal(usAqiToPm25(100), 35.4);
  assert.equal(usAqiToPm25(Number.NaN), 0);

  assert.equal(pm10ToUsAqi(54), 50);
  assert.equal(pm10ToUsAqi(254), 150);
  assert.equal(pm10ToUsAqi(700), 500);
  assert.equal(pm10ToUsAqi(Number.NaN), 0);
});

test("Exposure modeling, indoor ratios, and traffic-light guidance behave accurately", () => {
  assert.equal(cigaretteEquivalentsPerDay(22), 1);
  assert.equal(cigaretteEquivalentsPerDay(110), 5);

  const indoor = estimateIndoorLevels(100, DEFAULT_ASSUMPTIONS);
  assert.equal(indoor.outdoors, 100);
  assert.equal(indoor.openWindows, 85);
  assert.equal(indoor.shutWindows, 35);
  assert.equal(indoor.shutPlusPurifier, 11.2);

  const severeReport = makeBaseReport({ usAqi: 240, pm25: 190 });
  const guide = evaluateTrafficLightActivities(severeReport);
  assert.equal(guide.length, 6);
  assert.ok(guide.every((item) => item.status === "Avoid"));

  const cleanReport = makeBaseReport({ usAqi: 30, pm25: 8 });
  const cleanGuide = evaluateTrafficLightActivities(cleanReport);
  assert.ok(cleanGuide.every((item) => item.status === "Go"));
});

test("Smog presets and custom AQI/PM2.5/PM10 simulation update report cleanly", () => {
  const base = makeBaseReport();
  assert.equal(buildSimulatedReport(base, "live"), base);

  const sim150 = buildSimulatedReport(base, "pm150");
  assert.ok(sim150);
  assert.equal(sim150.isSimulated, true);
  assert.equal(sim150.current.pm25, 150);
  assert.equal(sim150.category.label, "Unhealthy");
  assert.equal(sim150.hourly.length, 24);
  assert.equal(sim150.dailyForecast.length, 5);

  const simCustom = buildSimulatedReport(base, "custom", { aqi: 225, pm25: 175, pm10: 290 });
  assert.ok(simCustom);
  assert.equal(simCustom.current.usAqi, 225);
  assert.equal(simCustom.current.pm25, 175);
  assert.equal(simCustom.current.pm10, 290);
  assert.equal(simCustom.category.label, "Very Unhealthy");
});

test("Alert threshold evaluation handles disabled alerts, preset matches, and custom thresholds", () => {
  const disabled = evaluateAlertThresholds(250, DEFAULT_NOTIFICATION_SETTINGS);
  assert.equal(disabled.triggered, false);
  assert.equal(disabled.matchedThresholds.length, 0);

  const activeSettings: NotificationSettings = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    pushEnabled: true,
    customEnabled: true,
    customThreshold: 175,
  };

  const invalidAqi = evaluateAlertThresholds(Number.NaN, activeSettings);
  assert.equal(invalidAqi.triggered, false);

  const matched = evaluateAlertThresholds(180, activeSettings, new Date("2026-01-15T14:00:00"));
  assert.equal(matched.triggered, true);
  assert.equal(matched.suppressedByQuietHours, false);
  assert.equal(matched.highestThreshold?.id, "aqi-custom");
  assert.equal(matched.highestThreshold?.threshold, 175);
});

test("Quiet hours suppress alerts accurately across daytime and overnight ranges", () => {
  const overnightSettings: NotificationSettings = {
    ...DEFAULT_NOTIFICATION_SETTINGS,
    pushEnabled: true,
    quietHoursEnabled: true,
    quietStart: "22:00",
    quietEnd: "07:00",
  };

  assert.equal(isWithinQuietHours(overnightSettings, new Date("2026-01-15T23:30:00")), true);
  assert.equal(isWithinQuietHours(overnightSettings, new Date("2026-01-15T06:15:00")), true);
  assert.equal(isWithinQuietHours(overnightSettings, new Date("2026-01-15T12:00:00")), false);

  const suppressed = evaluateAlertThresholds(
    220,
    overnightSettings,
    new Date("2026-01-15T23:30:00")
  );
  assert.equal(suppressed.triggered, false);
  assert.equal(suppressed.suppressedByQuietHours, true);
  assert.equal(suppressed.highestThreshold?.threshold, 201);

  assert.equal(validateCustomThreshold("").valid, false);
  assert.equal(validateCustomThreshold(5).valid, false);
  assert.equal(validateCustomThreshold(650).valid, false);
  assert.deepEqual(validateCustomThreshold("145"), { valid: true, value: 145 });
});

test("Theme, language, and storage state helpers handle defaults and errors safely", () => {
  assert.equal(resolveTheme("dark"), "dark");
  assert.equal(resolveTheme("unknown"), "light");
  assert.equal(toggleThemeValue("light"), "dark");
  assert.equal(toggleThemeValue("dark"), "light");

  assert.equal(SUPPORTED_LANGUAGES.length, 14);
  for (const lang of SUPPORTED_LANGUAGES) {
    assert.equal(resolveLanguageCode(lang.code), lang.code);
    assert.ok(getUiStrings(lang.code).nav.today.length > 0);
    assert.ok(getLocalizedCategoryLabel(lang.code, "Unhealthy").length > 0);
  }
  assert.equal(resolveLanguageCode("xx-invalid"), "en");
  assert.equal(getLanguageName("es"), "Spanish");
  assert.equal(getLanguageName("unknown"), "English");

  const memoryStore = new Map<string, string>();
  const mockStorage = {
    getItem: (k: string) => memoryStore.get(k) ?? null,
    setItem: (k: string, v: string) => {
      memoryStore.set(k, v);
    },
  };
  assert.equal(writeStoredString(mockStorage, "clearair_theme", "dark"), true);
  assert.equal(readStoredString(mockStorage, "clearair_theme", "light"), "dark");
  assert.equal(readStoredString(mockStorage, "missing_key", "fallback"), "fallback");

  const throwingStorage = {
    getItem: () => {
      throw new Error("Quota exceeded");
    },
    setItem: () => {
      throw new Error("Quota exceeded");
    },
  };
  assert.equal(readStoredString(throwingStorage, "k", "safe-default"), "safe-default");
  assert.equal(writeStoredString(throwingStorage, "k", "v"), false);
});

test("Security helpers sanitize untrusted strings, escape HTML, and validate external URLs", () => {
  assert.equal(
    escapeHtml(`<script>alert("xss")</script> & 'ok'`),
    "&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;ok&#39;"
  );
  assert.equal(
    sanitizePlainText(`  <b>Hello</b>\u0000 <script>bad()</script> World   `, 100),
    "Hello bad() World"
  );
  assert.equal(sanitizePlainText(12345), "");

  assert.equal(safeExternalUrl("https://www.openstreetmap.org/?mlat=10"), "https://www.openstreetmap.org/?mlat=10");
  assert.equal(safeExternalUrl("http://example.com/air"), "http://example.com/air");
  assert.equal(safeExternalUrl("javascript:alert(1)"), null);
  assert.equal(safeExternalUrl("data:text/html,<script>alert(1)</script>"), null);
  assert.equal(safeExternalUrl("not a url"), null);

  assert.equal(parseFiniteNumber("42.5", 0, 100), 42.5);
  assert.equal(parseFiniteNumber("", 0, 100), null);
  assert.equal(parseFiniteNumber(150, 0, 100), null);
  assert.equal(parseFiniteNumber(Number.NaN, 0, 100), null);
});
