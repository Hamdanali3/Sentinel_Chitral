import { defineConfig } from "@playwright/test";

const port = 3100;

export default defineConfig({
  testDir: "tests",
  testMatch: "*.test.ts",
  reporter: "list",
  use: { baseURL: `http://localhost:${port}` },
  projects: [
    { name: "unit", testMatch: "engine.test.ts" },
    { name: "site", testMatch: "site.test.ts" },
  ],
  // the browser tests need a build first: npm run build
  webServer: process.argv.some((a) => a.includes("unit")) ? undefined : { command: `npx next start -p ${port}`, port, reuseExistingServer: true },
});
