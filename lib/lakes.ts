import type { Lake } from "./data";

const middle = (list: number[]) => list.toSorted((a, b) => a - b)[Math.floor(list.length / 2)];

export type LakeChange = { first: number; last: number; kind: "shrunk" | "grown" | "varies" | "steady"; text: string };

/**
 * Compare the first and last three summers. Silt, ice and shadow make small lakes look larger or smaller from one year
 * to the next, so a lake counts as changed only when its latest measurements also stand apart from the earlier ones.
 */
export function lakeChange({ areaKm2 }: Pick<Lake, "areaKm2">): LakeChange {
  const areas = Object.keys(areaKm2).sort().map((year) => areaKm2[year]);
  const first = middle(areas.slice(0, 3)), last = middle(areas.slice(-3)), ratio = last / first;
  const early = areas.slice(0, -3), late = areas.slice(-3);
  const above = late.reduce((n, a) => n + early.filter((b) => a > b).length, 0) / (early.length * late.length);
  const wobble = middle(areas.slice(1).map((a, i) => Math.abs(a - areas[i]))) / middle(areas);
  if (ratio < 0.7 && above <= 0.1) return { first, last, kind: "shrunk", text: ratio < 0.1 ? "Nearly gone" : `${Math.round((1 - ratio) * 100)}% smaller` };
  if (ratio > 1.3 && above >= 0.9) return { first, last, kind: "grown", text: `${Math.round((ratio - 1) * 100)}% larger` };
  return { first, last, ...(wobble > 0.15 || Math.abs(ratio - 1) > 0.3 ? { kind: "varies" as const, text: "Varies from year to year" } : { kind: "steady" as const, text: "About the same" }) };
}

export const hectares = (km2: number) => {
  const h = km2 * 100;
  return h >= 10 ? Math.round(h).toLocaleString("en-GB") : h.toFixed(1);
};
