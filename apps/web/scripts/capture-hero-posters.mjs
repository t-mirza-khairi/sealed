import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = join(HERE, "..");
const OUT_DIR = join(WEB_ROOT, "public", "hero-posters");
const PORT = Number(process.env.PORT || 3100);
const BASE_URL = process.env.BASE_URL || `http://localhost:${PORT}`;
const CDP_PORT = Number(process.env.CDP_PORT || 9231);

function findChrome() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const knownPaths = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Brave Browser.app/Contents/MacOS/Brave Browser",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    join(process.env.LOCALAPPDATA || "", "Google", "Chrome", "Application", "chrome.exe"),
  ];
  for (const p of knownPaths) {
    if (p && existsSync(p)) return p;
  }
  for (const bin of ["google-chrome", "chromium", "chromium-browser"]) {
    const res = spawnSync("which", [bin], { encoding: "utf8" });
    if (res.status === 0 && res.stdout.trim()) return res.stdout.trim();
  }
  throw new Error("Browser Chromium/Chrome tidak ditemukan. Setel CHROME_PATH.");
}

async function waitForHttp(url, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url);
      if (res.ok || res.status === 404) return;
    } catch {
      // tunggu server siap
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`Server tidak merespons di ${url}`);
}

async function isServerRunning(url) {
  try {
    const res = await fetch(url);
    return res.status < 500;
  } catch {
    return false;
  }
}

async function connectCdp(cdpUrl, timeoutMs = 15_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${cdpUrl}/json/list`);
      const targets = await res.json();
      const page = targets.find((t) => t.type === "page");
      if (page?.webSocketDebuggerUrl) {
        const ws = new WebSocket(page.webSocketDebuggerUrl);
        await new Promise((resolve, reject) => {
          ws.addEventListener("open", resolve, { once: true });
          ws.addEventListener("error", reject, { once: true });
        });
        let seq = 1;
        const pending = new Map();
        ws.addEventListener("message", (ev) => {
          const msg = JSON.parse(ev.data);
          if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            if (msg.error) reject(new Error(msg.error.message));
            else resolve(msg.result);
          }
        });
        const send = (method, params = {}) =>
          new Promise((resolve, reject) => {
            const id = seq++;
            pending.set(id, { resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
          });
        return { ws, send };
      }
    } catch {
      // tunggu CDP siap
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error("Chrome CDP tidak merespons");
}

async function main() {
  const chromePath = findChrome();
  mkdirSync(OUT_DIR, { recursive: true });

  let serverProc = null;
  if (!(await isServerRunning(`${BASE_URL}/hero-poster?step=0`))) {
    console.log(`Menjalankan next dev di ${BASE_URL}...`);
    serverProc = spawn("npx", ["next", "dev", "-p", String(PORT)], {
      cwd: WEB_ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      shell: process.platform === "win32",
    });
    await waitForHttp(`${BASE_URL}/hero-poster?step=0`, 45_000);
  }

  const userDataDir = join(tmpdir(), `sealed-poster-chrome-${process.pid}`);
  const chromeProc = spawn(
    chromePath,
    [
      "--headless=new",
      `--remote-debugging-port=${CDP_PORT}`,
      "--no-first-run",
      "--no-default-browser-check",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  try {
    const { ws, send } = await connectCdp(`http://127.0.0.1:${CDP_PORT}`);
    await send("Page.enable");
    await send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });

    let totalBytes = 0;
    await send("Emulation.setEmulatedMedia", {
      features: [{ name: "prefers-color-scheme", value: "light" }],
    });

    // Poster tahap 1 untuk desktop ditangkap pada rasio widescreen 1600x900 (scale=1.35) agar memenuhi viewport desktop penuh tanpa tepi terpotong.
    const jobs = [
      ...Array.from({ length: 11 }, (_, step) => ({
        step,
        variant: "mobile",
        filename: `step-${String(step + 1).padStart(2, "0")}-light.webp`,
      })),
      { step: 0, variant: "desktop", filename: "step-01-desktop-light.webp" },
    ];

    // POSTER_VARIANT=desktop menangkap ulang hanya poster desktop tanpa menyentuh 11 poster mobile.
    let activeVariant = null;
    for (const { step, variant, filename } of jobs.filter((j) => !process.env.POSTER_VARIANT || j.variant === process.env.POSTER_VARIANT)) {
      if (variant !== activeVariant) {
        activeVariant = variant;
        await send(
          "Emulation.setDeviceMetricsOverride",
          variant === "desktop"
            ? { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false }
            : { width: 880, height: 560, deviceScaleFactor: 1.5, mobile: false },
        );
      }
      await send("Page.navigate", { url: `${BASE_URL}/hero-poster?step=${step}&variant=${variant}` });
      await send("Runtime.evaluate", {
        expression: `new Promise((resolve, reject) => {
          const deadline = Date.now() + 15000;
          const tick = () => {
            if (window.__heroPosterReady === true) {
              setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(() => {
                // Singkirkan badge Next.js DevTools agar tidak ikut tertangkap ke poster.
                document.querySelectorAll("nextjs-portal").forEach((el) => el.remove());
                resolve();
              })), 700);
              return;
            }
            if (Date.now() > deadline) return reject(new Error("timeout waiting __heroPosterReady"));
            setTimeout(tick, 50);
          };
          tick();
        })`,
        awaitPromise: true,
      });

      const { data } = await send("Page.captureScreenshot", {
        format: "webp",
        quality: 90,
        omitBackground: true,
      });
      const buf = Buffer.from(data, "base64");
      const header = buf.subarray(0, 4).toString("ascii");
      const format = buf.subarray(8, 12).toString("ascii");
      if (header !== "RIFF" || format !== "WEBP") {
        throw new Error(`Invalid WebP output for ${filename}`);
      }
      writeFileSync(join(OUT_DIR, filename), buf);
      totalBytes += buf.length;
      console.log(`${filename}: ${(buf.length / 1024).toFixed(1)} kB`);
    }
    console.log(`Total poster: ${(totalBytes / 1024).toFixed(1)} kB`);
    ws.close();
  } finally {
    chromeProc.kill();
    if (serverProc) serverProc.kill();
    try {
      rmSync(userDataDir, { recursive: true, force: true });
    } catch {
      // biarkan OS membersihkan profil sementara jika proses masih menutup handle file
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
