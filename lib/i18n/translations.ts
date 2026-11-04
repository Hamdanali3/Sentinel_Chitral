export type Language = "en" | "ur" | "kw";

export interface Translations {
  appName: string;
  tagline: string;
  heroSub: string;
  navLiveMap: string;
  navGlacierInfo: string;
  navGetAlerts: string;
  navAdmin: string;
  btnSubscribe: string;
  btnLearnMore: string;
  statValleysMonitored: string;
  statGlaciersTracked: string;
  statActiveWarnings: string;
  statSubscribers: string;
  liveStatusTitle: string;
  lastSatelliteSync: string;
  routeCheckerTitle: string;
  routeCheckerDesc: string;
  routeCheckerPlaceholder: string;
  routeCheckerBtn: string;
  routeStatusSafe: string;
  routeStatusCaution: string;
  routeStatusDanger: string;
  riskLevels: {
    Low: string;
    Watch: string;
    Warning: string;
    Danger: string;
  };
  details: {
    lakeTelemetry: string;
    elevationRelief: string;
    historicalEvents: string;
    waterSurfaceArea: string;
    recentTrend: string;
    emergencyContacts: string;
    emergencyDesc: string;
    pdmaHotline: string;
    rescue1122: string;
    districtLevies: string;
    viewRouteDetails: string;
  };
}

const enTranslations: Translations = {
  appName: "Sentinel Chitral",
  tagline: "Glacial Flood Early Warning System",
  heroSub:
    "AI-powered early warning system for Glacial Lake Outburst Floods (GLOFs), landslides, and severe weather across Chitral's valleys.",
  navLiveMap: "Live Map",
  navGlacierInfo: "Glacier Info",
  navGetAlerts: "Get Alerts",
  navAdmin: "Admin",
  btnSubscribe: "Subscribe for Alerts",
  btnLearnMore: "Learn About GLOFs",
  statValleysMonitored: "Valleys Monitored",
  statGlaciersTracked: "Glaciers Tracked",
  statActiveWarnings: "Active Warnings",
  statSubscribers: "Subscribers Alerted",
  liveStatusTitle: "Live District Status",
  lastSatelliteSync: "Last satellite sync:",
  routeCheckerTitle: "Valley & Route Safety Checker",
  routeCheckerDesc: "Planning to travel? Check the real-time glacial flood and route safety status of any Chitral valley.",
  routeCheckerPlaceholder: "Select destination valley...",
  routeCheckerBtn: "Check Safety",
  routeStatusSafe: "Safe for travel. Normal mountain road conditions.",
  routeStatusCaution: "Proceed with caution. Elevated runoff or watch status.",
  routeStatusDanger: "Hazard alert! Non-essential travel strictly discouraged.",
  riskLevels: {
    Low: "Low Risk",
    Watch: "Watch",
    Warning: "Warning",
    Danger: "Danger",
  },
  details: {
    lakeTelemetry: "Glacial Lake & Water Telemetry",
    elevationRelief: "Elevation Relief",
    historicalEvents: "Documented Past Floods",
    waterSurfaceArea: "Monitored Lake Area",
    recentTrend: "30-Day Water & Risk Trend",
    emergencyContacts: "Emergency Numbers & Contacts",
    emergencyDesc: "In case of emergency, flash flood sighting, or roadblock, contact local authorities immediately:",
    pdmaHotline: "PDMA KP Disaster Control Room: 1700",
    rescue1122: "Rescue 1122 Chitral: 1122 / 0943-412952",
    districtLevies: "Chitral Levies / Police Emergency: 15 / 0943-412122",
    viewRouteDetails: "View Valley Advisory →",
  },
};

export const translations: Record<Language, Translations> = {
  en: enTranslations,
  ur: enTranslations,
  kw: enTranslations,
};
