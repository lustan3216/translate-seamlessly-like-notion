import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createPrerenderServer } from "./create-prerender-server.mjs";
import sharp from "sharp";
import { SITE_LOCALES, SITE_ROUTES, localizedPath, localesForPath } from "../src/lib/site-config.mjs";
import { marketingCatalog } from "../src/data/marketing-content.mjs";

const readJson = (file) => JSON.parse(readFileSync(new URL(`../${file}`, import.meta.url), "utf8"));
const source = readJson("src/translations/marketing/current/zh-tw.json");
const legalSource = readJson("src/translations/legal/en.json");
const returnCopy = readJson("src/translations/marketing/billing-return.json");
const liveCheckout = process.env.VITE_SHARED_ACCOUNT_LIVE === "1";
const { groups, locales: comparison } = readJson("src/translations/marketing/plan-comparison.json");
const pricingCopy = readJson("src/translations/marketing/pricing.json");
const planData = readJson("src/data/main-pricing.json").plans;
const { appId, reviews } = readJson("src/data/customer-reviews.json");
const reviewIds = reviews.map(({ id }) => id);
assert.equal(reviews.length, 12, "Home review count");
assert.equal(new Set(reviewIds).size, reviews.length, "Unique App Store review IDs");
assert.ok(reviews.slice(0, 4).filter(({ storefront }) => storefront !== "tw").length >= 2, "International reviews in the first row");
for (const { id, rating, storefront, sourceUrl, feedUrl } of reviews) {
  assert.equal(rating, 5, `App Store review rating: ${id}`);
  assert.equal(sourceUrl, `https://apps.apple.com/${storefront}/app/id${appId}?see-all=reviews`, id);
  assert.equal(feedUrl, `https://itunes.apple.com/${storefront}/rss/customerreviews/page=1/id=${appId}/sortby=mostrecent/json`, id);
}
assert.deepEqual(groups.map(({ id, quotaKey, features }) => [id, quotaKey, features.length]), [
  ["text", "translateCount", 12], ["audio", "audioMinutes", 6], ["agent", "voiceAgentMinutes", 3],
], "Three groups and 21 ordered comparison features");
const features = groups.flatMap(({ features }) => features);
assert.equal(new Set(features.map(({ id }) => id)).size, 21, "Unique comparison features");
assert.deepEqual(features.filter(({ needsVoicePlan }) => needsVoicePlan).map(({ id }) => id), ["safari", "share"]);
assert.deepEqual(Object.keys(comparison).sort(), SITE_LOCALES.map(({ code }) => code).sort(), "Comparison locale coverage");
const comparisonKeys = new Set([
  "PlanComparisonEntry", "PlanComparisonIncluded", "PlanComparisonNotIncluded", "PlanComparisonUnlimited",
  "PlanComparisonPerWeek", "PlanComparisonPerMonth", "comparisonMinutesUnit", "PlanFeatureMinutesPerWeek",
  "PlanFeatureMinutesPerMonth", "UsageUnlimited", "VoiceAgentAgent", "AudioQuotaLabel", "PlanQuotaUnlimitedAudio",
  ...groups.flatMap(({ titleKey, features }) => [
    titleKey, ...features.flatMap(({ titleKey, detailKey }) => detailKey ? [titleKey, detailKey] : [titleKey]),
  ]),
]);
for (const [locale, app] of Object.entries(comparison)) {
  assert.deepEqual(Object.keys(app).sort(), [...comparisonKeys].sort(), locale);
  assert.ok(Object.values(app).every((value) => typeof value === "string" && value.trim()), locale);
  assert.deepEqual(app.PlanComparisonEntry.match(/@\w+/g)?.sort(), ["@plus", "@pro"], locale);
  for (const key of ["PlanFeatureMinutesPerWeek", "PlanFeatureMinutesPerMonth"]) {
    assert.deepEqual(app[key].match(/@\w+/g)?.sort(), ["@feature", "@minutes"], locale + "/" + key);
  }
}
const placeholders = (value) => [...value.matchAll(/\{[a-zA-Z]+\}/g)].map(([match]) => match).sort();
function compare(value, reference, label) {
  if (typeof reference === "string") {
    assert.equal(typeof value, "string", `Expected text: ${label}`);
    assert.ok(value.trim(), `Empty translation: ${label}`);
    assert.doesNotMatch(value, /\[TODO\]|\[NEED\]|lorem ipsum|98\.3%/, `Unfinished or unsupported copy: ${label}`);
    assert.deepEqual(placeholders(value), placeholders(reference), `Changed placeholders: ${label}`);
    assert.equal(value.split("\n").length, reference.split("\n").length, `Changed editorial line breaks: ${label}`);
    if (label.endsWith(".id")) assert.equal(value, reference, `Changed stable ID: ${label}`);
  } else if (Array.isArray(reference)) {
    assert.ok(Array.isArray(value), `Expected array: ${label}`);
    const highlights = /\.extras\.hardLanguages\.examples\.\d+\.highlights$/.test(label);
    if (highlights) assert.ok(value.length > 0, `Missing highlights: ${label}`);
    else assert.equal(value.length, reference.length, `Missing list items: ${label}`);
    value.forEach((item, index) => compare(item, reference[highlights ? 0 : index], `${label}.${index}`));
  } else {
    const keys = Object.keys(reference).sort();
    assert.deepEqual(Object.keys(value).sort(), keys, `Translation key coverage: ${label}`);
    for (const key of keys) compare(value[key], reference[key], `${label}.${key}`);
  }
}
assert.deepEqual(Object.keys(returnCopy).sort(), SITE_LOCALES.map(({ code }) => code).sort(), "Payment return locale coverage");
for (const [locale, copy] of Object.entries(returnCopy)) {
  compare(copy, returnCopy.en, `${locale}.billingReturn`);
  if (locale === "en") continue;
  for (const key of ["installStep", "desktopInstallStep", "emailStep", "activateStep"]) {
    assert.notEqual(copy[key], returnCopy.en[key], `English fallback: ${locale}.billingReturn.${key}`);
  }
}
const packs = Object.fromEntries(SITE_LOCALES.map(({ code }) => {
  const copy = readJson(`src/translations/marketing/current/${code}.json`);
  const reference = ["fi", "ko", "ru"].includes(code) ? structuredClone(source) : source;
  if (reference !== source) {
    reference.extras.hardLanguages.examples.find(({ id }) => id === code).id = "pl";
  }
  compare(copy, reference, code);
  const { quotesById, storefrontLabels, translatedLabels } = copy.extras.reviews;
  assert.deepEqual(Object.keys(quotesById).sort(), [...reviewIds].sort(), `Review quotes: ${code}`);
  assert.deepEqual(Object.keys(storefrontLabels).sort(), [...new Set(reviews.map(({ storefront }) => storefront))].sort(), `Review storefront labels: ${code}`);
  assert.deepEqual(Object.keys(translatedLabels).sort(), [...new Set(reviews.map(({ language }) => language))].sort(), `Review language labels: ${code}`);
  for (const { id, language, quote } of reviews) {
    if (language === code) assert.equal(quotesById[id], quote, `Verbatim review: ${code}/${id}`);
    else assert.notEqual(quotesById[id], quote, `Review needs translation: ${code}/${id}`);
  }
  return [code, copy];
}));
const legalPacks = Object.fromEntries(SITE_LOCALES.map(({ code }) => {
  const copy = readJson(`src/translations/legal/${code}.json`);
  compare(copy, legalSource, `${code}.legal`);
  for (const page of ["terms", "privacy"]) {
    assert.equal(Object.keys(copy[page].nodes).length, page === "terms" ? 58 : 79);
    assert.equal(copy[page].nodes.t001, copy[page].title, `Consistent legal title: ${code}/${page}`);
    assert.equal(Object.values(copy[page].nodes).filter((value) => value === "support@anytranslator.app").length, 1, `Preserve legal contact: ${code}/${page}`);
  }
  return [code, copy];
}));
const server = await createPrerenderServer();
const decodeEntities = (text) => text.replace(/&(?:amp|lt|gt|quot|#x27|#39|nbsp);/g, (s) =>
  ({ "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'", "&#39;": "'", "&nbsp;": " " })[s]);
const visible = (html) => decodeEntities(html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]*>/g, " "))
  .replace(/\s+/g, " ").trim();

