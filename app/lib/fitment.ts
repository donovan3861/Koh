// Ride fitment for the KOH catalog. Same data and rules as the Garage on
// utvraceshop.com: models come from the shop metafield custom.garage_models,
// and each product carries search tags in custom.garage_tags.
//
// Tag format: CODE-YEAR fits every sub-model that year; CODE-YEAR-SUBMODEL (or
// CODE-YEAR-WIDTH) fits that one only; "UNI" is a universal part. A model in a
// group (Defender MAX HD10 in HD10) also matches the group's tags.

export type GarageModel = {
  make: string;
  code: string;
  name: string;
  from: number;
  to: number | null;
  group?: string;
  hidden?: boolean;
  trims?: Record<string, string[]>;
};

export type GarageData = {
  latest_year: number;
  models: GarageModel[];
  trim_names?: Record<string, string>;
  trim_widths?: Record<string, string>;
};

export type Ride = { code: string; year: number; trim: string | null };

export const UNIVERSAL_TAG = "UNI";

export const EMPTY_GARAGE: GarageData = { latest_year: new Date().getFullYear() + 1, models: [] };

export function findModel(garage: GarageData, code: string): GarageModel | null {
  return garage.models.find((model) => model.code === code) ?? null;
}

export function modelYears(garage: GarageData, model: GarageModel): number[] {
  const years: number[] = [];
  for (let year = model.to ?? garage.latest_year; year >= model.from; year--) years.push(year);
  return years;
}

export function trimsOf(garage: GarageData, code: string, year: number): string[] {
  return findModel(garage, code)?.trims?.[String(year)] ?? [];
}

export function trimName(garage: GarageData, trim: string): string {
  return garage.trim_names?.[trim] ?? trim;
}

/** Checks a ride against the model list. Returns null when it is not a real ride. */
export function parseRide(
  garage: GarageData,
  code: string | undefined,
  year: string | number | undefined,
  trim?: string | null,
): Ride | null {
  if (!code) return null;
  const model = findModel(garage, code);
  const yearNumber = Number(year);
  if (!model || model.hidden || !Number.isInteger(yearNumber)) return null;
  if (yearNumber < model.from || yearNumber > (model.to ?? garage.latest_year)) return null;
  const trims = trimsOf(garage, code, yearNumber);
  return { code, year: yearNumber, trim: trim && trims.includes(trim) ? trim : null };
}

export function rideLabel(garage: GarageData, ride: Ride): string {
  const model = findModel(garage, ride.code);
  const name = model ? `${model.make} ${model.name}` : ride.code;
  return `${ride.year} ${name}${ride.trim ? ` ${trimName(garage, ride.trim)}` : ""}`;
}

export function ridePath(ride: Ride): string {
  const base = `/parts/${encodeURIComponent(ride.code)}/${ride.year}`;
  return ride.trim ? `${base}?trim=${encodeURIComponent(ride.trim)}` : base;
}

/** Tags that mean "fits every sub-model of this ride's model and year". */
function wholeModelTags(garage: GarageData, ride: Ride): string[] {
  const tags = [`${ride.code}-${ride.year}`];
  const group = findModel(garage, ride.code)?.group;
  if (group) tags.push(`${group}-${ride.year}`);
  return tags;
}

/** Tags that fit only the given sub-model (its own tag and its width tag). */
function trimTags(garage: GarageData, ride: Ride, trim: string): string[] {
  const base = `${ride.code}-${ride.year}`;
  const group = findModel(garage, ride.code)?.group;
  const tags = [`${base}-${trim}`];
  if (group) tags.push(`${group}-${ride.year}-${trim}`);
  const width = garage.trim_widths?.[trim];
  if (width) tags.push(`${base}-${width}`);
  return tags;
}

export type FitResult =
  /** Fits this ride (every sub-model, or the one picked). */
  | { fit: "yes" }
  /** No sub-model picked, and the part fits only the listed sub-models. */
  | { fit: "some"; trims: string[] }
  | { fit: "universal" }
  /** The product has no fitment data at all. */
  | { fit: "unknown" }
  | { fit: "no" };

export function checkFit(garage: GarageData, ride: Ride, tags: readonly string[]): FitResult {
  if (tags.length === 0) return { fit: "unknown" };
  const tagSet = new Set(tags);
  if (wholeModelTags(garage, ride).some((tag) => tagSet.has(tag))) return { fit: "yes" };

  if (ride.trim) {
    if (trimTags(garage, ride, ride.trim).some((tag) => tagSet.has(tag))) return { fit: "yes" };
  } else {
    const all = trimsOf(garage, ride.code, ride.year);
    const fitting = all.filter((trim) => trimTags(garage, ride, trim).some((tag) => tagSet.has(tag)));
    if (fitting.length > 0) {
      return fitting.length === all.length ? { fit: "yes" } : { fit: "some", trims: fitting };
    }
  }

  return tagSet.has(UNIVERSAL_TAG) ? { fit: "universal" } : { fit: "no" };
}

// The saved ride travels in a small cookie so the server can render it.
export const RIDE_COOKIE = "koh_ride";

export function rideCookieValue(ride: Ride): string {
  return [ride.code, ride.year, ride.trim ?? ""].join(".");
}

export function rideFromCookie(garage: GarageData, cookieHeader: string | null): Ride | null {
  const match = cookieHeader?.match(/(?:^|;\s*)koh_ride=([^;]+)/);
  if (!match?.[1]) return null;
  const [code, year, trim] = decodeURIComponent(match[1]).split(".");
  return parseRide(garage, code, year, trim || null);
}

export function rideSetCookie(ride: Ride): string {
  const value = encodeURIComponent(rideCookieValue(ride));
  return `${RIDE_COOKIE}=${value}; Path=/; Max-Age=${60 * 60 * 24 * 60}; SameSite=Lax; Secure`;
}
