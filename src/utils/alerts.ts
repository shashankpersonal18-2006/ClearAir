import type { AqiThresholdPreference, NotificationSettings } from "../types/air";

export interface AlertEvaluationResult {
  triggered: boolean;
  suppressedByQuietHours: boolean;
  highestThreshold: AqiThresholdPreference | null;
  matchedThresholds: AqiThresholdPreference[];
}

function parseMinutesOfDay(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (!Number.isInteger(hours) || !Number.isInteger(minutes) || hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null;
  }
  return hours * 60 + minutes;
}

/**
 * Checks whether `now` falls inside configured quiet hours (supports overnight ranges like 22:00 - 07:00).
 */
export function isWithinQuietHours(settings: Pick<NotificationSettings, "quietHoursEnabled" | "quietStart" | "quietEnd">, now: Date = new Date()): boolean {
  if (!settings.quietHoursEnabled) return false;
  const start = parseMinutesOfDay(settings.quietStart);
  const end = parseMinutesOfDay(settings.quietEnd);
  if (start === null || end === null || start === end) return false;

  const current = now.getHours() * 60 + now.getMinutes();
  if (start < end) {
    return current >= start && current < end;
  }
  // Overnight wrap (e.g., 22:00 -> 07:00)
  return current >= start || current < end;
}

export function validateCustomThreshold(value: unknown): { valid: boolean; value: number; error?: string } {
  if (value === "" || value === null || value === undefined) {
    return { valid: false, value: 125, error: "Enter a custom AQI threshold between 10 and 500." };
  }
  const num = Number(value);
  if (!Number.isFinite(num) || num < 10 || num > 500) {
    return { valid: false, value: 125, error: "Custom AQI threshold must be between 10 and 500." };
  }
  return { valid: true, value: Math.round(num) };
}

/**
 * Evaluates preset and custom AQI thresholds against the current AQI reading.
 */
export function evaluateAlertThresholds(
  currentAqi: number,
  settings: NotificationSettings,
  now: Date = new Date()
): AlertEvaluationResult {
  if (!settings.pushEnabled || !Number.isFinite(currentAqi) || currentAqi < 0) {
    return {
      triggered: false,
      suppressedByQuietHours: false,
      highestThreshold: null,
      matchedThresholds: [],
    };
  }

  const candidates: AqiThresholdPreference[] = settings.thresholds.filter((t) => t.enabled);
  if (settings.customEnabled && Number.isFinite(settings.customThreshold)) {
    candidates.push({
      id: "aqi-custom",
      threshold: settings.customThreshold,
      label: `Custom (${settings.customThreshold})`,
      description: "Household custom AQI trigger threshold.",
      enabled: true,
    });
  }

  const matched = candidates
    .filter((t) => currentAqi >= t.threshold)
    .sort((a, b) => b.threshold - a.threshold);

  if (matched.length === 0) {
    return {
      triggered: false,
      suppressedByQuietHours: false,
      highestThreshold: null,
      matchedThresholds: [],
    };
  }

  if (isWithinQuietHours(settings, now)) {
    return {
      triggered: false,
      suppressedByQuietHours: true,
      highestThreshold: matched[0],
      matchedThresholds: matched,
    };
  }

  return {
    triggered: true,
    suppressedByQuietHours: false,
    highestThreshold: matched[0],
    matchedThresholds: matched,
  };
}
