import fs from "node:fs";
import {
  SITE_URL,
  SITE_LAST_MODIFIED,
  SITE_LOCALES,
  SITE_ROUTES,
  canonicalUrl,
  localesForPath,
} from "../src/lib/site-config.mjs";

const escapeXml = (value) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const entries = SITE_ROUTES.flatMap((route) =>
  localesForPath(route).map(({ code }) => {
    const alternates = [
      ...localesForPath(route).map((locale) => ({
        tag: locale.tag,
        href: canonicalUrl(route, locale.code),
      })),
      { tag: "x-default", href: canonicalUrl(route, "en") },
    ];
    return `  <url>\n    <loc>${escapeXml(canonicalUrl(route, code))}</loc>\n    <lastmod>${SITE_LAST_MODIFIED}</lastmod>\n${alternates.map(({ tag, href }) => `    <xhtml:link rel="alternate" hreflang="${tag}" href="${escapeXml(href)}" />`).join("\n")}\n  </url>`;
  }),
);
fs.writeFileSync(
  "public/sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${entries.join("\n")}\n</urlset>\n`,
);
fs.writeFileSync(
  "public/robots.txt",
  `User-agent: *\nAllow: /\nDisallow: /_localized/\n\nSitemap: ${SITE_URL}/sitemap.xml\n`,
);
console.log(
  `Generated sitemap with ${entries.length} localized canonical URLs.`,
);

// Keep the existing host's localized HTML routing in sync with the page inventory.
const vercel = JSON.parse(fs.readFileSync("vercel.json", "utf8"));
const ruleFor = (route, code, fallback = false) => ({
  src: `^${route === "/" ? "/" : route.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/?$`,
  ...(!fallback
    ? { has: [{ type: "query", key: "lang", value: code }] }
    : {}),
  dest: `/_localized/${code}${route === "/" ? "" : route}/index.html`,
  headers: {
    "Content-Language": localesForPath(route).find((x) => x.code === code).tag,
  },
});
vercel.routes = [
  ...SITE_LOCALES.map(({ code }) => ({ src: "^/features/agent/?$", has: [{ type: "query", key: "lang", value: `^${code}$` }], headers: { Location: code === "en" ? "/features/chat" : `/features/chat?lang=${code}` }, status: 308 })),
  { src: "^/features/agent/?$", headers: { Location: "/features/chat" }, status: 308 },
  // Keep /invite in WeChat so reopening it in Safari follows the existing App Store redirect.
  { src: "^/invite/?$", has: [{ type: "header", key: "user-agent", value: ".*(?:iPhone|iPad|iPod).*MicroMessenger.*" }], dest: "/wechat-open/index.html", headers: { "Cache-Control": "private, no-store" } },
  { src: "^/invite/?$", has: [{ type: "header", key: "user-agent", value: ".*(?:iPhone|iPad|iPod).*" }], headers: { Location: "https://apps.apple.com/app/id6738693321", "Cache-Control": "private, no-store" }, status: 302 },
  // Once Google Play is public, change this Location to the Play Store URL.
  // Replace AndroidSoonButton with a Play Store link at the same time.
  { src: "^/invite/?$", has: [{ type: "header", key: "user-agent", value: ".*Android.*" }], headers: { Location: "/download#android", "Cache-Control": "private, no-store" }, status: 302 },
  { src: "^/invite/?$", headers: { Location: "/download", "Cache-Control": "private, no-store" }, status: 302 },
  // Store reviewers open unlisted videos here. They live in a dedicated R2 bucket so this public repository never reveals a link.
  { src: "^/review/([a-f0-9]{24}/[a-z0-9-]+\\.mp4)$", dest: "https://pub-9ce80045f7da4269bcf6a5b75cb9d049.r2.dev/$1", headers: { "X-Robots-Tag": "noindex" } },
  ...SITE_ROUTES.flatMap((route) => {
    const [fallback, ...alternates] = localesForPath(route);
    return [...alternates.map((locale) => ruleFor(route, locale.code)), ruleFor(route, fallback.code, true)];
  }),
  { handle: "filesystem" },
  { src: "/.*", dest: "/404.html", status: 404 },
];
fs.writeFileSync("vercel.json", `${JSON.stringify(vercel, null, 2)}\n`);
