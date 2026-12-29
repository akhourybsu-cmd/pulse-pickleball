import { readFileSync } from "node:fs";

const details = JSON.parse(
  readFileSync(new URL("../src/lib/skill/assessmentPublic.json", import.meta.url), "utf8")
);

// Crawlers generally read the initial HTML without running React. Preserve
// Vite's exact script tags and the same public metadata for every invitation.
export function assessmentPreviewHtml(html) {
  return publicPreviewHtml(html, details);
}

export function publicPreviewHtml(html, page) {
  const { title, description, path, image = "/pulse-og.png", imageAlt = "PULSE Pickleball — For the love of the game" } = page;
  const url = "https://pulsepb.com" + path;
  const tags = new Map([
    ["description", description],
    ["og:title", title],
    ["og:description", description],
    ["og:url", url],
    ["og:image", "https://pulsepb.com" + image],
    ["og:image:alt", imageAlt],
    ["twitter:title", title],
    ["twitter:description", description],
    ["twitter:image", "https://pulsepb.com" + image],
    ["twitter:image:alt", imageAlt],
  ]);
  const escape = value => value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
  const preview = html
    .replace(/<title>[^<]*<\/title>/, () => `<title>${escape(title)}</title>\n    <link rel="canonical" href="${url}" data-rh="true" />`)
    .replace(/(<meta (?:property|name)="([^"]+)" content=")[^"]*"/g, (tag, start, name) => {
      if (!tags.has(name)) return tag;
      const value = tags.get(name);
      tags.delete(name);
      return start + escape(value) + '"';
    });
  if (tags.size || !preview.includes(`<title>${escape(title)}</title>`)) {
    throw new Error("Missing public preview metadata: " + [...tags.keys()].join(", "));
  }
  return preview;
}