function checkHomeReviews(html, locale, copy) {
  const cards = [...html.matchAll(/<figure class="mk-recommendation-card">([\s\S]*?)<\/figure>/g)];
  assert.equal(cards.length, reviews.length, `Rendered reviews: ${locale}`);
  for (const [index, { id, language, quote, storefront, sourceUrl }] of reviews.entries()) {
    const card = cards[index][1];
    const renderedQuote = card.match(/<blockquote>([\s\S]*?)<\/blockquote>/)?.[1];
    const renderedLabel = card.match(/<p class="mk-small">([\s\S]*?)<\/p>/)?.[1];
    const label = `${locale}/${id}`;
    assert.ok(renderedQuote, label);
    assert.equal(decodeEntities(renderedQuote), language === locale ? quote : copy.quotesById[id], label);
    assert.equal(renderedLabel && decodeEntities(renderedLabel), language === locale ? undefined : copy.translatedLabels[language], label);
    const renderedStorefront = card.match(/App Store・(?:<!-- -->)?([^<]+)/)?.[1];
    assert.equal(renderedStorefront && decodeEntities(renderedStorefront), copy.storefrontLabels[storefront], label);
    assert.ok(card.includes(`href="${sourceUrl}"`), label);
  }
}
function checkPricing(html, locale, selected, marketing, freeHtml) {
  const app = comparison[locale], p = pricingCopy[locale];
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const label = locale + "/" + selected;
  const selectedProduct = selected === "plus" ? "basic" : "voice";
  const tierName = selected === "plus" ? "Plus" : "Pro";
  const product = (tier, period) => planData["com.gpt.langpt." + tier + ".1" + period];
  assert.ok(html.includes('aria-pressed="true" class="is-active">' + tierName + '</button>'), "Selected tier: " + label);

  const grid = html.match(/<section class="mk-wrap mk-pricing-grid"[^>]*>([\s\S]*?)<\/section>/)?.[1];
  assert.ok(grid, "Price grid: " + label);
  const cards = [...grid.matchAll(/<article class="mk-price-card[^"]*">([\s\S]*?)<\/article>/g)];
  assert.equal(cards.length, 3, "Three paid cards: " + label);
  for (const [index, period] of ["week", "month", "year"].entries()) {
    const [card, content] = cards[index];
    const quota = product(selectedProduct, period);
    assert.equal(visible(content.match(/<h2>([\s\S]*?)<\/h2>/)[1]), visible(p[period]), "Period order: " + label);
    assert.equal(card.includes("mk-price-pro"), period === "month", "Monthly emphasis: " + label);
    const template = app[quota.quotaPeriod === "week" ? "PlanFeatureMinutesPerWeek" : "PlanFeatureMinutesPerMonth"];
    for (const [feature, amount] of [[app.AudioQuotaLabel, quota.audioMinutes], [app.VoiceAgentAgent, quota.voiceAgentMinutes]]) {
      const allowance = visible(template.replaceAll("@feature", feature).replaceAll("@minutes", number.format(amount)));
      assert.ok(visible(content).includes(allowance), "Price card allowance: " + label + "/" + period + "/" + allowance);
    }
    if (liveCheckout) {
      assert.match(content, /mk-price-action-placeholder/, "Wait for catalog: " + label + "/" + period);
    } else {
      assert.ok(content.includes('data-download-source="pricing-' + selectedProduct + '-' + period + '"'), "Apple fallback: " + label + "/" + period);
      assert.ok(visible(content).includes(visible(p[selected === "plus" ? "subscribePlus" : "subscribePro"])), "Localized subscribe CTA: " + label);
    }
  }

  const freeCards = [...freeHtml.matchAll(/<article class="mk-price-card[^"]*">([\s\S]*?)<\/article>/g)];
  assert.ok(freeCards.length === 1 && freeCards[0][0].includes("mk-price-free"), "Only the free card in the Free view: " + label);
  assert.ok(freeHtml.includes('aria-pressed="true" class="is-active">' + marketing["pricing.free"] + '</button>'), "Selected Free view: " + label);
  assert.match(freeCards[0][1], /data-download-source="pricing-free-month"/, "Free iOS download: " + label);
  const free = planData.free;
  const period = p[({ 1: "freeQuotaDay", 7: "freeQuotaWeek", 30: "freeQuotaMonth" })[free.periodDays] ?? "freeQuotaDays"];
  const category = new Intl.PluralRules(locale).select(free.translateCount);
  const translations = p[category === "one" ? "translationCountOne" : category === "few" ? "translationCountFew" : "translationCountOther"];
  const freeText = visible(freeCards[0][1]);
  for (const [value, amount] of [
    [free.translateCount, translations.replace("{count}", number.format(free.translateCount))],
    [free.audioMinutes, number.format(free.audioMinutes) + " " + p.minutes],
    [free.voiceAgentMinutes, number.format(free.voiceAgentMinutes) + " " + p.minutes],
  ]) {
    const allowance = value < 0 ? p.unlimited : period.replace("{amount}", amount).replace("{days}", number.format(free.periodDays));
    assert.ok(freeText.includes(visible(allowance)), "Free allowance: " + label + "/" + allowance);
  }
  for (const key of ["inviteTitle", "inviteBody", "inviteLimit"]) {
    assert.ok(p[key] && freeText.includes(visible(p[key])), "Invite reward: " + label + "/" + key);
  }
  assert.ok(freeText.includes(visible(marketing["download.ios"])), "Localized download CTA: " + label);

  const table = html.match(/<table class="mk-price-comparison-table"[^>]*>([\s\S]*?)<\/table>/);
  assert.ok(table?.[0].includes('data-selected="' + selected + '"'), "Semantic table and selected column: " + label);
  const cells = (row) => [...row.matchAll(/<td>([\s\S]*?)<\/td>/g)].map(([, cell]) => visible(cell));
  const headers = [...table[1].matchAll(/<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)].map(([, cell]) => visible(cell));
  assert.deepEqual(headers, [visible(app.PlanComparisonEntry.replaceAll("@plus", "Plus").replaceAll("@pro", "Pro")), "Plus", "Pro"], label);
  const sections = [...table[1].matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)];
  assert.equal(sections.length, 3, "Rendered groups: " + label);
  for (const [index, { id, quotaKey, titleKey, features }] of groups.entries()) {
    const rows = [...sections[index][1].matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/g)].map(([, row]) => row);
    assert.equal(rows.length, features.length + 1, "All feature rows expanded: " + label + "/" + id);
    const getTitle = (row, scope) => visible(row.match(new RegExp('<th scope="' + scope + '">([\\s\\S]*?)</th>'))[1]);
    assert.equal(getTitle(rows[0], "rowgroup"), visible(app[titleKey]), "Group title: " + label + "/" + id);
    assert.deepEqual(cells(rows[0]), ["basic", "voice"].map((tier) => {
      const quota = product(tier, "month");
      if (quota[quotaKey] < 0) return visible(app.PlanComparisonUnlimited);
      const amount = number.format(quota[quotaKey]);
      const unit = id === "text" ? "" : " " + app.comparisonMinutesUnit;
      return visible(amount + unit + " " + app[quota.quotaPeriod === "week" ? "PlanComparisonPerWeek" : "PlanComparisonPerMonth"]);
    }), "Monthly quotas for both tiers: " + label + "/" + id);
    for (const [index, feature] of features.entries()) {
      const row = rows[index + 1], { id, titleKey, detailKey, needsVoicePlan } = feature;
      assert.equal(getTitle(row, "row"), visible([app[titleKey], detailKey && app[detailKey]].filter(Boolean).join(" ")), "Feature title and detail: " + label + "/" + id);
      assert.deepEqual(cells(row), [app[needsVoicePlan ? "PlanComparisonNotIncluded" : "PlanComparisonIncluded"], app.PlanComparisonIncluded].map(visible),
        "Screen reader access marks: " + label + "/" + id);
    }
  }
}

