import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { geoArea, geoCentroid, geoContains, geoEqualEarth, geoGraticule10, geoPath } from "d3-geo";
import { feature } from "topojson-client";
import { LocateFixed, Minus, Plus, RotateCcw } from "lucide-react";
import atlas from "@/data/countries-50m.json";
import { COUNTRY_BY_ID } from "@/data/metrics";
import {
  fillFor,
  formatMetric,
  METRICS,
  metricValue,
  rampGradient,
  scoreProfile,
  type MetricId,
  type Profile,
} from "@/lib/model";

type GeoFeature = {
  type: "Feature";
  id?: string | number;
  properties: { name?: string } | null;
  geometry: { type: string; coordinates?: unknown } | null;
};

type DrawnCountry = {
  key: string;
  id: string | null;
  name: string;
  d: string;
  centroid: [number, number];
  bounds: [[number, number], [number, number]];
};

type View = { x: number; y: number; k: number };

type WorldMapProps = {
  profile: Profile;
  metric: MetricId;
  selectedId: string | null;
  fly: { id: string; n: number } | null;
  onSelect: (id: string | null, name: string) => void;
  onFocus: (id: string, name: string) => void;
};

const iconButton =
  "flex h-11 w-11 items-center justify-center rounded-lg border border-line bg-surface text-fg transition-transform duration-150 ease-out hover:bg-surface-2 active:scale-[0.96]";

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function clampView(view: View, width: number, height: number): View {
  const k = clamp(view.k, 1, 14);
  return {
    k,
    x: clamp(view.x, width * 0.18 - width * k, width * 0.82),
    y: clamp(view.y, height * 0.18 - height * k, height * 0.82),
  };
}

function labelPoint(country: GeoFeature): [number, number] {
  if (!country.geometry) return [0, 0];
  const center = geoCentroid(country);
  if (Number.isFinite(center[0]) && geoContains(country, center)) return center;
  if (country.geometry.type !== "MultiPolygon" || !Array.isArray(country.geometry.coordinates)) {
    return center;
  }
  let best: unknown = null;
  let bestArea = -1;
  for (const coords of country.geometry.coordinates) {
    const piece = {
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: coords },
    };
    const area = geoArea(piece);
    if (area > bestArea) {
      bestArea = area;
      best = piece;
    }
  }
  return best ? geoCentroid(best) : center;
}

function displayName(id: string | null, fallback: string): string {
  if (id && COUNTRY_BY_ID[id]) return COUNTRY_BY_ID[id].name;
  return fallback;
}

