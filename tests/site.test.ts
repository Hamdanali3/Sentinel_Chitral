import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

/** Runs against a finished build, with no keys set. Works with and without the live forecast. */
const PAGES = ["/", "/map", "/history", "/glaciers", "/model", "/about", "/subscribe", "/admin/login", "/valley/golain"];
const LEVEL = /Low|Watch|Warning|Danger/;
const sample = readFileSync("public/sample-weather.csv", "utf8");
const upload = (page: Page, text: string) => page.locator("#csv").setInputFiles({ name: "mine.csv", mimeType: "text/csv", buffer: Buffer.from(text) });

test.describe.configure({ mode: "parallel" });

for (const path of PAGES) {
  test(`${path} loads cleanly on a computer and a phone`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(e.message));
    for (const width of [1280, 360]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCount(1);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
    }
    expect(errors).toEqual([]);
  });
}

test("the Today page lists the same levels as the API", async ({ page, request }) => {
  const { valleys } = await (await request.get("/api/risk")).json();
  expect(valleys).toHaveLength(8);
  await page.goto("/");
  for (const v of valleys) await expect(page.getByRole("listitem").filter({ hasText: v.id }).filter({ hasText: "Chitral" }).first()).toContainText(v.today.level);
  await page.getByRole("link", { name: /^Torkhow/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Torkhow");
});

test("a past day is replayed from measured weather", async ({ page }) => {
  await page.goto("/valley/torkhow");
  await page.getByLabel("Day", { exact: true }).fill("2024-07-31");
  await page.getByRole("button", { name: "Check this day" }).click();
  await expect(page.getByText(/A flood is on record: About 45 homes destroyed/)).toBeVisible();
  await expect(page.getByText(/Did the model learn from this day\? No/)).toBeVisible();
});

test("an uploaded file is scored, repeats exactly, and changes with its weather", async ({ page }) => {
  await page.goto("/model");
  const first = page.locator("#try table").last().locator("tbody tr").first();
  await upload(page, sample);
  await expect(page.getByText(/1 flood day and 106 calm days/)).toBeVisible();
  const before = await first.innerText();
  await page.reload();
  await upload(page, sample);
  await expect(first).toHaveText(before.replace(/\s+/g, " "), { useInnerText: true });
  await upload(page, sample.split("\n").map((l, i) => (i && l ? l.replace(/^([^,]+,[^,]+),[^,]+/, "$1,0") : l)).join("\n"));
  await expect(first).not.toHaveText(before.replace(/\s+/g, " "), { useInnerText: true });
  await upload(page, "date,valley\n2024-07-01,Golain");
  await expect(page.getByText("The file is missing these columns: rain_mm, temp_mean_c.")).toBeVisible();
});

test("the assistant answers from the data and gives the focus back", async ({ page, request }) => {
  const { valleys } = await (await request.get("/api/risk")).json();
  await page.goto("/");
  const open = page.getByRole("button", { name: "Ask a question" });
  await open.click();
  await page.getByLabel("Your question").fill("Is Golain safe today?");
  await page.keyboard.press("Enter");
  const answer = page.getByRole("region", { name: "Assistant" });
  await expect(answer).toContainText(`Golain is at ${valleys.find((v: { id: string }) => v.id === "Golain").today.level}`);
  await page.keyboard.press("Escape");
  await expect(open).toBeFocused();
});

test("the map draws and follows the valley list", async ({ page }) => {
  await page.goto("/map");
  const map = page.getByRole("region", { name: "Map of Chitral" });
  await expect(map).toHaveAttribute("data-ready", "true", { timeout: 20_000 });
  await page.getByLabel("Go to a valley").selectOption("Mastuj");
  await expect(page.getByRole("heading", { name: "Mastuj" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Open Mastuj" })).toHaveAttribute("href", "/valley/mastuj");
});

test("the flood list filters and links its sources", async ({ page }) => {
  await page.goto("/history");
  const rows = page.locator("tbody tr"), all = await rows.count();
  await page.getByLabel("Place").selectOption("Golain");
  await page.getByLabel("Kind of flood").selectOption("GLOF");
  await expect(rows).toHaveCount(2);
  expect(all).toBeGreaterThan(80);
  await expect(rows.first().getByRole("link")).toHaveAttribute("href", /^https:/);
});

test("a pushed alert is shown even when the message is damaged", async ({ page, context }) => {
  await context.grantPermissions(["notifications"]);
  await page.goto("/subscribe");
  const cdp = await context.newCDPSession(page);
  let registrationId = "";
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => { registrationId = registrations.at(-1)?.registrationId ?? registrationId; });
  await cdp.send("ServiceWorker.enable");
  await page.evaluate(async () => { await navigator.serviceWorker.register("/firebase-messaging-sw.js"); await navigator.serviceWorker.ready; });
  const push = (data: string) => cdp.send("ServiceWorker.deliverPushMessage", { origin: new URL(page.url()).origin, registrationId, data });
  const shown = () => page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).map((n) => [n.title, n.body, n.data.link]));
  await push(JSON.stringify({ data: { title: "Danger: flood risk in Golain", body: "Move up the slope.", link: "/valley/golain", tag: "a" } }));
  await expect.poll(shown).toContainEqual(["Danger: flood risk in Golain", "Move up the slope.", "/valley/golain"]);
  await push("not json");
  await expect.poll(shown).toContainEqual(["Flood alert for Chitral", "Open the site to see which valley is affected.", "/"]);
});

test("alerts explain what is missing, and protected routes stay shut", async ({ page, request }) => {
  await page.goto("/subscribe");
  await page.getByRole("button", { name: "Turn on alerts" }).click();
  await expect(page.getByText("Choose at least one valley.")).toBeVisible();
  await page.getByLabel("Golain").check();
  await page.getByRole("button", { name: "Turn on alerts" }).click();
  await expect(page.getByText("Alerts are not switched on for this site yet.")).toBeVisible();
  expect((await request.post("/api/alerts", { data: { valley: "ALL", riskLevel: "Danger", message: "x" } })).status()).toBe(401);
  expect((await request.get("/api/cron/alerts")).status()).toBe(401);
  expect((await request.get("/api/cron/alerts", { headers: { authorization: "Bearer undefined" } })).status()).toBe(401);
  expect((await request.post("/api/subscribe", { data: { token: "../admins/x", valleys: ["Golain"] } })).status()).toBe(400);
  await page.context().addCookies([{ name: "sentinel_session", value: "forged", url: page.url() }]);
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login$/);
});

test("facts are refused for things the project does not know", async ({ request }) => {
  expect((await request.get("/api/facts?topic=valley&valley=Swat")).status()).toBe(400);
  expect((await request.get("/api/facts?topic=replay&valley=Golain&date=2035-01-01")).status()).toBe(400);
  const facts = await (await request.get("/api/facts?topic=lakes")).json();
  expect(facts.lakes.filter((l: { change: string }) => /gone|smaller|larger/.test(l.change)).map((l: { valley: string }) => l.valley).sort()).toEqual(["Mastuj", "Yarkhun"]);
  expect((await (await request.get("/api/facts?topic=outlook")).text())).toMatch(LEVEL);
  expect((await request.get("/valley/swat")).status()).toBe(404);
});