let pages = 0;
try {
  const { render } = await server.ssrLoadModule("/src/entry-server.tsx");
  const { featureGuideOptions, featureStepImage } = await server.ssrLoadModule("/src/data/feature-guides.ts");
  const { marketingCopy } = await server.ssrLoadModule("/src/components/marketing/MarketingShell.tsx");
  const { getTranslations } = await server.ssrLoadModule("/src/translations/index.ts");
  const checkedStepImages = new Set();
  for (const locale of SITE_LOCALES) {
    const copy = packs[locale.code], catalog = marketingCatalog(locale.code);
    const translations = getTranslations(locale.code);
    const check = (route, required = []) => {
      const url = localizedPath(route, locale.code), result = render(url), text = visible(result.html);
      for (const value of required) assert.ok(text.includes(visible(value)), `Missing rendered translation: ${url}: ${value.slice(0, 70)}`);
      assert.ok(result.htmlAttributes.includes(`lang="${locale.tag}"`), `Wrong HTML language: ${url}`);
      assert.doesNotMatch(result.html + result.head, /data-developer-accuracy|98\.3%|mk-developer-accuracy/, `Removed accuracy panel: ${url}`);
      assert.doesNotMatch(result.html, /href="\/features\/agent(?:[?"/#])/, `Retired Agent link: ${url}`);
      assert.match(result.html, /<footer\b[\s\S]*?href="mailto:support@anytranslator\.app"[\s\S]*?<\/footer>/, `Direct support link: ${url}`);
      assert.doesNotMatch(text, /(?:^|\s)(?:nav|hero|feature|faq|article)\.[a-zA-Z][\w.-]*(?:\s|$)/, `Untranslated key: ${url}`);
      return { ...result, text };
    };
    const home = check("/", [copy.marketing["hero.title"], copy.marketing["hero.accent"], ...copy.extras.homeScenarios.map((group) => group.title), copy.extras.askAi.title, copy.marketing["home.featuresTitle"]]);
    checkHomeReviews(home.html, locale.code, copy.extras.reviews);
    const inviteCopy = ["faq.InviteQ", "faq.InviteA"].map((key) => copy.marketing[key]);
    if (locale.code !== "en") assert.notEqual(inviteCopy[1], packs.en.marketing["faq.InviteA"]);
    const featureIndex = check("/features", [copy.marketing["features.body"], ...inviteCopy]);
    assert.doesNotMatch(home.html.match(/<section\b[^>]*mk-home-hero[\s\S]*?<\/section>/)?.[0] ?? "", /iPhone · iPad|mk-note-divider/, `Removed download caption: ${locale.code}`);
    assert.equal((home.html.match(/data-home-scenario=/g) || []).length, 10, `All everyday scenarios: ${locale.code}`);
    for (const feature of catalog.features) {
      const detail = copy.features[feature.id];
      const guide = detail.guide;
      const label = `${locale.code}/${feature.id}`;
      const route = `/features/${feature.id}`;
      const link = `href="${localizedPath(route, locale.code)}"`;
      assert.ok(home.html.includes(link), `Missing home feature link: ${label}`);
      assert.ok(featureIndex.html.includes(link), `Missing feature card: ${label}`);
      assert.equal(detail.sections, undefined, `Unused legacy sections: ${label}`);
      assert.ok(guide, `Missing guide: ${label}`);
      assert.deepEqual(Object.keys(guide).sort(), ["abilities", "situations", "steps"], `Guide blocks: ${label}`);
      const guideText = Object.entries(guide).flatMap(([key, block]) => {
        const blockLabel = `${label}/${key}`;
        assert.deepEqual(Object.keys(block).sort(), ["items", "title"], `Text-only guide block: ${blockLabel}`);
        const minimum = key === "situations" ? 2 : 3;
        const maximum = feature.id === "browser-translation" && key === "abilities" ? 6 : 4;
        assert.ok(block.items.length >= minimum && block.items.length <= maximum, `Guide item count: ${blockLabel}`);
        const itemText = block.items.flatMap((item) => {
          assert.deepEqual(Object.keys(item).sort(), ["body", "title"], `Text-only guide item: ${blockLabel}`);
          return [item.title, item.body];
        });
        return [block.title, ...itemText];
      });
      const topics = featureGuideOptions[feature.id]?.faq ?? [];
      const faqText = topics.flatMap((topic) => ["Q", "A"].map((part) => {
        const marketing = marketingCopy[locale.code];
        return topic === "Platforms" && part === "A" ? marketing["download.macNote"]
          : marketing[`faq.${topic}${part}`] ?? translations[`landing.faq${topic}${part}`];
      }));
      const { html } = check(route, [detail.title, detail.heading, detail.body, ...guideText, ...faqText]);
      assert.match(html, /class="mk-feature-guide-steps"/, `Feature step layout: ${label}`);
      assert.doesNotMatch(html, /mk-step-list|mk-feature-modules|mk-story-panel/, `Guide replaces legacy blocks: ${label}`);
      assert.equal((html.match(/<summary>/g) ?? []).length, topics.length, `Feature FAQ topics: ${label}`);
      for (const [index] of guide.steps.items.entries()) {
        const image = featureStepImage(feature.id, locale.code, index);
        if (!image) {
          assert.match(html, /class="mk-feature-guide-steps"[^>]+data-text-only="true"/, `Text-only steps: ${locale.code}/${feature.id}`);
          continue;
        }
        assert.ok(html.includes(`src="${image.src}" width="${image.width}" height="${image.height}"`), `Missing step image or dimensions: ${locale.code}/${feature.id}: ${image.src}`);
        if (!checkedStepImages.has(image.src)) {
          const bytes = readFileSync(new URL(`../public${image.src}`, import.meta.url));
          const { format, width, height } = await sharp(bytes).metadata();
          assert.deepEqual([format, width, height], ["webp", 720, 540], image.src);
          assert.ok(bytes.length <= 45_000, `Step image exceeds 45 KB: ${image.src}`);
          checkedStepImages.add(image.src);
        }
      }
    }
    for (const item of catalog.cases) check(`/use-cases/${item.id}`, copy.workflows[item.id]);
    for (const article of catalog.articles) check(`/blog/${article.slug}`, ["intro", "tip", "limit"].map((part) => article.id === "document" ? copy.documentArticle[part] : copy.articles[`${article.id}.${part}`]));
    check("/manifesto", [...copy.extras.manifesto.chapters.flatMap((chapter) => [chapter.title, ...chapter.paragraphs]), copy.extras.manifesto.closeBody]);
    const legal = legalPacks[locale.code];
    const terms = check("/terms-of-service", Object.values(legal.terms.nodes).map((value) =>
      value.replace("{support}", ` ${legal.terms.nodes.t047} `)));
    assert.match(terms.html, /id="web-subscriptions"/, `Web subscription section: ${locale.code}`);
    assert.match(terms.html, /href="https:\/\/www\.creem\.io\/buyer-terms"/, `Creem buyer terms: ${locale.code}`);
    const privacy = check("/privacy-policy", Object.values(legal.privacy.nodes));
    assert.match(privacy.html, /id="web-subscription-data"/, `Web account data section: ${locale.code}`);
    assert.match(privacy.html, /href="https:\/\/www\.creem\.io\/privacy"/, `Creem privacy notice: ${locale.code}`);
    const pricing = check("/pricing", [copy.pricing.quotaNote, copy.pricing.annualQuotaNote]);
    const pricingView = (plan) => render(localizedPath("/pricing", locale.code) + (locale.code === "en" ? "?" : "&") + "plan=" + plan);
    const proPricing = pricingView("pro");
    const freeHtml = pricingView("free").html;
    assert.ok(visible(freeHtml).includes(visible(copy.pricing.freeAllowance)), `Free plan introduction: ${locale.code}`);
    checkPricing(pricing.html, locale.code, "plus", marketingCopy[locale.code], freeHtml);
    checkPricing(proPricing.html, locale.code, "pro", marketingCopy[locale.code], freeHtml);
    for (const route of SITE_ROUTES.filter((route) => localesForPath(route).some(({ code }) => code === locale.code))) {
      const { html } = check(route);
      const marketing = marketingCopy[locale.code];
      for (const [, source, action] of html.matchAll(/<a\b[^>]*data-download-source="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)) {
        if (/^pricing-(?:basic|voice)-/.test(source)) continue;
        const platform = /-mac(?:os)?$/.test(source) ? "mac" : "ios";
        assert.equal(visible(action), visible(marketing[`download.${platform}`]), `Platform download: ${locale.code}/${route}/${source}`);
      }
      for (const [, action] of html.matchAll(/<a\b[^>]*class="[^"]*mk-button-android"[^>]*>([\s\S]*?)<\/a>/g)) {
        assert.ok(visible(action).startsWith(visible(marketing["download.android"])), `Android download: ${locale.code}/${route}`);
      }
      pages++;
    }
  }
  console.log(`Feature guide images checked: ${checkedStepImages.size} WebPs at 720×540 and ≤45 KB.`);
} finally { await server.close(); }
console.log(`Current localization checks passed: ${SITE_LOCALES.length} complete locale packs, exact keys/lists/IDs/placeholders, all current feature/case/article/manifesto copy, 10 home scenarios and both paid tiers, all 21 comparison features and free quotas; ${pages} localized route renders. Image and browser acceptance remain separate gates.`);
