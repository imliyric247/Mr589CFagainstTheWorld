import { COUNTRIES, COUNTRY_BY_ID, type CountryRecord } from "@/data/metrics";

export type Seniority = "junior" | "mid" | "senior" | "staff";

export type Profile = {
  years: number;
  hoursPerWeek: number;
  seniority: Seniority;
  languages: number;
  shipped: number;
  homeId: string;
};

export type MetricId = "standing" | "density" | "salary" | "github" | "craft";

export const STORAGE_KEY = "standing-profile-v2";

export const SPREAD = 12;

export const DEFAULT_PROFILE: Profile = {
  years: 6,
  hoursPerWeek: 20,
  seniority: "mid",
  languages: 3,
  shipped: 8,
  homeId: "020",
};

export const LINKED = {
  handle: "imliyric247",
  name: "Mr589CF",
  since: "2020",
  languages: ["Python", "JavaScript", "HTML"],
  bots: [
    { name: "Choppy", note: "Coinbase price watcher" },
    { name: "Brez", note: "589 Academy" },
    { name: "Temporal", note: "Read-only snapshots" },
    { name: "Draconian", note: "Training system" },
  ],
};

export const SENIORITY: Record<Seniority, { label: string; points: number }> = {
  junior: { label: "Junior", points: 20 },
  mid: { label: "Mid-level", points: 38 },
  senior: { label: "Senior", points: 50 },
  staff: { label: "Staff", points: 64 },
};

export const RAMP = ["#1c3d36", "#24574b", "#2f7a64", "#5eaa92", "#a6ddcc", "#e7f6f1"] as const;

export const METRICS: {
  id: MetricId;
  short: string;
  label: string;
  hint: string;
  low: string;
  high: string;
}[] = [
  {
    id: "standing",
    short: "Standing",
    label: "Your standing",
    hint: "How you rank among developers there",
    low: "They rank higher",
    high: "You rank higher",
  },
  {
    id: "density",
    short: "Density",
    label: "Developer density",
    hint: "Software developers per 1,000 people",
    low: "Fewer",
    high: "More",
  },
  {
    id: "salary",
    short: "Pay",
    label: "Median pay",
    hint: "Illustrative median software salary, USD",
    low: "Lower",
    high: "Higher",
  },
  {
    id: "github",
    short: "GitHub",
    label: "Open source",
    hint: "GitHub users per million people",
    low: "Quieter",
    high: "Louder",
  },
  {
    id: "craft",
    short: "Craft",
    label: "Typical craft",
    hint: "Score of a typical developer in that country",
    low: "Lower",
    high: "Higher",
  },
];

export type ScorePart = { id: string; label: string; value: number; max: number };

export type ScoreResult = { total: number; parts: ScorePart[] };

const YEARS_MAX = 12;
const HOURS_MAX = 10;
const LANG_MAX = 8;
const SHIP_MAX = 8;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function scoreProfile(profile: Profile): ScoreResult {
  const years = clamp(profile.years / 14, 0, 1) * YEARS_MAX;
  const hours = clamp(profile.hoursPerWeek / 36, 0, 1) * HOURS_MAX;
  const languages = clamp((profile.languages - 1) / 5, 0, 1) * LANG_MAX;
  const shipped = clamp(profile.shipped / 20, 0, 1) * SHIP_MAX;
  const level = SENIORITY[profile.seniority];
  const parts: ScorePart[] = [
    { id: "level", label: "Level", value: level.points, max: SENIORITY.staff.points },
    { id: "years", label: "Years", value: years, max: YEARS_MAX },
    { id: "hours", label: "Hours", value: hours, max: HOURS_MAX },
    { id: "languages", label: "Languages", value: languages, max: LANG_MAX },
    { id: "shipped", label: "Shipped", value: shipped, max: SHIP_MAX },
  ];
  const total = clamp(
    parts.reduce((sum, part) => sum + part.value, 0),
    0,
    100,
  );
  return { total, parts };
}

