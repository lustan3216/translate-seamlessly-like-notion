import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import * as jsx from "react/jsx-runtime";
import ts from "typescript";
import { snapshotQuote } from "../src/data/asc-price-snapshot.mjs";

const read = (file) => readFileSync(new URL("../" + file, import.meta.url), "utf8");
const compile = (file) => ts.transpileModule(read(file), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
}).outputText;
const pricing = compile("src/components/marketing/PricingPlans.tsx");
const checkoutClient = compile("src/lib/shared-account-client.ts");
const price = {};
runInNewContext(compile("src/lib/creem-price.ts"), { exports: price });
const jsonModule = (file) => ({ default: JSON.parse(read(file)) });
const main = jsonModule("src/data/main-pricing.json");
const copy = jsonModule("src/translations/marketing/current/en.json").default;
const offers = ["standard", "voice"].flatMap((plan, index) => ["weekly", "monthly", "yearly"].map((period, term) => ({
  id: plan + "-" + period, plan, period, amount: [[499, 1400, 10000], [999, 2200, 17000]][index][term],
  currency: plan === "voice" && period === "yearly" ? "EUR" : "USD",
  updatedAt: "2026-12-01T00:00:00Z", taxMode: "inclusive",
})));

const matching = (tree, predicate) => {
  if (Array.isArray(tree)) return tree.flatMap((child) => matching(child, predicate));
  if (!tree?.props) return [];
  return [...(predicate(tree) ? [tree] : []), ...matching(tree.props.children, predicate)];
};
const nodesWith = (tree, token) => matching(tree, ({ props }) => props.className?.split(" ").includes(token));
const buttons = (tree) => nodesWith(tree, "mk-price-action").flatMap((node) => matching(node, ({ type }) => type === "button"));
const settle = () => new Promise(setImmediate);

function mount({ search = "", catalogOffers = offers, respond, plans = main.default.plans, apple, prerender = false } = {}) {
  const values = [], effects = [];
  const pageEvents = new Map(), storage = new Map();
  const requests = [], tracked = [], lists = [], redirects = [];
  const location = { search, hash: "#plans" };
  let index = 0, queued = [], refreshes = 0, catalogue = catalogOffers, hydrating = prerender;
  const react = {
    useState(initial) {
      const cursor = index++;
      if (!(cursor in values)) values[cursor] = initial;
      return [values[cursor], (value) => { values[cursor] = typeof value === "function" ? value(values[cursor]) : value; }];
    },
    useRef(initial) { return values[index++] ??= { current: initial }; },
    useSyncExternalStore(_subscribe, snapshot, serverSnapshot) { return hydrating ? serverSnapshot() : snapshot(); },
    useEffect(effect, dependencies) {
      const cursor = index++, previous = effects[cursor];
      if (previous?.dependencies.length === dependencies.length &&
          dependencies.every((dependency, i) => Object.is(dependency, previous.dependencies[i]))) return;
      queued.push(() => {
        previous?.cleanup?.();
        effects[cursor] = { dependencies, cleanup: effect() };
      });
    },
  };
  const globals = {
    AbortController, URL, URLSearchParams, crypto, navigator: { language: "en-US" },
    document: prerender ? { querySelector: () => ({}) } : undefined,
    window: {
      setTimeout: () => 1, clearTimeout() {},
      addEventListener: (type, listener) => pageEvents.set(type, listener),
      removeEventListener: (type) => pageEvents.delete(type),
      location: { assign: (url) => redirects.push(url) },
    },
    sessionStorage: {
      getItem: (key) => storage.get(key),
      setItem: (key, value) => storage.set(key, value),
      removeItem: (key) => storage.delete(key),
    },
    async fetch(path, options) {
      if (path === "/api/plan-quotas") return Response.json({ plans });
      if (path === "/api/asc-prices") return Response.json({ region: "JP" });
      if (path === "/api/asc-prices?region=JP") return Response.json(apple);
      assert.equal(path, "/api/account/billing/guest-checkout");
      assert.equal(options.credentials, "omit");
      assert.equal(options.method, "POST");
      const data = JSON.parse(options.body);
      requests.push(data);
      return respond?.(data, requests.length) ?? Response.json({checkoutUrl: "https://checkout.creem.io/ch_fixture"});
    },
  };
  const client = {};
  runInNewContext(checkoutClient, {
    ...globals, exports: client,
    require: (id) => id === "./creem-referral.mjs" ? { applyCreemReferral() {} }
      : id === "./checkout-analytics" ? { bindCheckoutQuote() {} } : {},
  });
  const modules = {
    react, "react/jsx-runtime": jsx, "./PricingPlans.css": {},
    "react-router-dom": {
      useLocation: () => location,
      useNavigate: () => (next, options) => {
        assert.equal(options.replace, true);
        Object.assign(location, next);
      },
    },
    "./MarketingShell": { Arrow: "svg", useMarketing: () => ({ m: (key) => copy.marketing[key] ?? key, currentLanguage: { code: "en" }, copy }) },
    "@/components/AppStoreLink": { default: "a" }, "@/components/HugeIcon": { default: "svg" },
    "@/lib/analytics": { track: (event, data) => tracked.push([event, structuredClone(data)]) },
    "@/lib/creem-price": price,
    "@/lib/checkout-analytics": {
      trackBeginCheckout: (offer) => tracked.push(["begin_checkout", offer.id]),
      trackCreemOfferList: (options) => { lists.push(Array.from(options, ({ id }) => id)); return options.length > 0; },
    },
    "@/lib/shared-account-preview": { useCreemOffer: () => ({
      offers: catalogue, guestCheckoutEnabled: catalogue.length > 0, loading: false,
      refetch: async () => { refreshes++; catalogue = catalogue.map((offer) => ({ ...offer, amount: offer.amount + 100 })); },
    }) },
    "@/lib/shared-account-client": client,
    "@/translations/marketing/shared-account": { sharedAccountCopy: () => ({ error: "Request failed" }) },
    "@/translations/marketing/shared-account-guest": { guestCheckoutCopy: { en: { checkoutExpired: "Checkout expired" } } },
    "@/translations/marketing/creem-preview.json": jsonModule("src/translations/marketing/creem-preview.json"),
    "@/translations/marketing/pricing.json": jsonModule("src/translations/marketing/pricing.json"),
    "@/translations/marketing/plan-comparison.json": jsonModule("src/translations/marketing/plan-comparison.json"),
    "@/data/main-pricing.json": main,
    "@/data/asc-prices.json": jsonModule("src/data/asc-prices.json"),
    "@/data/asc-price-snapshot.mjs": { snapshotQuote },
  };
  const exports = {};
  runInNewContext(pricing, { ...globals, exports, require: (id) => {
    assert.ok(modules[id], id);
    return modules[id];
  } });
  return { requests, tracked, lists, redirects, location, pageEvents, refreshes: () => refreshes, render() {
    index = 0;
    queued = [];
    const tree = exports.default();
    hydrating = false;
    for (const effect of queued) effect();
    return tree;
  } };
}

