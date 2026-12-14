import { useEffect, useState } from "react";
import { SidePanel } from "@/components/side-panel";
import { WorldMap } from "@/components/world-map";
import { COUNTRY_BY_ID } from "@/data/metrics";
import {
  aheadPercent,
  DEFAULT_PROFILE,
  METRICS,
  readStoredProfile,
  scoreProfile,
  STORAGE_KEY,
  worldPercentile,
  type MetricId,
  type Profile,
} from "@/lib/model";

export function AtlasApp() {
  const [metric, setMetric] = useState<MetricId>("standing");
  const [profile, setProfile] = useState<Profile>(DEFAULT_PROFILE);
  const [hydrated, setHydrated] = useState(false);
  const [selected, setSelected] = useState<{ id: string; name: string } | null>(null);
  const [fly, setFly] = useState<{ id: string; n: number } | null>(null);

  useEffect(() => {
    const stored = readStoredProfile();
    const next = stored ?? DEFAULT_PROFILE;
    if (stored) setProfile(stored);
    const home = COUNTRY_BY_ID[next.homeId];
    if (home) {
      setSelected({ id: home.id, name: home.name });
      setFly({ id: home.id, n: 1 });
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  }, [profile, hydrated]);

  const you = scoreProfile(profile).total;
  const pct = aheadPercent(worldPercentile(you));

  function focusCountry(id: string, name: string) {
    setSelected({ id, name });
    setFly({ id, n: Date.now() });
  }

  return (
    <div className="min-h-dvh bg-bg text-fg lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden">
      <header className="border-b border-line px-4 py-4 sm:px-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium uppercase tracking-widest text-muted">A programmer’s atlas</p>
            <h1 className="mt-1 font-display text-4xl leading-none text-fg">Standing</h1>
          </div>
          <div className="text-right">
            <p className="font-display text-4xl leading-none text-accent num">{Math.round(you)}</p>
            <p className="mt-1 text-xs text-muted">Ahead of {pct}% worldwide</p>
          </div>
        </div>
        <p className="mt-3 max-w-2xl text-sm text-muted">
          Compare yourself, as a programmer, to the rest of the world. Drag the map, switch the
          metric, then tune the profile until it is actually you.
        </p>
        <div
          role="radiogroup"
          aria-label="Map metric"
          className="scroll-none mt-4 flex gap-1 overflow-x-auto"
        >
          {METRICS.map((item) => {
            const active = item.id === metric;
            return (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={`h-11 shrink-0 rounded-full px-4 text-sm transition-colors duration-200 active:scale-[0.96] ${
                  active ? "bg-surface-2 text-fg ring-1 ring-line" : "text-muted hover:bg-surface hover:text-fg"
                }`}
                onClick={() => setMetric(item.id)}
              >
                {item.short}
              </button>
            );
          })}
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="relative min-h-96 flex-1 lg:min-h-0">
          <WorldMap
            profile={profile}
            metric={metric}
            selectedId={selected?.id ?? null}
            fly={fly}
            onSelect={(id, name) => setSelected(id ? { id, name } : null)}
            onFocus={focusCountry}
          />
        </div>
        <SidePanel
          profile={profile}
          metric={metric}
          selected={selected}
          onProfile={setProfile}
          onSelect={(id, name) => setSelected(id ? { id, name } : null)}
          onFocus={focusCountry}
        />
      </div>
    </div>
  );
}
