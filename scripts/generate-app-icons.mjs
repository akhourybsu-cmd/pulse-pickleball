import { copyFile, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";

// The original store artwork has a full-bleed cream background. iOS and
// adaptive launchers supply their own masks. Never upscale a web thumbnail.
const master = "assets/logo.png";
const { width, height, hasAlpha } = await sharp(master).metadata();
if (width !== 1024 || height !== 1024 || hasAlpha) {
  throw new Error("Use the opaque 1024 × 1024 PULSE store icon in assets/logo.png.");
}

async function exportPng(input, size, output) {
  // Render the existing 100-unit SVGs above the target resolution, including
  // the smallest launcher densities. No intermediate PNG is scaled back up.
  const options = input.endsWith(".svg") ? { density: Math.ceil(72 * size * 3 / 100) } : {};
  await sharp(input, options).resize(size, size).png({ compressionLevel: 9 }).toFile(output);
}

await copyFile(master, "store-assets/ios/app-store-icon-1024.png");
await exportPng(master, 180, "public/apple-touch-icon.png");
for (const size of [192, 512]) {
  await exportPng(master, size, `public/pulse-icon-${size}.png`);
  await exportPng("public/pulse-favicon-maskable.svg", size, `public/pulse-icon-maskable-${size}.png`);
}

const res = "android/app/src/main/res";
// The Capacitor generator adds 8px of padding on every density, even 36px
// icons. The rounded favicon already includes the correct optical margins.
for (const [density, size] of Object.entries({ ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 })) {
  await exportPng("public/pulse-favicon.svg", size, `${res}/mipmap-${density}/ic_launcher.png`);
}

// Capacitor insets both layers. Only inset the foreground, so a launcher
// that moves or crops its adaptive layers always has a full background.
for (const name of ["ic_launcher", "ic_launcher_round"]) {
  const path = `${res}/mipmap-anydpi-v26/${name}.xml`;
  const xml = await readFile(path, "utf8");
  await writeFile(path, xml.replace(/<background>[\s\S]*?<\/background>/, '<background android:drawable="@mipmap/ic_launcher_background" />'));
}
