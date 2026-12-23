import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { parseCsv } from "../lib/csv";
import { isFresh, predict, type Day, type Model } from "../lib/engine";
import { auc, evaluate } from "../lib/evaluate";
import type { Valley } from "../lib/valleys";

const model = JSON.parse(readFileSync("data/model.json", "utf8")) as Model;
const metrics = JSON.parse(readFileSync("data/metrics.json", "utf8"));
const archive = async (valley: string): Promise<Day[]> =>
  parseCsv(readFileSync(`data/weather/${valley}.csv`, "utf8")).map((r) => ({ date: r.date, rain: Number(r.rain_mm), temp: Number(r.temp_mean_c) }));

test("gives the same chance as the Python model on real days", async () => {
  const fixture = JSON.parse(readFileSync("tests/engine-fixture.json", "utf8")) as { valley: string; date: string; chance: number }[];
  expect(fixture.length).toBe(80);
  for (const valley of new Set(fixture.map((f) => f.valley))) {
    const found = new Map(predict(await archive(valley), model, model.normals[valley]).map((p) => [p.date, p]));
    for (const f of fixture.filter((x) => x.valley === valley)) {
      expect(Math.abs(found.get(f.date)!.chance / f.chance - 1), `${valley} ${f.date}`).toBeLessThan(1e-6);
    }
  }
});

test("reproduces the published level of every test flood in the eight valleys", async () => {
  for (const flood of metrics.testFloods.filter((f: { site: string }) => f.site in { Bumburet: 1, Rumbur: 1, Birir: 1, Reshun: 1, Mastuj: 1, Yarkhun: 1, Torkhow: 1, Golain: 1 })) {
    const p = predict(await archive(flood.site), model, model.normals[flood.site]).find((x) => x.date === flood.date)!;
    expect(p.level, `${flood.site} ${flood.date}`).toBe(flood.level);
  }
});

test("the test years were never used for training", () => {
  expect(model.trainedOn[1] < metrics.split.testStart).toBe(true);
  expect(metrics.split.train.to < metrics.split.test.from).toBe(true);
  const share = metrics.split.test.siteDays / (metrics.split.train.siteDays + metrics.split.test.siteDays);
  expect(share).toBeGreaterThan(0.195);
  expect(share).toBeLessThan(0.205);
});

const file = (rows: string[], head = "date,valley,rain_mm,temp_mean_c,flood") => [head, ...rows].join("\n");
const run = (text: string) => evaluate(text, model, archive as (v: Valley) => Promise<Day[]>);

test("scores a supplied file, and gives the same answer twice", async () => {
  const rows = (await archive("Torkhow")).filter((d) => d.date >= "2024-06-01" && d.date <= "2024-08-31")
    .map((d) => `${d.date},Torkhow,${d.rain},${d.temp},${d.date === "2024-07-31" ? 1 : 0}`);
  const first = await run(file(rows));
  expect(first.rows).toHaveLength(92);
  expect(first.problems).toEqual([]);
  expect(first.filledFromArchive).toBe(29);
  expect(first.score).toMatchObject({ floods: 1, calmDays: 91 });
  expect(first.score!.levels.find((l) => l.level === "Danger")!.caught).toBe(1);
  expect(first.rows.find((r) => r.date === "2024-07-31")!.level).toBe("Danger");
  expect(await run(file([...rows].reverse()))).toEqual(first);
});

test("different weather gives a different result", async () => {
  const [dry, wet] = await Promise.all(["0,8", "60,14"].map((w) => run(file([`2021-07-20,Reshun,${w},`]))));
  expect(wet.rows[0].chance).toBeGreaterThan(dry.rows[0].chance * 2);
});

test("explains unusable input instead of guessing", async () => {
  await expect(run(file(["2024-07-31,Reshun,3"], "date,valley,rain_mm"))).rejects.toThrow("missing this column: temp_mean_c");
  await expect(run("")).rejects.toThrow("no rows");
  const mixed = await run(file(["31/07/2024,Reshun,1,2,", "2024-07-31,Lahore,1,2,", "2024-07-31,Reshun,-5,2,", "2024-07-31,Reshun,,2,", "2024-07-31,Reshun,1,2,", "2024-07-31,Reshun,9,2,", "2035-01-01,Reshun,1,2,"]));
  expect(mixed.rows).toHaveLength(1);
  expect(mixed.problems.join(" ")).toContain("not one of the eight valleys");
  expect(mixed.problems.join(" ")).toContain("1 day has no result");
  expect(mixed.score).toBeNull();
});

test("ranks floods against calm days correctly", () => {
  const r = (chance: number, flood: boolean) => ({ chance, flood });
  expect(auc([r(0.9, true), r(0.1, false), r(0.9, false)])).toBe(0.75);
  expect(auc([r(0.9, true)])).toBeNull();
});

test("an old forecast is not fresh enough to alert on", () => {
  const now = Date.parse("2026-08-02T02:00:00Z");
  expect(isFresh("2026-08-01T00:00Z", now)).toBe(true);
  expect(isFresh("2026-07-31T12:00Z", now)).toBe(false);
  expect(isFresh("not a date", now)).toBe(false);
});
