import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { expect, it, vi } from "vitest";

// Exercise real portals, responsive CSS and event handlers without a live session.
// Use the system Chrome available on GitHub's Ubuntu runner with its normal sandbox.
const chrome = process.env.PULSE_CHROME || ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/usr/bin/chromium", "/usr/bin/chromium-browser"].find(existsSync);
it.skipIf(!chrome)("fits and operates the Play menu, host menu, live scorer, player court and results in both themes", async () => {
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
    const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline' file:; script-src 'self' file:; frame-src 'self' file:">`;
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
    const dom = execFileSync(chrome!, [
      "--headless", "--disable-background-networking", "--no-first-run", "--disable-extensions",
      "--user-data-dir=" + resolve(out, "profile"), "--window-size=1440,1100",
      "--virtual-time-budget=10000", "--dump-dom", pathToFileURL(index).href,
    ], { encoding: "utf8", timeout: 30000, stdio: ["ignore", "pipe", "pipe"] });
    expect(dom.match(/data-result="ok"/g)?.length, dom).toBe(frames.length);
  } finally {
    vi.unstubAllEnvs();
    rmSync(out, { recursive: true, force: true, maxRetries: 3 });
  }
}, 60000);
