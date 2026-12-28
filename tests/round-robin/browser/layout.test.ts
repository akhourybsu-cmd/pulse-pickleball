import { chromium } from "playwright-core";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { expect, it, vi } from "vitest";

// Exercise real portals, responsive CSS and event handlers without a live session.
// Resolve the browser explicitly so a missing CI dependency cannot silently skip coverage.
const chrome = process.env.PULSE_CHROME || ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(existsSync);
it("fits and operates the Play menu, host menu, live scorer, player court and results in both themes", async () => {
  const out = mkdtempSync(resolve(tmpdir(), "pulse-courtside-"));
  try {
    vi.stubEnv("NODE_ENV", "production");
    const { build } = await import("vite");
    await build({
      configFile: false, publicDir: false, logLevel: "error",
      resolve: { alias: { "@": resolve("src") } },
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      esbuild: { jsx: "automatic", jsxDev: false },
      build: {
        outDir: out, emptyOutDir: false, minify: false,
        lib: { entry: resolve("tests/round-robin/browser/courtside.tsx"), name: "Courtside", formats: ["iife"], fileName: () => "fixture.js" },
      },
    });
    const css = readdirSync(out).find(file => file.endsWith(".css"));
    expect(css).toBeTruthy();
    const views = [[320, 568], [390, 844], [667, 375], [1280, 900]];
    const frames: string[] = [];
    const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-src 'self'">`;
    for (const mode of ["light", "dark"]) {
      writeFileSync(resolve(out, mode + ".html"), `<!doctype html><html class="${mode}"><head>${policy}<meta charset="utf-8">
        <link rel="stylesheet" href="${css}"></head><body><div id="app"></div><script src="fixture.js"></script></body></html>`);
      for (const [width, height] of views) {
        const key = mode + "-" + width;
        frames.push(`<iframe name="${key}" width="${width}" height="${height}" style="position:absolute;inset:0;border:0" src="${mode}.html"></iframe>`);
      }
    }
    writeFileSync(resolve(out, "results.js"), `
      addEventListener("message", ({ data, source }) => {
        const frame = Array.from(document.querySelectorAll("iframe")).find(f => f.contentWindow === source);
        if (frame && data.test === frame.name) frame.dataset.result = data.result;
      });
    `);
    const index = resolve(out, "index.html");
    writeFileSync(index, `<!doctype html>${policy}<script src="results.js"></script><body>${frames.join("")}</body>`);
    const browser = await chromium.launch({
      executablePath: chrome,
      headless: true,
      chromiumSandbox: !!process.env.CI,
      args: ["--disable-background-networking"],
    });
    try {
      const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(error.message));
      // Serve only this test's generated files. Nothing reaches a live origin.
      const files = new Set(["index.html", "light.html", "dark.html", "results.js", "fixture.js", css]);
      await page.route("**/*", async (route) => {
        const url = new URL(route.request().url());
        const file = url.pathname.slice(1);
        if (url.origin !== "http://127.0.0.1" || !files.has(file)) return route.abort();
        await route.fulfill({ path: resolve(out, file) });
      });
      await page.goto("http://127.0.0.1/index.html");
      const results = () => page.locator("iframe").evaluateAll((items) =>
        Object.fromEntries(items.map((frame) => [frame.getAttribute("name"), frame.getAttribute("data-result")]))
      );
      const expected = Object.fromEntries(["light", "dark"].flatMap((theme) =>
        views.map(([width]) => [theme + "-" + width, "ok"])
      ));
      await expect.poll(results, { timeout: 20000 }).toEqual(expected);
      expect(errors).toEqual([]);
    } finally {
      await browser.close();
    }
  } finally {
    vi.unstubAllEnvs();
    rmSync(out, { recursive: true, force: true, maxRetries: 3 });
  }
}, 60000);
