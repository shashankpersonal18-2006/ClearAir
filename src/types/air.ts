export type NavSection =
  | "today"
  | "plan"
  | "indoor"
  | "community"
  | "impact"
  | "coach"
  | "method";

export type SmogPresetId = "live" | "pm20" | "pm60" | "pm150" | "pm320" | "custom";

export interface ManualPollutantInput {
  aqi: number;
  pm25: number;
  pm10: number;
}

export interface GeoLocation {
  id: string;
  name: string;
  admin1?: string;
  country: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  population?: number;
}

export interface HourlyAirPoint {
  time: string;
  usAqi: number;
  pm25: number;
  pm10: number;
  no2: number;
  ozone: number;
}

export interface DailyForecastPoint {
  date: string;
  label: string;
  avgAqi: number;
  maxAqi: number;
  avgPm25: number;
  maxPm25: number;
}

export interface AirQualityAlert {
  id: string;
  severity: "critical" | "warning" | "advisory" | "nominal";
  title: string;
  detail: string;
  metric: string;
  actionTip: string;
}

export interface AirQualityReport {
  location: GeoLocation;
  fetchedAt: string;
  isSimulated?: boolean;
  simulationLabel?: string;
  current: {
    usAqi: number;
    europeanAqi: number;
    pm25: number;
    pm10: number;
    no2: number;
    so2: number;
    co: number;
    ozone: number;
    aerosolOpticalDepth: number;
    temperatureC: number;
    humidityPercent: number;
    windSpeedKmh: number;
    surfacePressureHpa: number;
  };
  category: {
    label: string;
    shortLabel: string;
    tone: "emerald" | "amber" | "orange" | "rose" | "purple";
    healthSummary: string;
  };
  inversion: {
    riskLevel: "High" | "Moderate" | "Low";
    explanation: string;
    boundaryNote: string;
  };
  cleanestWindow: {
    startIso: string;
    endIso: string;
    label: string;
    avgAqi: number;
    avgPm25: number;
  };
  hourly: HourlyAirPoint[];
  dailyForecast: DailyForecastPoint[];
  alerts: AirQualityAlert[];
}

export interface HouseholdProfile {
  sensitiveGroups: string[];
  heatingSystem: "gas_furnace" | "wood_solid" | "electric_heatpump" | "district_radiator";
  cookingFuel: "gas_stove" | "electric_induction" | "biomass_kerosene";
  filtrationSetup: "none" | "single_hepa" | "multi_hepa" | "diy_corsi_rosenthal";
  commuteMode: "solo_car" | "public_transit" | "walk_bike" | "carpool_ev" | "remote_home";
  communityRole: "family_household" | "school_parent" | "neighborhood_lead";
  homeDraftiness: "tight_modern" | "moderate" | "drafty_older";
  customNotes: string;
}

export interface RoutineStep {
  timeWindow: string;
  title: string;
  action: string;
  emissionChoice: string;
  exposureReduction: string;
  priority: "Essential" | "Recommended" | "Optional";
}

export interface IndoorHack {
  title: string;
  costTier: "Zero Cost" | "Low Cost ($15–$40)" | "Equipment Upgrade";
  steps: string;
  impactExplanation: string;
  cadence: string;
}

export interface SustainableAlternative {
  currentHabit: string;
  alternative: string;
  personalBenefit: string;
  communityImpact: string;
  quantifiedMetric: string;
}

export interface TailoredPlan {
  generatedAt: string;
  summary: string;
  dailyRoutine: RoutineStep[];
  indoorHacks: IndoorHack[];
  sustainableAlternatives: SustainableAlternative[];
  impactExplainer: {
    personalExposureDropPercent: number;
    avoidedPm25GramsPerWeek: number;
    avoidedCo2KgPerWeek: number;
    atmosphericMechanism: string;
    communityScaleNote: string;
  };
}

export interface MedicalFacility {
  id: string;
  name: string;
  category: "Hospital" | "Clinic" | "Pharmacy" | "Urgent Care";
  address: string;
  phone?: string;
  openingHours?: string;
  emergency?: boolean;
  lat: number;
  lon: number;
  distanceKm: number;
  osmUrl: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface MedicalSearchIntel {
  summaryMarkdown: string;
  sources: GroundingSource[];
  queriedAt: string;
}

export interface HouseholdReadinessItem {
  id: string;
  label: string;
  category: "Respirators" | "Filtration" | "Medication" | "Monitoring";
  quantityOrStatus: string;
  ready: boolean;
  note: string;
}

export interface AssistantChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  sources?: GroundingSource[];
  timestamp: string;
}

export interface AqiThresholdPreference {
  id: string;
  threshold: number;
  label: string;
  description: string;
  enabled: boolean;
}

export interface NotificationSettings {
  pushEnabled: boolean;
  thresholds: AqiThresholdPreference[];
  customEnabled: boolean;
  customThreshold: number;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
}

export interface PlanChecklistItem {
  id: string;
  category: "Daily routine" | "Indoor air" | "Sustainable";
  title: string;
  whyItWorks: string;
  doseReduction: string;
  costEffort: string;
  co2SavedKg: number;
  completed: boolean;
}

export interface PhotoCheckResult {
  riskLevel: "High" | "Moderate" | "Low";
  summary: string;
  findings: string[];
  recommendedFixes: string[];
  estimatedImpact: string;
}

export interface LetterDraft {
  subject: string;
  body: string;
}

export interface ModelAssumptions {
  openWindowRatio: number; // e.g., 0.85
  shutWindowRatio: number; // e.g., 0.35
  purifierReductionRatio: number; // e.g., 0.65
  n95FiltrationEfficiency: number; // e.g., 0.85
  inhalationRateM3PerHour: number; // e.g., 0.65
  carCo2GramsPerKm: number; // e.g., 170
}

export interface ImpactProgress {
  streakDays: number;
  daysTracked: number;
  co2AvoidedWinterKg: number;
  dailyCounts: number[]; // last 7 days
  unlockedIds: string[];
  usedSmogLens: boolean;
  wroteLetter: boolean;
  sharedAlert: boolean;
  usedSimulator: boolean;
}
