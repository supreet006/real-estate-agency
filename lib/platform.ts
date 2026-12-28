import type Database from "better-sqlite3";

export interface PlatformSettings {
  platform_name: string;
  default_city: string;
  default_country: string;
  default_currency: string;
  allow_registrations: boolean;
}

const DEFAULTS: PlatformSettings = {
  platform_name: "PropElite",
  default_city: "Ludhiana",
  default_country: "India",
  default_currency: "INR",
  allow_registrations: true,
};

/** Reads the platform-wide settings managed by the Super Admin. */
export function getPlatformSettings(db: Database.Database): PlatformSettings {
  let values = new Map<string, string>();
  try {
    const rows = db.prepare("SELECT key, value FROM platform_settings").all() as Array<{ key: string; value: string }>;
    values = new Map(rows.map((row) => [row.key, row.value]));
  } catch {
    values = new Map();
  }
  return {
    platform_name: values.get("platform_name") || DEFAULTS.platform_name,
    default_city: values.get("default_city") || DEFAULTS.default_city,
    default_country: values.get("default_country") || DEFAULTS.default_country,
    default_currency: (values.get("default_currency") || DEFAULTS.default_currency).toUpperCase(),
    allow_registrations: (values.get("allow_registrations") ?? "1") === "1",
  };
}
