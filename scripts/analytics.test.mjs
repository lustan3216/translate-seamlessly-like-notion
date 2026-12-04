import assert from "node:assert/strict";
import { test } from "node:test";
import { track } from "../src/lib/analytics.ts";
import { bindCheckoutQuote, trackBeginCheckout, trackPurchase } from "../src/lib/checkout-analytics.ts";

function storage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
    removeItem: (key) => entries.delete(key),
  };
}

function browser(context) {
  const events = [];
  globalThis.window = {
    sessionStorage: storage(),
    localStorage: storage(),
    gtag: (...args) => events.push(args),
  };
  context.after(() => { delete globalThis.window; });
  return events;
}

test("tracking tolerates SSR, an absent tag, and a failing tag", (context) => {
  assert.equal(track("login"), false);
  browser(context);
  delete window.gtag;
  assert.equal(track("login"), false);
  window.gtag = () => { throw new Error("blocked"); };
  assert.equal(track("login"), false);
});

test("checkout quotes round trip by transaction and preserve currency units", async (context) => {
  const events = browser(context);
  const fixture = [
    { id: "standard-weekly", currency: "USD", amount: 1234, expected: 12.34 },
    { id: "voice-monthly", currency: "JPY", amount: 1200, expected: 1200 },
    { id: "voice-yearly", currency: "KWD", amount: 1234, expected: 1.234 },
  ];
  for (const { id, currency, amount } of fixture) {
    trackBeginCheckout({ id, currency, amount });
    bindCheckoutQuote(id, `ch_${id}`);
  }
  for (const { id, currency, expected } of fixture.toReversed()) {
    const [plan, period] = id.split("-");
    const params = {
      currency, value: expected,
      items: [{
        item_id: id,
        item_name: plan === "standard" ? "AnyTranslator Standard" : "AnyTranslator Voice",
        item_category: plan, item_variant: period, price: expected, quantity: 1,
      }],
    };
    await trackPurchase(`ch_${id}`);
    assert.deepEqual(events[fixture.findIndex((offer) => offer.id === id)], ["event", "begin_checkout", params]);
    assert.deepEqual(events.at(-1), ["event", "purchase", { transaction_id: `ch_${id}`, ...params }]);
  }
  await trackPurchase("ch_without_quote");
  assert.deepEqual(events.at(-1), ["event", "purchase", { transaction_id: "ch_without_quote" }]);
});

test("purchase queues once during repeated confirmation, reload, and a new tab", async (context) => {
  const events = browser(context);
  const id = "ch_repeated";
  await Promise.all([trackPurchase(id), trackPurchase(id), trackPurchase(id)]);

  const reloaded = await import("../src/lib/checkout-analytics.ts?reload");
  const newTab = await import("../src/lib/checkout-analytics.ts?tab");
  await reloaded.trackPurchase(id);
  window.sessionStorage = storage();
  await newTab.trackPurchase(id);
  assert.deepEqual(events, [["event", "purchase", { transaction_id: id }]]);
});

test("same-origin tabs use the same purchase lock", async (context) => {
  const events = browser(context);
  let queue = Promise.resolve();
  const locks = [];
  window.navigator = { locks: { request(key, send) {
    locks.push(key);
    queue = queue.then(send);
    return queue;
  } } };
  const secondTab = await import("../src/lib/checkout-analytics.ts?simultaneous");
  const id = "ch_simultaneous";
  await Promise.all([trackPurchase(id), secondTab.trackPurchase(id)]);
  assert.equal(locks.length, 2);
  assert.equal(locks[0], locks[1]);
  assert.deepEqual(events, [["event", "purchase", { transaction_id: id }]]);
});

test("purchase can retry after missing gtag and tolerates storage access errors", async (context) => {
  const events = browser(context);
  const gtag = window.gtag;
  for (const type of ["sessionStorage", "localStorage"]) {
    Object.defineProperty(window, type, { get() { throw new Error("storage blocked"); } });
  }
  delete window.gtag;
  const id = "ch_retry";
  await trackPurchase(id);
  window.gtag = gtag;
  await trackPurchase(id);
  await trackPurchase(id);
  assert.deepEqual(events, [["event", "purchase", { transaction_id: id }]]);
});
