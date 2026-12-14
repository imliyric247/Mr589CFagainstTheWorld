declare module "d3-geo" {
  export interface GeoProjection {
    (point: [number, number]): [number, number] | null;
    fitExtent(extent: [[number, number], [number, number]], object: unknown): this;
  }

  export interface GeoPath {
    (object: unknown): string | null;
    centroid(object: unknown): [number, number];
    bounds(object: unknown): [[number, number], [number, number]];
  }

  export function geoEqualEarth(): GeoProjection;
  export function geoPath(projection?: GeoProjection): GeoPath;
  export function geoGraticule10(): unknown;
  export function geoCentroid(object: unknown): [number, number];
  export function geoContains(object: unknown, point: [number, number]): boolean;
  export function geoArea(object: unknown): number;
}

declare module "topojson-client" {
  export function feature(
    topology: unknown,
    object: unknown,
  ): {
    features: Array<{
      type: "Feature";
      id?: string | number;
      properties: { name?: string } | null;
      geometry: { type: string; coordinates?: unknown } | null;
    }>;
  };
}

declare module "@/data/countries-50m.json" {
  const topology: {
    objects: {
      countries: unknown;
    };
  };
  export default topology;
}
