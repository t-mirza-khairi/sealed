import { defineConfig, devices } from "@playwright/test";

// Acceptance: naskah demo terhadap docker-compose penuh (docker-compose.e2e.yml, port 13000).
// Stack yang sudah jalan dipakai ulang; tiap run membuat Salinan Demo baru, jadi state lama tidak mengganggu.
export default defineConfig({
  testDir: "e2e",
  timeout: 120_000,
  expect: { timeout: 15_000 },
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: "http://localhost:13000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "docker compose -p sealed-e2e -f docker-compose.yml -f docker-compose.e2e.yml up --build",
    cwd: "../..",
    url: "http://localhost:13000/api/health",
    reuseExistingServer: true,
    timeout: 20 * 60_000,
    stdout: "ignore",
    stderr: "pipe",
  },
});