test("a direct Pro URL hydrates the canonical Plus HTML, then displays Pro without clearing the URL", () => {
  const fixture = mount({ search: "?plan=pro&term=week", prerender: true });
  const selected = (tree) => nodesWith(tree, "mk-price-comparison-table")[0].props["data-selected"];
  assert.equal(selected(fixture.render()), "plus");
  assert.equal(selected(fixture.render()), "pro");
  assert.deepEqual([...new URLSearchParams(fixture.location.search)], [["plan", "pro"]]);
});

test("all six rendered buttons send the matching full Creem quote, and pageshow restores checkout controls", async () => {
  const fixture = mount({ search: "?term=year&utm_source=fixture" });
  fixture.render();
  assert.equal(new URLSearchParams(fixture.location.search).has("term"), false);
  for (const [index, offer] of offers.entries()) {
    if (index === 3) {
      const [pro] = matching(fixture.render(), ({ type, props }) => type === "button" && props.children === "Pro");
      pro.props.onClick();
      assert.equal(new URLSearchParams(fixture.location.search).get("plan"), "pro");
      assert.equal(new URLSearchParams(fixture.location.search).get("utm_source"), "fixture");
      assert.equal(fixture.location.hash, "#plans");
    }
    const position = index % 3;
    const actions = buttons(fixture.render());
    assert.equal(actions.length, 3);
    actions[position].props.onClick();
    assert.ok(buttons(fixture.render()).every(({ props }) => props.disabled));
    await settle();
    assert.deepEqual(fixture.requests.at(-1).offer, offer);
    assert.equal(fixture.requests.at(-1).locale, "en");
    fixture.pageEvents.get("pageshow")({ persisted: true });
    assert.ok(buttons(fixture.render()).every(({ props }) => !props.disabled));
  }
  assert.equal(fixture.requests.length, 6);
  assert.equal(fixture.redirects.length, 6);
  assert.deepEqual(fixture.lists, [offers.slice(0, 3).map(({ id }) => id), offers.slice(3).map(({ id }) => id)]);
  assert.deepEqual(fixture.tracked, [
    ...offers.slice(0, 3).map(({ id }) => ["begin_checkout", id]),
    ["pricing_plan_select", { plan: "voice" }],
    ...offers.slice(3).map(({ id }) => ["begin_checkout", id]),
  ]);
  const [plus] = matching(fixture.render(), ({ type, props }) => type === "button" && props.children === "Plus");
  plus.props.onClick();
  assert.equal(new URLSearchParams(fixture.location.search).has("plan"), false);
});

