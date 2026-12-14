import { useMemo, useState } from "react";
import { COUNTRIES, COUNTRY_BY_ID, type CountryRecord } from "@/data/metrics";
import {
  aheadPercent,
  bracket,
  closestPeers,
  countriesAheadOf,
  countryStory,
  DEFAULT_PROFILE,
  developerCount,
  formatCompactCount,
  formatDensity,
  formatGithub,
  formatSalary,
  heroValue,
  isDefaultProfile,
  LINKED,
  METRICS,
  metricValue,
  profileLine,
  rankOf,
  ranked,
  scoreProfile,
  SENIORITY,
  SPREAD,
  worldMedianTypical,
  worldPercentile,
  worldStory,
  type MetricId,
  type Profile,
  type Seniority,
} from "@/lib/model";

type SidePanelProps = {
  profile: Profile;
  metric: MetricId;
  selected: { id: string; name: string } | null;
  onProfile: (profile: Profile) => void;
  onSelect: (id: string | null, name: string) => void;
  onFocus: (id: string, name: string) => void;
};

const chip =
  "h-11 rounded-full border border-line bg-surface px-3 text-left text-sm text-fg transition-colors duration-150 hover:bg-surface-2";

export function SidePanel({ profile, metric, selected, onProfile, onSelect, onFocus }: SidePanelProps) {
  const [editing, setEditing] = useState(false);
  const [query, setQuery] = useState("");
  const score = scoreProfile(profile);
  const you = score.total;
  const world = worldPercentile(you);
  const beat = countriesAheadOf(you);
  const median = worldMedianTypical();
  const metricMeta = METRICS.find((item) => item.id === metric) ?? METRICS[0];
  const country = selected ? COUNTRY_BY_ID[selected.id] : undefined;
  const level = SENIORITY[profile.seniority].label.toLowerCase();

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return [];
    return COUNTRIES.filter((country) => country.name.toLowerCase().includes(needle)).slice(0, 6);
  }, [query]);

  const leaders = useMemo(() => ranked(metric, you).slice(0, 5), [metric, you]);
  const peers = closestPeers(you);
  const nearby = bracket(you);

  function openCountry(country: CountryRecord) {
    setQuery("");
    onFocus(country.id, country.name);
  }

  return (
    <aside className="flex flex-col gap-6 border-line bg-bg p-5 sm:p-6 lg:min-h-0 lg:w-96 lg:overflow-y-auto lg:border-l">
      <section className="flex flex-col gap-3">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted">You</p>
            <p className="mt-1 font-display text-5xl leading-none text-accent num">{Math.round(you)}</p>
          </div>
          <p className="max-w-40 text-right text-sm text-fg">
            Ahead of {aheadPercent(world)}% worldwide
          </p>
        </div>
        <p className="text-sm text-muted">{profileLine(profile)}</p>
        {isDefaultProfile(profile) ? (
          <p className="text-sm text-fg">
            Linked from GitHub as {LINKED.handle}. Home base is Andorra. Weekly hours are an estimate.
          </p>
        ) : null}
        <ul className="flex flex-col gap-1">
          {LINKED.bots.map((bot) => (
            <li key={bot.name} className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-fg">{bot.name}</span>
              <span className="text-muted">{bot.note}</span>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className="h-11 rounded-lg bg-surface-2 text-sm font-medium text-fg transition-transform duration-150 ease-out active:scale-[0.96]"
          onClick={() => setEditing((open) => !open)}
          aria-expanded={editing}
        >
          {editing ? "Close profile" : "Make it yours"}
        </button>
        <div
          className="grid transition-[grid-template-rows] duration-300 ease-out"
          style={{ gridTemplateRows: editing ? "1fr" : "0fr" }}
        >
          <div className="overflow-hidden" inert={!editing}>
            <ProfileEditor
              profile={profile}
              parts={score.parts}
              onProfile={onProfile}
              onFocus={onFocus}
            />
          </div>
        </div>
      </section>

      <label className="block">
        <span className="sr-only">Find a country</span>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Find a country"
          className="h-11 w-full rounded-lg border border-line bg-surface px-3 text-sm text-fg placeholder:text-muted"
        />
        {query.trim() ? (
          <ul className="mt-2 overflow-hidden rounded-lg border border-line">
            {matches.length === 0 ? (
              <li className="px-3 py-3 text-sm text-muted">No country matches.</li>
            ) : (
              matches.map((country) => (
                <li key={country.id}>
                  <button
                    type="button"
                    className="flex h-11 w-full items-center justify-between gap-3 px-3 text-left text-sm hover:bg-surface-2"
                    onClick={() => openCountry(country)}
                  >
                    <span>{country.name}</span>
                    <span className="text-xs text-muted">{country.region}</span>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}
      </label>

      {country ? (
        <CountryDetail
          country={country}
          you={you}
          median={median}
          level={level}
          metric={metric}
          metricLabel={metricMeta.short}
          onBack={() => onSelect(null, "")}
        />
      ) : selected ? (
        <section className="flex flex-col gap-3">
          <p className="font-display text-3xl leading-none text-fg">{selected.name}</p>
          <p className="text-sm text-muted">
            This place is on the map, but it isn’t in the developer model. Pick a country with a
            working software population.
          </p>
          <button type="button" className={chip} onClick={() => onSelect(null, "")}>
            Back to the world
          </button>
        </section>
      ) : (
        <WorldDetail
          you={you}
          world={world}
          beat={beat}
          peers={peers}
          above={nearby.above}
          below={nearby.below}
          leaders={leaders}
          metric={metric}
          onOpen={openCountry}
        />
      )}

      <p className="text-xs leading-relaxed text-muted">
        Illustrative sample, not official statistics. Your score is level, then years, hours,
        languages, and what you’ve shipped. Developers in each country spread about {SPREAD} points
        either side of the typical score.
      </p>
    </aside>
  );
}

function ProfileEditor({
  profile,
  parts,
  onProfile,
  onFocus,
}: {
  profile: Profile;
  parts: { id: string; label: string; value: number; max: number }[];
  onProfile: (profile: Profile) => void;
  onFocus: (id: string, name: string) => void;
}) {
  function patch(partial: Partial<Profile>) {
    onProfile({ ...profile, ...partial });
  }

  return (
    <div className="flex flex-col gap-4 pt-4">
      <p className="text-sm text-muted">Level carries most of the score. The rest is a nudge.</p>
      <div className="grid grid-cols-4 gap-1 rounded-lg bg-surface-2 p-1" role="radiogroup" aria-label="Level">
        {(Object.keys(SENIORITY) as Seniority[]).map((id) => {
          const active = profile.seniority === id;
          return (
            <button
              key={id}
              type="button"
              role="radio"
              aria-checked={active}
              className={`h-11 rounded-md text-sm transition-colors duration-150 ${
                active ? "bg-bg text-fg" : "text-muted"
              }`}
              onClick={() => patch({ seniority: id })}
            >
              {SENIORITY[id].label === "Mid-level" ? "Mid" : SENIORITY[id].label}
            </button>
          );
        })}
      </div>
      <Slider
        label="Years writing code"
        min={0}
        max={28}
        value={profile.years}
        onChange={(years) => patch({ years })}
      />
      {profile.years > 14 ? (
        <p className="text-xs text-muted">Years past 14 stay at the same weight.</p>
      ) : null}
      <Slider
        label="Hours in a typical week"
        min={0}
        max={60}
        value={profile.hoursPerWeek}
        onChange={(hoursPerWeek) => patch({ hoursPerWeek })}
      />
      {profile.hoursPerWeek > 36 ? (
        <p className="text-xs text-muted">Hours past 36 don’t raise the score.</p>
      ) : null}
      <Slider
        label="Languages you use"
        min={1}
        max={8}
        value={profile.languages}
        onChange={(languages) => patch({ languages })}
      />
      <Slider
        label="Things you’ve shipped"
        min={0}
        max={40}
        value={profile.shipped}
        onChange={(shipped) => patch({ shipped })}
      />
      <label className="flex flex-col gap-2 text-sm">
        <span>Home country</span>
        <select
          value={profile.homeId}
          className="h-11 rounded-lg border border-line bg-surface-2 px-3 text-fg"
          onChange={(event) => {
            const homeId = event.target.value;
            patch({ homeId });
            const country = COUNTRY_BY_ID[homeId];
            if (country) onFocus(country.id, country.name);
          }}
        >
          {COUNTRIES.map((country) => (
            <option key={country.id} value={country.id}>
              {country.name}
            </option>
          ))}
        </select>
      </label>
      <ul className="flex flex-col gap-1">
        {parts.map((part) => (
          <li key={part.id} className="flex items-baseline justify-between text-xs">
            <span className="text-muted">{part.label}</span>
            <span className="num text-fg">
              {Math.round(part.value)}
              <span className="text-muted">/{part.max}</span>
            </span>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="h-11 text-sm text-muted underline-offset-2 hover:text-fg hover:underline"
        onClick={() => {
          onProfile(DEFAULT_PROFILE);
          const home = COUNTRY_BY_ID[DEFAULT_PROFILE.homeId];
          if (home) onFocus(home.id, home.name);
        }}
      >
        Reset the sample profile
      </button>
    </div>
  );
}

function Slider({
  label,
  min,
  max,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-2">
      <span className="flex items-baseline justify-between text-sm">
        <span>{label}</span>
        <span className="num text-muted">{value}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

function Meter({
  label,
  value,
  max,
  tone,
}: {
  label: string;
  value: number;
  max: number;
  tone: "you" | "country" | "world";
}) {
  const width = `${Math.max(2, Math.min(100, (value / max) * 100))}%`;
  const fill = tone === "you" ? "bg-accent" : tone === "country" ? "bg-teal" : "bg-fg/30";
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span className="min-w-0 truncate text-muted">{label}</span>
        <span className="num text-fg">{Math.round(value)}</span>
      </div>
      <div className="meter h-2 overflow-hidden rounded-full bg-surface-2">
        <span className={`block h-full rounded-full ${fill}`} style={{ width }} />
      </div>
    </div>
  );
}

function CountryDetail({
  country,
  you,
  median,
  level,
  metric,
  metricLabel,
  onBack,
}: {
  country: CountryRecord;
  you: number;
  median: number;
  level: string;
  metric: MetricId;
  metricLabel: string;
  onBack: () => void;
}) {
  const value = metricValue(country, metric, you);
  const hero = heroValue(metric, value);
  const place = rankOf(country.id, metric, you);
  const rows = [
    ["Developers / 1,000", formatDensity(country.devsPerThousand)],
    ["Median pay", formatSalary(country.medianSalary)],
    ["GitHub / million", formatGithub(country.githubPerMillion)],
    ["Typical score", `${Math.round(country.typicalScore)}`],
    ["Working developers", formatCompactCount(developerCount(country))],
  ];

  return (
    <section className="flex flex-col gap-4">
      <div>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">{country.region}</p>
        <h2 className="mt-1 font-display text-4xl leading-none text-fg">{country.name}</h2>
      </div>
      <div>
        <div className="flex items-end gap-2">
          <p className="font-display text-5xl leading-none text-fg">{hero.number}</p>
        </div>
        <p className="mt-1 text-sm text-muted">{hero.unit}</p>
        <p className="mt-1 text-sm text-muted">
          #{place.rank} of {place.total} on {metricLabel}
        </p>
      </div>
      <dl className="flex flex-col">
        {rows.map(([label, stat]) => (
          <div key={label} className="flex items-baseline justify-between gap-3 border-t border-line py-2 text-sm">
            <dt className="text-muted">{label}</dt>
            <dd className="num text-fg">{stat}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-widest text-muted">You, measured here</p>
        <Meter label="You" value={you} max={100} tone="you" />
        <Meter label={`Typical in ${country.name}`} value={country.typicalScore} max={100} tone="country" />
        <Meter label="World median" value={median} max={100} tone="world" />
        <p className="text-sm leading-relaxed text-fg">{countryStory(you, country, level)}</p>
      </div>
      <button type="button" className={chip} onClick={onBack}>
        Back to the world
      </button>
    </section>
  );
}

function WorldDetail({
  you,
  world,
  beat,
  peers,
  above,
  below,
  leaders,
  metric,
  onOpen,
}: {
  you: number;
  world: number;
  beat: number;
  peers: CountryRecord[];
  above: CountryRecord[];
  below: CountryRecord[];
  leaders: { country: CountryRecord; value: number }[];
  metric: MetricId;
  onOpen: (country: CountryRecord) => void;
}) {
  return (
    <>
      <section className="flex flex-col gap-3">
        <p className="text-xs font-medium uppercase tracking-widest text-muted">The world</p>
        <p className="text-sm leading-relaxed text-fg">{worldStory(you, world, beat)}</p>
        <div>
          <p className="text-sm text-muted">Closest to your score</p>
          <div className="mt-2 flex flex-col gap-2">
            {peers.map((country) => (
              <button key={country.id} type="button" className={chip} onClick={() => onOpen(country)}>
                {country.name}
                <span className="ml-2 text-muted num">{Math.round(country.typicalScore)}</span>
              </button>
            ))}
          </div>
        </div>
        <Bracket title="Still just ahead of you" countries={above} onOpen={onOpen} />
        <Bracket title="You just clear" countries={below} onOpen={onOpen} />
      </section>
      <section>
        <p className="text-xs font-medium uppercase tracking-widest text-muted">Highest on this metric</p>
        <ol className="mt-2">
          {leaders.map((row, index) => (
            <li key={row.country.id}>
              <button
                type="button"
                className="flex h-11 w-full items-center gap-3 text-left text-sm"
                onClick={() => onOpen(row.country)}
              >
                <span className="w-5 text-xs text-muted num">{index + 1}</span>
                <span className="flex-1 text-fg">{row.country.name}</span>
                <span className="text-muted num">{heroValue(metric, row.value).number}</span>
              </button>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}

function Bracket({
  title,
  countries,
  onOpen,
}: {
  title: string;
  countries: CountryRecord[];
  onOpen: (country: CountryRecord) => void;
}) {
  if (countries.length === 0) return null;
  return (
    <div>
      <p className="text-sm text-muted">{title}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {countries.map((country) => (
          <button key={country.id} type="button" className={chip} onClick={() => onOpen(country)}>
            {country.name}
          </button>
        ))}
      </div>
    </div>
  );
}