export function WorldMap({ profile, metric, selectedId, fly, onSelect, onFocus }: WorldMapProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const worldRef = useRef<SVGGElement>(null);
  const pinRef = useRef<SVGGElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [hoverId, setHoverId] = useState<string | null>(null);
  const [grabbing, setGrabbing] = useState(false);

  const sizeRef = useRef(size);
  sizeRef.current = size;
  const view = useRef<View>({ x: 0, y: 0, k: 1 });
  const pinCentroid = useRef<[number, number] | null>(null);
  const moved = useRef(0);
  const raf = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number } | null>(null);
  const pinch = useRef<{ dist: number } | null>(null);
  const pointer = useRef({ x: 0, y: 0 });
  const onSelectRef = useRef(onSelect);
  const onFocusRef = useRef(onFocus);
  onSelectRef.current = onSelect;
  onFocusRef.current = onFocus;

  const you = scoreProfile(profile).total;
  const metricMeta = METRICS.find((item) => item.id === metric) ?? METRICS[0];

  const geom = useMemo(() => {
    if (!size) return null;
    const projection = geoEqualEarth();
    projection.fitExtent(
      [
        [12, 12],
        [size.w - 12, size.h - 12],
      ],
      { type: "Sphere" },
    );
    const path = geoPath(projection);
    const collection = feature(atlas, atlas.objects.countries);
    const countries: DrawnCountry[] = collection.features.map((raw, index) => {
      const id = raw.id == null ? null : String(raw.id).padStart(3, "0");
      const fallback = raw.properties?.name ?? "Unknown";
      const name = displayName(id, fallback);
      const lonLat = labelPoint(raw);
      const projected = projection(lonLat);
      const centroid: [number, number] =
        projected && Number.isFinite(projected[0]) && Number.isFinite(projected[1])
          ? projected
          : path.centroid(raw);
      return {
        key: id ?? `x-${index}`,
        id,
        name,
        d: path(raw) ?? "",
        centroid,
        bounds: path.bounds(raw),
      };
    });
    return {
      sphere: path({ type: "Sphere" }) ?? "",
      graticule: path(geoGraticule10()) ?? "",
      countries,
    };
  }, [size]);

  const geomRef = useRef(geom);
  geomRef.current = geom;

  const home = geom?.countries.find((country) => country.id === profile.homeId);
  pinCentroid.current = home?.centroid ?? null;

  const hover = geom?.countries.find((country) => country.key === hoverId) ?? null;
  const hoverRecord = hover?.id ? COUNTRY_BY_ID[hover.id] : undefined;

  function apply() {
    const current = view.current;
    worldRef.current?.setAttribute(
      "transform",
      `translate(${current.x} ${current.y}) scale(${current.k})`,
    );
    const pin = pinRef.current;
    const centroid = pinCentroid.current;
    if (!pin) return;
    if (!centroid || !Number.isFinite(centroid[0]) || !Number.isFinite(centroid[1])) {
      pin.style.opacity = "0";
      return;
    }
    pin.style.opacity = "1";
    pin.setAttribute(
      "transform",
      `translate(${current.x + current.k * centroid[0]} ${current.y + current.k * centroid[1]})`,
    );
  }

  const applyRef = useRef(apply);
  applyRef.current = apply;

  function cancelTween() {
    cancelAnimationFrame(raf.current);
  }

  function tweenTo(target: View) {
    const sizeNow = sizeRef.current;
    if (!sizeNow) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const from = { ...view.current };
    const start = performance.now();
    const duration = reduce ? 0 : 340;
    cancelTween();
    const step = (now: number) => {
      const t = duration === 0 ? 1 : Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - t) ** 3;
      view.current = clampView(
        {
          x: from.x + (target.x - from.x) * eased,
          y: from.y + (target.y - from.y) * eased,
          k: from.k + (target.k - from.k) * eased,
        },
        sizeNow.w,
        sizeNow.h,
      );
      applyRef.current();
      if (t < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
  }

  const tweenRef = useRef(tweenTo);
  tweenRef.current = tweenTo;

  function zoomAt(sx: number, sy: number, nextK: number) {
    const sizeNow = sizeRef.current;
    if (!sizeNow) return;
    const current = view.current;
    const k = clamp(nextK, 1, 14);
    const px = (sx - current.x) / current.k;
    const py = (sy - current.y) / current.k;
    view.current = clampView({ x: sx - px * k, y: sy - py * k, k }, sizeNow.w, sizeNow.h);
    applyRef.current();
  }

  function zoomBy(factor: number) {
    const sizeNow = sizeRef.current;
    if (!sizeNow) return;
    const current = view.current;
    const cx = sizeNow.w / 2;
    const cy = sizeNow.h / 2;
    const k = clamp(current.k * factor, 1, 14);
    const px = (cx - current.x) / current.k;
    const py = (cy - current.y) / current.k;
    tweenRef.current(clampView({ x: cx - px * k, y: cy - py * k, k }, sizeNow.w, sizeNow.h));
  }

  function resetView() {
    tweenRef.current({ x: 0, y: 0, k: 1 });
  }

  function flyTo(id: string) {
    const sizeNow = sizeRef.current;
    const drawn = geomRef.current?.countries.find((country) => country.id === id);
    if (!sizeNow || !drawn) return;
    const [[x0, y0], [x1, y1]] = drawn.bounds;
    const dx = x1 - x0;
    const dy = y1 - y0;
    if (!Number.isFinite(dx) || !Number.isFinite(dy) || dx < 1 || dy < 1) return;
    const k = clamp(Math.min(sizeNow.w / dx, sizeNow.h / dy) * 0.62, 1.35, 12);
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    tweenRef.current(
      clampView(
        { k, x: sizeNow.w / 2 - cx * k, y: sizeNow.h / 2 - cy * k },
        sizeNow.w,
        sizeNow.h,
      ),
    );
  }

  const api = useRef({ zoomBy, resetView, flyTo });
  api.current = { zoomBy, resetView, flyTo };

  function placeTip() {
    const tip = tipRef.current;
    const box = boxRef.current;
    if (!tip || !box) return;
    const width = tip.offsetWidth || 224;
    const height = tip.offsetHeight || 88;
    let left = pointer.current.x + 16;
    let top = pointer.current.y + 16;
    if (left + width > box.clientWidth - 8) left = pointer.current.x - width - 14;
    if (top + height > box.clientHeight - 8) top = pointer.current.y - height - 14;
    left = Math.max(8, left);
    top = Math.max(8, top);
    tip.style.transform = `translate(${left}px, ${top}px)`;
  }

  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const measure = () => {
      const rect = box.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      setSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    cancelAnimationFrame(raf.current);
    view.current = { x: 0, y: 0, k: 1 };
    applyRef.current();
  }, [geom]);

  useEffect(() => {
    applyRef.current();
  }, [profile.homeId, geom]);

  useEffect(() => {
    if (!fly) return;
    api.current.flyTo(fly.id);
  }, [fly]);

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      cancelAnimationFrame(raf.current);
      const rect = svg.getBoundingClientRect();
      zoomAt(event.clientX - rect.left, event.clientY - rect.top, view.current.k * Math.exp(-event.deltaY * 0.00115));
    };
    svg.addEventListener("wheel", onWheel, { passive: false });
    return () => svg.removeEventListener("wheel", onWheel);
  }, [size]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      }
      if (event.key === "+" || event.key === "=") api.current.zoomBy(1.35);
      if (event.key === "-" || event.key === "_") api.current.zoomBy(1 / 1.35);
      if (event.key === "0") api.current.resetView();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  useLayoutEffect(() => {
    if (hover) placeTip();
  }, [hoverId, hover]);

  function localPoint(event: ReactPointerEvent): { x: number; y: number } {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  }

  function onPointerDown(event: ReactPointerEvent<SVGSVGElement>) {
    svgRef.current?.setPointerCapture(event.pointerId);
    const point = localPoint(event);
    pointers.current.set(event.pointerId, point);
    cancelTween();
    if (pointers.current.size === 1) {
      drag.current = point;
      pinch.current = null;
      moved.current = 0;
      setGrabbing(true);
      return;
    }
    const pts = [...pointers.current.values()];
    pinch.current = { dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) };
    drag.current = null;
  }

  function onPointerMove(event: ReactPointerEvent<SVGSVGElement>) {
    const point = localPoint(event);
    pointer.current = point;
    if (hoverId) placeTip();
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, point);
    if (pointers.current.size >= 2 && pinch.current) {
      const pts = [...pointers.current.values()];
      const dist = Math.max(8, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
      const mid = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
      const factor = dist / pinch.current.dist;
      pinch.current = { dist };
      moved.current = 24;
      zoomAt(mid.x, mid.y, view.current.k * factor);
      return;
    }
    if (!drag.current || pointers.current.size !== 1) return;
    const dx = point.x - drag.current.x;
    const dy = point.y - drag.current.y;
    drag.current = point;
    moved.current += Math.abs(dx) + Math.abs(dy);
    const sizeNow = sizeRef.current;
    if (!sizeNow) return;
    view.current = clampView(
      { x: view.current.x + dx, y: view.current.y + dy, k: view.current.k },
      sizeNow.w,
      sizeNow.h,
    );
    applyRef.current();
  }

  function onPointerUp(event: ReactPointerEvent<SVGSVGElement>) {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinch.current = null;
    if (pointers.current.size === 0) {
      drag.current = null;
      setGrabbing(false);
      return;
    }
    const only = [...pointers.current.values()][0];
    if (only) drag.current = only;
  }

  const tooltipValue = hoverRecord ? formatMetric(metric, metricValue(hoverRecord, metric, you)) : null;

  return (
    <div ref={boxRef} className="relative h-full min-h-96 w-full bg-ocean">
      {size && geom ? (
        <svg
          ref={svgRef}
          width={size.w}
          height={size.h}
          viewBox={`0 0 ${size.w} ${size.h}`}
          className={`map-surface h-full w-full ${grabbing ? "cursor-grabbing" : "cursor-grab"}`}
          role="img"
          aria-label="World map. Drag to pan, scroll to zoom, click a country to compare."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerLeave={() => setHoverId(null)}
        >
          <g ref={worldRef}>
            <path
              d={geom.sphere}
              className="fill-ocean stroke-line"
              strokeWidth={1}
              vectorEffect="non-scaling-stroke"
              onClick={() => {
                if (moved.current > 5) return;
                onSelectRef.current(null, "");
              }}
              onDoubleClick={() => api.current.resetView()}
            />
            <path
              d={geom.graticule}
              fill="none"
              className="stroke-line"
              strokeWidth={0.6}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
              opacity={0.55}
            />
            {geom.countries.map((country) => {
              const record = country.id ? COUNTRY_BY_ID[country.id] : undefined;
              const fill = fillFor(record, metric, you);
              const selected = country.id != null && country.id === selectedId;
              const hovered = country.key === hoverId;
              return (
                <path
                  key={country.key}
                  d={country.d}
                  className={`country${hovered ? " is-hover" : ""}${selected ? " is-selected" : ""}`}
                  style={fill ? { fill } : undefined}
                  onPointerEnter={() => setHoverId(country.key)}
                  onClick={(event) => {
                    event.stopPropagation();
                    if (moved.current > 5) return;
                    onSelectRef.current(country.id ?? country.key, country.name);
                  }}
                  onDoubleClick={(event) => {
                    event.stopPropagation();
                    if (country.id) onFocusRef.current(country.id, country.name);
                  }}
                >
                  <title>{country.name}</title>
                </path>
              );
            })}
          </g>
          <g ref={pinRef} className="pin-mark" pointerEvents="none">
            <circle r={8} className="pin-ring fill-accent" />
            <circle r={5} className="fill-accent" stroke="var(--color-bg)" strokeWidth={2} />
          </g>
        </svg>
      ) : null}

      <div
        ref={tipRef}
        className={`pointer-events-none absolute left-0 top-0 z-20 w-56 rounded-lg border border-line bg-surface px-3 py-2 transition-opacity duration-150 ${
          hover ? "opacity-100" : "opacity-0"
        }`}
      >
        {hover ? (
          <>
            <p className="text-sm font-medium text-fg">{hover.name}</p>
            <p className="text-xs text-muted">{metricMeta.label}</p>
            <p className="mt-1 font-display text-2xl leading-none text-fg">
              {hoverRecord ? tooltipValue : "No sample"}
            </p>
          </>
        ) : null}
      </div>

      <div className="pointer-events-none absolute left-3 top-3 w-52 rounded-lg border border-line bg-surface px-3 py-3">
        <p className="text-sm font-medium text-fg">{metricMeta.label}</p>
        <p className="mt-1 text-xs leading-snug text-muted">{metricMeta.hint}</p>
        <div className="mt-3 h-2 rounded-full" style={{ background: rampGradient() }} />
        <div className="mt-1 flex justify-between text-xs text-muted">
          <span>{metricMeta.low}</span>
          <span>{metricMeta.high}</span>
        </div>
      </div>

      <div className="absolute right-3 top-3 flex flex-col gap-2">
        <button type="button" className={iconButton} aria-label="Zoom in" onClick={() => api.current.zoomBy(1.35)}>
          <Plus className="size-4" />
        </button>
        <button type="button" className={iconButton} aria-label="Zoom out" onClick={() => api.current.zoomBy(1 / 1.35)}>
          <Minus className="size-4" />
        </button>
        <button type="button" className={iconButton} aria-label="Reset view" onClick={() => api.current.resetView()}>
          <RotateCcw className="size-4" />
        </button>
        <button
          type="button"
          className={iconButton}
          aria-label="Find your country"
          onClick={() => {
            const record = COUNTRY_BY_ID[profile.homeId];
            if (!record) return;
            onFocusRef.current(record.id, record.name);
          }}
        >
          <LocateFixed className="size-4" />
        </button>
      </div>
    </div>
  );
}
