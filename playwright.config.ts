import { defineConfig, devices } from "@playwright/test";

const channel = process.env.PW_CHANNEL; // for example PW_CHANNEL=chrome

export default defineConfig({
  testDir: "e2e",
  // Tests start with every tab shown. e2e/import.spec.ts checks the short row.
  use: { baseURL: "http://localhost:3100", permissions: ["clipboard-read", "clipboard-write"], storageState: { cookies: [], origins: [{ origin: "http://localhost:3100", localStorage: [{ name: "proofbrief.tabs", value: "all" }] }] } },
  projects: [
    { name: "laptop", use: { ...devices["Desktop Chrome"], channel } },
    { name: "phone", use: { ...devices["Pixel 7"], channel } },
  ],
  webServer: [
    { command: "node e2e/fake-gemini.mjs", url: "http://localhost:4010/ready" },
    {
      command: "npm run build && npx next start -p 3100",
      url: "http://localhost:3100",
      timeout: 180_000,
      env: { GEMINI_API_KEY: "test", GEMINI_BASE_URL: "http://localhost:4010", RATE_LIMIT_PER_MINUTE: "1000" },
    },
  ],
});