test("expired and changed quotes use fresh attempts while ordinary failures keep their attempt", async () => {
  for (const code of ["creem_checkout_expired", "creem_quote_changed", "request_failed"]) {
    const fixture = mount({ respond: (_data, call) => call === 1
      ? Response.json({ error: code }, { status: code === "request_failed" ? 503 : 409 })
      : undefined });
    buttons(fixture.render())[1].props.onClick();
    await settle();
    if (code !== "creem_checkout_expired") {
      const tree = fixture.render();
      assert.equal(matching(tree, ({ props }) => props.role === "alert").length, 1);
      buttons(tree)[1].props.onClick();
      await settle();
    }
    const [first, second] = fixture.requests;
    assert.equal(fixture.requests.length, 2, code);
    assert.equal(second.offer.id, first.offer.id, code);
    assert.equal(second.attemptId === first.attemptId, code === "request_failed", code);
    assert.equal(second.offer.amount, first.offer.amount + (code === "creem_quote_changed" ? 100 : 0), code);
    assert.equal(fixture.refreshes(), code === "creem_quote_changed" ? 1 : 0, code);
  }
});

test("savings use matching currencies, a monthly anchor and the rounded App threshold", () => {
  const yearly = (amount) => offers.map((offer) => offer.id === "standard-yearly" ? { ...offer, amount } : offer);
  for (const [options, expected] of [
    [{}, "-40%"], [{ search: "?plan=pro" }, undefined],
    [{ catalogOffers: yearly(16050) }, undefined], [{ catalogOffers: yearly(16000) }, "-5%"],
    [{ catalogOffers: offers.filter(({ id }) => id !== "standard-monthly") }, undefined],
  ]) {
    const [badge] = nodesWith(mount(options).render(), "mk-price-savings");
    assert.equal(badge?.props.children.props.children, expected);
  }
});

test("live quotas update both tiers and regional App Store pricing still works", async () => {
  const plans = structuredClone(main.default.plans);
  plans.free.periodDays = 11;
  plans.free.translateCount = 111;
  plans["com.gpt.langpt.basic.1month"].audioMinutes = 678;
  plans["com.gpt.langpt.voice.1month"].voiceAgentMinutes = 147;
  const apple = {
    region: "JP", territory: "JPN", currency: "JPY", fetchedAt: "2099-12-01T00:00:00Z",
    prices: { "com.gpt.langpt.basic.1month": "1500", "com.gpt.langpt.basic.1year": "12000" },
  };
  const fixture = mount({ catalogOffers: [], plans, apple });
  fixture.render();
  await settle();
  fixture.render();
  await settle();
  const tree = fixture.render();
  assert.deepEqual(matching(tree, ({ type }) => type === "bdi").map(({ props }) => props.children),
    ["JPY\u00a01,500", "-33%", "JPY\u00a012,000"]);
  const links = matching(tree, ({ props }) => props.source?.startsWith("pricing-"));
  assert.deepEqual(links.map(({ props }) => props.source), ["pricing-basic-week", "pricing-basic-month", "pricing-basic-year"]);
  const [table] = nodesWith(tree, "mk-price-comparison-table");
  const groups = matching(table, ({ type }) => type === "tbody");
  assert.equal(matching(groups[1], ({ type }) => type === "td")[0].props.children.props.children[0], "678 min");
  assert.equal(matching(groups[2], ({ type }) => type === "td")[1].props.children.props.children[0], "147 min");
  assert.equal(nodesWith(tree, "mk-price-free").length, 0);
  const [freeView] = matching(tree, ({ type, props }) => type === "button" && props.children === "pricing.free");
  freeView.props.onClick();
  assert.equal(new URLSearchParams(fixture.location.search).get("plan"), "free");
  const freeTree = fixture.render();
  assert.equal(matching(freeTree, ({ props }) => props.source?.startsWith("pricing-")).length, 1);
  const [free] = nodesWith(freeTree, "mk-price-free");
  assert.ok(matching(free, ({ type }) => type === "li")[0].props.children.includes("111 translations every 11 days"));
});
