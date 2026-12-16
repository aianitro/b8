// Places (PL1) — the two d3-geo projections `placesMap.test.ts` compares the runtime projection
// against, typed by hand. d3-geo ships no types and `@types/d3-geo` is not a dependency of this repo
// (SPEC.md Non-goals allow exactly four new devDependencies). d3-geo is for the generator and tests
// only; no runtime file may import it (acceptance #24).

declare module 'd3-geo' {
  interface GeoProjection {
    (point: [number, number]): [number, number] | null;
    scale(k: number): GeoProjection;
    translate(t: [number, number]): GeoProjection;
  }
  export function geoEqualEarth(): GeoProjection;
  export function geoAlbersUsa(): GeoProjection;
}