export function normalCdf(z: number): number {
  const t = 1 / (1 + 0.3275911 * Math.abs(z));
  const poly =
    (((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t);
  const y = 1 - poly * Math.exp((-z * z) / 2);
  return z >= 0 ? y : 1 - y;
}

export function percentileAgainst(you: number, typical: number): number {
  return clamp(normalCdf((you - typical) / SPREAD), 0, 1);
}

export function worldPercentile(you: number): number {
  let below = 0;
  let total = 0;
  for (const country of COUNTRIES) {
    const weight = country.pop * country.devsPerThousand;
    if (weight <= 0) continue;
    below += weight * percentileAgainst(you, country.typicalScore);
    total += weight;
  }
  return total > 0 ? below / total : 0.5;
}

export function aheadPercent(percentile: number): number {
  return clamp(Math.round(percentile * 100), 1, 99);
}

export function ordinal(n: number): string {
  const mod100 = n % 100;
  const mod10 = n % 10;
  const suffix =
    mod100 >= 11 && mod100 <= 13
      ? "th"
      : mod10 === 1
        ? "st"
        : mod10 === 2
          ? "nd"
          : mod10 === 3
            ? "rd"
            : "th";
  return `${n}${suffix}`;
}

export function metricValue(country: CountryRecord, metric: MetricId, you: number): number {
  switch (metric) {
    case "standing":
      return percentileAgainst(you, country.typicalScore);
    case "density":
      return country.devsPerThousand;
    case "salary":
      return country.medianSalary;
    case "github":
      return country.githubPerMillion;
    case "craft":
      return country.typicalScore;
  }
}

export function unitInterval(metric: MetricId, value: number): number {
  switch (metric) {
    case "standing":
      return clamp(value, 0, 1);
    case "density":
      return clamp((Math.sqrt(value) - Math.sqrt(0.15)) / (Math.sqrt(15) - Math.sqrt(0.15)), 0, 1);
    case "salary":
      return clamp((Math.sqrt(value) - Math.sqrt(4000)) / (Math.sqrt(130000) - Math.sqrt(4000)), 0, 1);
    case "github":
      return clamp(
        (Math.log10(value + 20) - Math.log10(40)) / (Math.log10(7000) - Math.log10(40)),
        0,
        1,
      );
    case "craft":
      return clamp((value - 36) / (72 - 36), 0, 1);
  }
}

function mix(a: readonly number[], b: readonly number[], t: number): number[] {
  return a.map((channel, index) => Math.round(channel + (b[index] - channel) * t));
}

function hexToRgb(hex: string): number[] {
  const n = Number.parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function sampleRamp(t: number): string {
  const x = clamp(t, 0, 1) * (RAMP.length - 1);
  const index = Math.min(RAMP.length - 2, Math.floor(x));
  const [r, g, b] = mix(hexToRgb(RAMP[index]), hexToRgb(RAMP[index + 1]), x - index);
  return `rgb(${r} ${g} ${b})`;
}

export function rampGradient(): string {
  return `linear-gradient(90deg, ${RAMP.join(", ")})`;
}

export function fillFor(country: CountryRecord | undefined, metric: MetricId, you: number): string | null {
  if (!country) return null;
  return sampleRamp(unitInterval(metric, metricValue(country, metric, you)));
}

export function ranked(
  metric: MetricId,
  you: number,
): { country: CountryRecord; value: number }[] {
  return COUNTRIES.map((country) => ({
    country,
    value: metricValue(country, metric, you),
  })).sort((a, b) => b.value - a.value);
}

export function rankOf(id: string, metric: MetricId, you: number): { rank: number; total: number } {
  const rows = ranked(metric, you);
  return { rank: rows.findIndex((row) => row.country.id === id) + 1, total: rows.length };
}

export function worldMedianTypical(): number {
  const items = COUNTRIES.map((country) => ({
    value: country.typicalScore,
    weight: country.pop * country.devsPerThousand,
  }))
    .filter((item) => item.weight > 0)
    .sort((a, b) => a.value - b.value);
  const total = items.reduce((sum, item) => sum + item.weight, 0);
  let acc = 0;
  for (const item of items) {
    acc += item.weight;
    if (acc >= total / 2) return item.value;
  }
  return 50;
}

export function countriesAheadOf(you: number): number {
  return COUNTRIES.filter((country) => you > country.typicalScore).length;
}

export function closestPeers(you: number, count = 3): CountryRecord[] {
  return [...COUNTRIES]
    .filter((country) => country.pop > 400_000 && country.devsPerThousand >= 0.8)
    .sort(
      (a, b) =>
        Math.abs(a.typicalScore - you) - Math.abs(b.typicalScore - you) || b.pop - a.pop,
    )
    .slice(0, count);
}

export function bracket(you: number): { above: CountryRecord[]; below: CountryRecord[] } {
  const pool = COUNTRIES.filter((country) => country.pop > 1_000_000);
  const above = pool
    .filter((country) => country.typicalScore > you + 0.6)
    .sort((a, b) => a.typicalScore - b.typicalScore)
    .slice(0, 3);
  const below = pool
    .filter((country) => country.typicalScore < you - 0.6)
    .sort((a, b) => b.typicalScore - a.typicalScore)
    .slice(0, 3);
  return { above, below };
}

export function formatSalary(n: number): string {
  return `$${Math.round(n).toLocaleString("en-US")}`;
}

export function formatCompactSalary(n: number): string {
  if (n >= 1000) return `$${Math.round(n / 1000)}k`;
  return `$${Math.round(n)}`;
}

export function formatDensity(n: number): string {
  return n < 10 ? n.toFixed(2) : n.toFixed(1);
}

export function formatGithub(n: number): string {
  return Math.round(n).toLocaleString("en-US");
}

export function formatCompactCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 10_000) return `${Math.round(n / 1000)}k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return `${Math.round(n)}`;
}

export function developerCount(country: CountryRecord): number {
  return (country.pop * country.devsPerThousand) / 1000;
}

export function heroValue(metric: MetricId, value: number): { number: string; unit: string } {
  switch (metric) {
    case "standing": {
      const pct = aheadPercent(value);
      return { number: ordinal(pct), unit: "percentile here" };
    }
    case "density":
      return { number: formatDensity(value), unit: "developers / 1,000" };
    case "salary":
      return { number: formatCompactSalary(value), unit: "median pay" };
    case "github":
      return { number: formatGithub(value), unit: "GitHub users / million" };
    case "craft":
      return { number: `${Math.round(value)}`, unit: "typical score" };
  }
}

export function formatMetric(metric: MetricId, value: number): string {
  const hero = heroValue(metric, value);
  if (metric === "standing") return `${hero.number} percentile`;
  if (metric === "density") return `${hero.number} / 1,000`;
  return hero.number;
}

export function countryStory(you: number, country: CountryRecord, level: string): string {
  const gap = you - country.typicalScore;
  const pct = ordinal(aheadPercent(percentileAgainst(you, country.typicalScore)));
  const yours = Math.round(you);
  const theirs = Math.round(country.typicalScore);
  if (Math.abs(gap) < 2.5) {
    return `You and a typical developer in ${country.name} are nearly level — ${yours} against ${theirs}. You would sit around the ${pct} percentile there.`;
  }
  if (gap > 0) {
    return `A ${level} profile like yours scores ${yours}, ${Math.round(gap)} above a typical developer in ${country.name} (${theirs}). About the ${pct} percentile there.`;
  }
  return `A typical developer in ${country.name} scores ${theirs}, ${Math.round(-gap)} above you. You would land near the ${pct} percentile there.`;
}

export function worldStory(you: number, world: number, beat: number): string {
  return `Score ${Math.round(you)}. Ahead of ${aheadPercent(world)}% of developers in this model, and above the typical developer in ${beat} of ${COUNTRIES.length} countries.`;
}

export function isDefaultProfile(profile: Profile): boolean {
  return (
    profile.years === DEFAULT_PROFILE.years &&
    profile.hoursPerWeek === DEFAULT_PROFILE.hoursPerWeek &&
    profile.seniority === DEFAULT_PROFILE.seniority &&
    profile.languages === DEFAULT_PROFILE.languages &&
    profile.shipped === DEFAULT_PROFILE.shipped &&
    profile.homeId === DEFAULT_PROFILE.homeId
  );
}

export function sanitizeProfile(data: Partial<Profile> | null): Profile | null {
  if (!data) return null;
  const seniority = data.seniority;
  if (seniority !== "junior" && seniority !== "mid" && seniority !== "senior" && seniority !== "staff") {
    return null;
  }
  const homeId =
    typeof data.homeId === "string" && COUNTRY_BY_ID[data.homeId] ? data.homeId : DEFAULT_PROFILE.homeId;
  const num = (value: unknown, min: number, max: number, fallback: number) => {
    const n = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(n)) return fallback;
    return clamp(n, min, max);
  };
  return {
    seniority,
    homeId,
    years: num(data.years, 0, 40, DEFAULT_PROFILE.years),
    hoursPerWeek: num(data.hoursPerWeek, 0, 80, DEFAULT_PROFILE.hoursPerWeek),
    languages: Math.round(num(data.languages, 1, 12, DEFAULT_PROFILE.languages)),
    shipped: Math.round(num(data.shipped, 0, 80, DEFAULT_PROFILE.shipped)),
  };
}

export function readStoredProfile(): Profile | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return sanitizeProfile(JSON.parse(raw) as Partial<Profile>);
  } catch {
    return null;
  }
}

export function profileLine(profile: Profile): string {
  const home = COUNTRY_BY_ID[profile.homeId]?.name ?? "Unknown";
  return `${SENIORITY[profile.seniority].label} · ${profile.years} years · ${profile.hoursPerWeek} hrs/week · ${home}`;
}
