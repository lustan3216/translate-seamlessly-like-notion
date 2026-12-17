import assert from "node:assert/strict";
import fs from "node:fs/promises";
import {
  SITE_URL,
  SITE_LAST_MODIFIED,
  SITE_ROUTES,
  SITE_LOCALES,
  canonicalUrl,
  languageFromSearch,
  languageForLocation,
  localizedPath,
  localesForPath,
  outputPath,
} from "../src/lib/site-config.mjs";

const entities = { amp: "&", quot: '"', apos: "'", "#x27": "'", "#39": "'", lt: "<", gt: ">", nbsp: " " };
const decode = (value) => value.replace(/&(amp|quot|apos|#x27|#39|lt|gt|nbsp);/g, (_, name) => entities[name]);
const attr = (tag, name) =>
  decode(tag?.match(new RegExp(`\\s${name}="([^"]*)"`, "i"))?.[1] || "");
const tags = (html, element) =>
  [...html.matchAll(new RegExp(`<${element}\\b[^>]*>`, "g"))].map(
    (match) => match[0],
  );
const read = (file) => fs.readFile(file, "utf8");
const plainText = (html) => decode(html.replace(/<[^>]*>/g, "")).replace(/\s+/g, " ").trim();
const normalizedCopy = (copy) => copy.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const uniqueCopy = (seen, copy, canonical) => {
  const key = normalizedCopy(copy);
  assert.ok(!seen.has(key), `Duplicate metadata: ${canonical} and ${seen.get(key)} (${copy})`);
  seen.set(key, canonical);
};
const noIndex = (value) => /(?:^|[\s,:])(?:noindex|none)(?:$|[\s,])/.test(value.toLowerCase());
const faqInBody = (body) => {
  const section = body.match(/<section\b[^>]*\bmk-faq\b[^>]*>([\s\S]*?)<\/section>/)?.[1] || "";
  return [...section.matchAll(/<details\b[^>]*>\s*<summary>([\s\S]*?)<\/summary>\s*<p>([\s\S]*?)<\/p>\s*<\/details>/g)].map(([, question, answer]) => ({
    question: plainText(question), answer: plainText(answer),
  }));
};

assert.equal(new Set(SITE_LOCALES.map(({ code }) => code)).size, SITE_LOCALES.length);
assert.equal(
  languageFromSearch(""),
  "en",
  "The English canonical URL must override saved preferences.",
);
assert.equal(languageFromSearch("?lang=unknown"), "en");
assert.equal(languageFromSearch("?lang=zh-tw&utm_source=test"), "zh-tw");
assert.equal(
  canonicalUrl("/support?lang=ru#help", "zh-tw"),
  `${SITE_URL}/support?lang=zh-tw`,
);

const robots = await read("public/robots.txt");
assert.equal(await read("dist/robots.txt"), robots);
assert.equal(
  (robots.match(/^User-agent:/gm) || []).length,
  1,
  "Use one unambiguous robots group.",
);
assert.match(robots, /^User-agent:\s*\*\s*$/m);
const crawlRules = [...robots.matchAll(/^(Allow|Disallow):[\t ]*([^\s#]+)/gim)].map(([, directive, path]) => {
  const parts = path.replace(/\$$/, "").split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return {
    allow: directive.toLowerCase() === "allow",
    specificity: path.replace(/[\*$]/g, "").length,
    match: new RegExp(`^${parts.join(".*")}${path.endsWith("$") ? "$" : ""}`),
  };
}).sort((a, b) => b.specificity - a.specificity || Number(b.allow) - Number(a.allow));
const allowedToCrawl = (url) => crawlRules.find(({ match }) => match.test(url))?.allow !== false;
assert.ok(robots.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
assert.ok(
  !/Crawl-delay|Disallow: \/(?:assets|app-preview|lovable-uploads)\//.test(
    robots,
  ),
);

const sitemap = await read("public/sitemap.xml");
assert.equal(await read("dist/sitemap.xml"), sitemap);
assert.ok(sitemap.includes('xmlns:xhtml="http://www.w3.org/1999/xhtml"'));
assert.equal(new Date(SITE_LAST_MODIFIED).toISOString().slice(0, 10), SITE_LAST_MODIFIED);
assert.ok(
  !/[&](?!amp;|lt;|gt;|quot;|apos;)/.test(sitemap),
  "XML must escape ampersands.",
);
const titles = new Map();
const descriptions = new Map();
const entries = [...sitemap.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, entry]) => entry);
const sitemapByUrl = new Map(entries.map((entry) => [decode(entry.match(/<loc>([^<]+)<\/loc>/)[1]), entry]));
const expectedPageCount = SITE_ROUTES.reduce(
  (total, route) => total + localesForPath(route).length,
  0,
);
assert.equal(entries.length, expectedPageCount);
assert.equal(sitemapByUrl.size, expectedPageCount);
const prerendered = JSON.parse(await read("dist/prerender-manifest.json"));
assert.deepEqual(prerendered, SITE_ROUTES.flatMap((route) => localesForPath(route).map(({ code, tag }) => ({
  url: localizedPath(route, code), language: tag, output: outputPath(route, code),
}))));
assert.equal(await read("dist/index.html"), await read(`dist/${outputPath("/", "en")}`));
const seoCopy = Object.fromEntries(await Promise.all(SITE_LOCALES.map(async ({ code }) => {
  const pack = JSON.parse(await read(`src/translations/marketing/seo/${code}.json`));
  assert.deepEqual(Object.keys(pack).sort(), SITE_ROUTES.filter((route) => localesForPath(route).some((locale) => locale.code === code)).sort(), `SEO translation coverage: ${code}`);
  return [code, pack];
})));

let faqPages = 0;
let breadcrumbPages = 0;
let imageCount = 0;
for (const route of SITE_ROUTES) {
  const localeSet = localesForPath(route);
  const englishImageAlts = new Set();
  for (const { code, tag, ogLocale } of localeSet) {
    const canonical = canonicalUrl(route, code);
    assert.ok(allowedToCrawl(localizedPath(route, code)), `Sitemap URL blocked by robots.txt: ${canonical}`);
    const entry = sitemapByUrl.get(canonical);
    assert.ok(entry, `Missing sitemap entry: ${canonical}`);
    assert.deepEqual([...entry.matchAll(/<lastmod>([^<]*)<\/lastmod>/g)].map(([, date]) => date), [SITE_LAST_MODIFIED], canonical);
    const alternates = tags(entry, "xhtml:link");
    assert.equal(alternates.length, localesForPath(route).length + 1);
    for (const locale of localesForPath(route))
      assert.ok(
        alternates.some(
          (link) =>
            attr(link, "hreflang") === locale.tag &&
            attr(link, "href") === canonicalUrl(route, locale.code),
        ),
        `Missing reciprocal alternate: ${canonical} / ${locale.code}`,
      );
    assert.ok(
      alternates.some(
        (link) =>
          attr(link, "hreflang") === "x-default" &&
          attr(link, "href") === canonicalUrl(route, "en"),
      ),
    );

    const html = await read(`dist/${outputPath(route, code)}`);
    const head = html.match(/<head>([\s\S]*?)<\/head>/)?.[1];
    assert.ok(head, `Missing head: ${canonical}`);
    assert.equal(attr(tags(html, "html")[0], "lang"), tag);
    assert.ok(html.includes('data-prerendered="true"'));
    assert.ok(
      !html.includes("<!--ssr-outlet-->") && !html.includes("<!--seo-start-->"),
    );
    assert.ok(
      !html.includes("data-lov-id"),
      "Production prerender must not include development tagger attributes.",
    );
    const renderedTitles = [...head.matchAll(/<title[^>]*>([^<]+)<\/title>/g)].map(([, value]) => decode(value));
    assert.equal(renderedTitles.length, 1, canonical);
    const [title] = renderedTitles;
    const metas = tags(head, "meta");
    const metaValues = (attribute, name) => metas.filter((meta) => attr(meta, attribute) === name).map((meta) => attr(meta, "content"));
    const renderedDescriptions = metaValues("name", "description");
    assert.equal(renderedDescriptions.length, 1, canonical);
    const [description] = renderedDescriptions;
    assert.deepEqual({ title, description }, seoCopy[code][route], `Render the dedicated SEO copy: ${canonical}`);
    const cjk = ["ja", "ko", "zh-cn", "zh-tw"].includes(code);
    assert.ok(title.includes("AnyTranslator") && [...title].length <= (cjk ? 30 : 60), `Title length: ${canonical} (${title})`);
    const descriptionLength = [...description].length;
    assert.ok(cjk ? descriptionLength >= 60 && descriptionLength <= 80 : descriptionLength >= 120 && descriptionLength <= 160,
      `Description length: ${canonical} (${descriptionLength})`);
    uniqueCopy(titles, title, canonical);
    uniqueCopy(descriptions, description, canonical);
    assert.deepEqual(metaValues("name", "robots"), ["index,follow"], `${canonical} / robots`);
    for (const meta of metas) {
      if (/^(?:robots|googlebot(?:-news)?|bingbot|yandex|yandexbot|baiduspider|naverbot|yeti)$/i.test(attr(meta, "name")) || /^x-robots-tag$/i.test(attr(meta, "http-equiv"))) {
        assert.ok(!noIndex(attr(meta, "content")), `Indexing blocked by meta tag: ${canonical}`);
      }
    }
    const links = tags(head, "link");
    const canonicals = links.filter(
      (link) => attr(link, "rel") === "canonical",
    );
    assert.equal(canonicals.length, 1);
    assert.equal(attr(canonicals[0], "href"), canonical);
    for (const [property, expected] of Object.entries({ "og:url": canonical, "og:title": title, "og:description": description, "og:locale": ogLocale })) {
      assert.deepEqual(metaValues("property", property), [expected], `${canonical} / ${property}`);
    }
    assert.deepEqual(metaValues("property", "og:locale:alternate").sort(),
      localeSet.filter((locale) => locale.code !== code).map((locale) => locale.ogLocale).sort(), `${canonical} / og:locale:alternate`);
    assert.deepEqual(metaValues("name", "twitter:title"), [title], canonical);
    assert.deepEqual(metaValues("name", "twitter:description"), [description], canonical);
    const htmlAlternates = links.filter(
      (link) => attr(link, "rel") === "alternate",
    );
    assert.equal(htmlAlternates.length, localesForPath(route).length + 1);
    for (const locale of localesForPath(route))
      assert.ok(
        htmlAlternates.some(
          (link) =>
            attr(link, "hrefLang") === locale.tag &&
            attr(link, "href") === canonicalUrl(route, locale.code),
        ),
        `Missing HTML alternate: ${canonical} / ${locale.code}`,
      );
    assert.ok(htmlAlternates.some((link) => attr(link, "hreflang") === "x-default" && attr(link, "href") === canonicalUrl(route, "en")),
      `Missing HTML x-default: ${canonical}`);
    const body = html.match(/<body>([\s\S]*?)<\/body>/)?.[1];
    assert.ok(
      /<h1\b[^>]*>/.test(body),
      `Missing static page content: ${canonical}`,
    );
    assert.ok(
      !/>\s*(?:landing|support|meta|nav|hero|download|home|features|feature|cases|case|pricing|about|affiliate|contact|blog|article|privacy|footer|faq|notFound)\.[A-Za-z][^<]*</.test(
        body,
      ),
      `Untranslated key in rendered body: ${canonical}`,
    );
    for (const img of tags(body, "img")) {
      const src = attr(img, "src");
      assert.match(img, /\salt="[^"]*"/i, `Missing image alt: ${canonical} / ${src}`);
      const alt = attr(img, "alt");
      if (!alt) assert.match(src, /^\/app-preview\/(?:logo\.png|videos\/.*-step-\d+\.webp)$/, `Empty informative image alt: ${canonical} / ${src}`);
      else if (code === "en") englishImageAlts.add(alt);
      else if (alt !== "AnyTranslator") assert.ok(!englishImageAlts.has(alt), `English image alt fallback: ${canonical} / ${alt}`);
      imageCount++;
    }

    const schema = [...head.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
      .filter(([, attributes]) => attr(attributes, "type") === "application/ld+json")
      .map(([, , json]) => JSON.parse(json));
    const schemaByType = new Map(schema.map((item) => [item["@type"], item]));
    assert.equal(schema.length, schemaByType.size, `Duplicate JSON-LD types: ${canonical}`);
    for (const [type, item] of schemaByType) {
      assert.equal(item["@context"], "https://schema.org", canonical);
      if (["WebSite", "MobileApplication", "SoftwareApplication", "Article", "FAQPage"].includes(type)) assert.equal(item.inLanguage, tag, `${canonical} / ${type} inLanguage`);
      assert.doesNotMatch(JSON.stringify(item), /"(?:aggregateRating|ratingValue|ratingCount|review|reviewCount|offers|price|priceCurrency)"\s*:/, `Unverified price or ratings: ${canonical}`);
    }
    const breadcrumb = schemaByType.get("BreadcrumbList");
    const faq = schemaByType.get("FAQPage");
    // The affiliate FAQ reads live payout and tracking terms in the browser.
    const visibleFaq = route === "/affiliate" ? [] : faqInBody(body);
    if (visibleFaq.length) {
      assert.equal(faq?.url, canonical, `Missing visible FAQ markup: ${canonical}`);
      assert.deepEqual(faq.mainEntity.map(({ name, acceptedAnswer }) => ({ question: name, answer: acceptedAnswer.text })), visibleFaq, canonical);
      assert.ok(faq.mainEntity.every((question) => question["@type"] === "Question" && question.acceptedAnswer["@type"] === "Answer"), canonical);
      faqPages++;
    } else {
      assert.equal(faq, undefined, `FAQ markup without visible content: ${canonical}`);
    }
    if (route === "/") {
      assert.equal(breadcrumb, undefined, canonical);
      assert.equal(schemaByType.get("Organization")?.url, `${SITE_URL}/`, canonical);
      assert.equal(schemaByType.get("WebSite")?.url, `${SITE_URL}/`, canonical);
      const app = schemaByType.get("MobileApplication") || schemaByType.get("SoftwareApplication");
      assert.equal(app?.url, canonical);
      assert.ok(app.description && plainText(body).includes(app.description), `Application description must match the page: ${canonical}`);
      assert.ok(app.featureList?.length && app.featureList.every((name) => name && plainText(body).includes(name)), `Application feature labels must match the page: ${canonical}`);
    } else {
      const section = route.slice(0, route.lastIndexOf("/"));
      const hierarchy = section ? ["/", section, route] : ["/", route];
      assert.deepEqual(breadcrumb?.itemListElement.map((item) => item.item), hierarchy.map((path) => canonicalUrl(path, code)), canonical);
      assert.ok(breadcrumb.itemListElement.every((item, index) => item["@type"] === "ListItem" && item.position === index + 1 && item.name?.trim()), `Invalid breadcrumb: ${canonical}`);
      breadcrumbPages++;
    }
    const article = schemaByType.get("Article");
    if (route.startsWith("/blog/")) {
      assert.equal(article?.mainEntityOfPage, canonical);
      assert.ok(article.headline && article.description, canonical);
    }
  }
}
const config = JSON.parse(await read("vercel.json"));
const routeRules = config.routes;
const retiredAgentRedirects = [
  ...SITE_LOCALES.map(({ code }) => ({
    src: "^/features/agent/?$",
    has: [{ type: "query", key: "lang", value: `^${code}$` }],
    headers: { Location: code === "en" ? "/features/chat" : `/features/chat?lang=${code}` },
    status: 308,
  })),
  { src: "^/features/agent/?$", headers: { Location: "/features/chat" }, status: 308 },
];
assert.deepEqual(
  routeRules.slice(0, retiredAgentRedirects.length),
  retiredAgentRedirects,
  "Localized retired Agent redirects must precede canonical routes and the fallback redirect.",
);
const invitePath = "^/invite/?$";
const inviteRules = routeRules.slice(retiredAgentRedirects.length).filter((rule) => rule.src === invitePath);
assert.deepEqual(
  inviteRules.map((rule) => [rule.has, rule.dest, rule.headers.Location, rule.headers["Cache-Control"], rule.status]),
  [
    [[{ type: "header", key: "user-agent", value: ".*(?:iPhone|iPad|iPod).*MicroMessenger.*" }], "/wechat-open/index.html", undefined, "private, no-store", undefined],
    [[{ type: "header", key: "user-agent", value: ".*(?:iPhone|iPad|iPod).*" }], undefined, "https://apps.apple.com/app/id6738693321", "private, no-store", 302],
    [[{ type: "header", key: "user-agent", value: ".*Android.*" }], undefined, "/download#android", "private, no-store", 302],
    [undefined, undefined, "/download", "private, no-store", 302],
  ],
  "The invite link must serve the WeChat notice before the existing redirects, with no caching.",
);
const reviewRules = routeRules.filter((rule) => rule.src?.startsWith("^/review/"));
assert.deepEqual(reviewRules.map((rule) => [rule.src, new URL(rule.dest).pathname, rule.headers]), [
  ["^/review/([a-f0-9]{24}/[a-z0-9-]+\\.mp4)$", "/$1", { "X-Robots-Tag": "noindex" }],
], "Review videos must stay unlisted and resolve only inside their own bucket.");
const leadingRules = retiredAgentRedirects.length + inviteRules.length + reviewRules.length;
for (const [page, copyId, copyTags] of [
  ["wechat-open", "wechat-copy", ["h1", "p"]],
]) {
  const notice = await read(`dist/${page}/index.html`);
  assert.ok(!sitemap.includes(`/${page}`), `Exclude ${page} from the sitemap.`);
  assert.ok(tags(notice, "meta").some((meta) => attr(meta, "name") === "robots" && attr(meta, "content") === "noindex"), `Noindex required: ${page}`);
  const copy = JSON.parse(notice.match(new RegExp(`<script type="application/json" id="${copyId}">([\\s\\S]*?)</script>`))?.[1]);
  copy.en = copyTags.map((tag) =>
    plainText(notice.match(new RegExp(`<${tag}\\b[^>]*>([^<]*)</${tag}>`))?.[1] || ""),
  );
  assert.deepEqual(Object.keys(copy).sort(), SITE_LOCALES.map(({ code }) => code).sort(), `Locale coverage: ${page}`);
  for (const { code } of SITE_LOCALES) {
    const fields = copy[code];
    assert.ok(Array.isArray(fields) && fields.length === copyTags.length && fields.every((field) => typeof field === "string" && field.trim()), `Incomplete notice copy: ${page} / ${code}`);
  }
}
const filesystemIndex = expectedPageCount + leadingRules;
assert.equal(
  routeRules.findIndex((rule) => rule.handle === "filesystem"),
  filesystemIndex,
  "Localized routes must resolve before filesystem.",
);
assert.deepEqual(routeRules.slice(filesystemIndex), [
  { handle: "filesystem" },
  { src: "/.*", dest: "/404.html", status: 404 },
]);
const resolveRoute = (pathname, search = "", headers = new Headers()) => {
  const query = new URLSearchParams(search);
  return routeRules.find(
    (rule) =>
      rule.src &&
      new RegExp(rule.src).test(pathname) &&
      (!rule.has ||
        rule.has.every(
          ({ type, key, value }) => {
            const input = (type === "header" ? headers : query).get(key);
            return input !== null && (!value || new RegExp(value).test(input));
          },
        )),
  );
};
for (const [index, userAgent] of ["iPhone MicroMessenger", "iPhone Safari", "Android MicroMessenger", "Macintosh Safari"].entries()) {
  const headers = new Headers({ "user-agent": userAgent });
  assert.equal(resolveRoute("/invite", "?lang=zh-tw", headers), inviteRules[index]);
}
for (const route of SITE_ROUTES) {
  for (const { code, tag } of localesForPath(route)) {
    const search = code === "en" ? "" : `?lang=${code}`;
    const matched = resolveRoute(route, search);
    assert.equal(
      matched?.dest,
      `/${outputPath(route, code)}`,
      `Incorrect hosting route: ${route} / ${code}`,
    );
    assert.equal(matched.status || 200, 200);
    assert.equal(matched.headers["Content-Language"], tag);
    assert.ok(!Object.entries(matched.headers).some(([key, value]) => key.toLowerCase() === "x-robots-tag" && noIndex(value)),
      `Indexing blocked by the hosting rule: ${route} / ${code}`);
  }
  if (localesForPath(route).length === 1) {
    const only = localesForPath(route)[0];
    for (const { code } of SITE_LOCALES) {
      const legalPage = resolveRoute(route, `?lang=${code}`);
      assert.equal(
        legalPage?.dest,
        `/${outputPath(route, only.code)}`,
        `A single-language page must serve its supported HTML: ${route} / ${code}`,
      );
      assert.equal(legalPage.status || 200, 200);
      assert.equal(legalPage.headers["Content-Language"], only.tag);
      assert.equal(languageForLocation(route, `?lang=${code}`), only.code);
      assert.equal(canonicalUrl(route, code), canonicalUrl(route, only.code));
    }
  }
}
for (const pathname of ["/features/agent", "/features/agent/"]) {
  for (const { code } of SITE_LOCALES) {
    const redirect = resolveRoute(pathname, `?lang=${code}`);
    assert.equal(redirect?.status, 308);
    assert.equal(redirect.headers.Location, code === "en" ? "/features/chat" : `/features/chat?lang=${code}`);
  }
  for (const search of ["", "?lang=unknown"]) {
    const redirect = resolveRoute(pathname, search);
    assert.equal(redirect?.status, 308);
    assert.equal(redirect.headers.Location, "/features/chat");
  }
}
for (const unknown of [
  "/missing-page",
  "/assets/missing.js",
  "/app-preview/missing.png",
]) {
  const match = routeRules.find(
    (rule) => rule.src && new RegExp(rule.src).test(unknown),
  );
  assert.equal(
    match?.status,
    404,
    `Must not serve a successful SPA fallback: ${unknown}`,
  );
}
const notFound = await read("dist/404.html");
assert.ok(/name="robots" content="noindex,nofollow"/.test(notFound));
console.log(
  `SEO checks passed: ${expectedPageCount} static pages across ${SITE_ROUTES.length} routes; unique localized metadata, reciprocal hreflang/x-default, OG locales, sitemap lastmod, robots and true 404 routing.`,
);
console.log(`Structured data and image checks passed: ${faqPages} localized FAQs, ${breadcrumbPages} breadcrumbs, ${imageCount} image alt attributes.`);
