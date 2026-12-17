import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import { SITE_LOCALES } from "../src/lib/site-config.mjs";
import * as policy from "../src/pages/account-subscription-policy.ts";
import { subscriptionCopy } from "../src/translations/marketing/shared-account-subscription.ts";

async function compile(path) {
  const source = await readFile(new URL(path, import.meta.url), "utf8");
  return ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
  }).outputText;
}

const [outputText, accountClient] = await Promise.all([
  compile("../src/pages/AccountSubscription.tsx"),
  compile("../src/lib/shared-account-client.ts"),
]);

function find(node, predicate) {
  if (Array.isArray(node)) {
    for (const child of node) {
      const match = find(child, predicate);
      if (match) return match;
    }
  } else if (node?.props) {
    return predicate(node) ? node : find(node.props.children, predicate);
  }
}

const copy = subscriptionCopy.en;
const defaultLevels = {
  "standard-weekly": 6, "standard-monthly": 4, "standard-yearly": 2,
  "voice-weekly": 5, "voice-monthly": 3, "voice-yearly": 1,
};
const offers = Object.keys(defaultLevels).map((id) => {
  const [plan, period] = id.split("-");
  return { id, plan, period, amount: 1000, currency: "USD", taxMode: "inclusive", updatedAt: "2026-12-01T00:00:00Z" };
});
const attemptScope = "app.test-account";

class AccountRequestError extends Error {
  constructor(status, code) {
    super(code);
    this.status = status;
  }
}

function mountSubscription(appPage, { currentId = "voice-yearly", levels = {}, storage = new Map(), respond,
  catalogOffers = offers, locale = "en", platform,
} = {}) {
  const current = catalogOffers.find(({ id }) => id === currentId);
  const target = catalogOffers.find(({ id }) => id === "voice-monthly");
  const billing = { entitlement: { source: "creem_live" }, subscription: { state: "active", offerId: current.id } };
  const groupLevels = { ...defaultLevels, ...levels };
  const plans = Object.fromEntries(catalogOffers.map(({ id, period }) => [id, {
    groupLevel: groupLevels[id], audioMinutes: 2400, voiceAgentMinutes: 30,
    quotaPeriod: period === "weekly" ? "week" : "month",
  }]));
  Object.assign(plans[current.id], { features: [{ id: "translation" }], translateCount: -1 });
  const billingOffers = Object.fromEntries(catalogOffers.map((offer) => [offer.id, { ...offer, productId: offer.id }]));
  const requests = [];
  const updates = [];
  const navigations = [];
  const state = [];
  const timers = new Map();
  const effects = [];
  let latestBilling = billing;
  let hook = 0;
  let operation;
  let runningAction;
  let commit = [];
  const sameDependencies = (previous, next) => previous?.length === next.length &&
    next.every((dependency, index) => Object.is(dependency, previous[index]));
  const updateBilling = (status) => {
    latestBilling = status;
    updates.push(status);
  };
  const client = {};
  const scopeFor = (key) => key.replace(/^anytranslator\.creem\.billingAttempt\./, "");
  runInNewContext(accountClient, {
    exports: client,
    require: () => ({}),
    sessionStorage: {
      getItem: (key) => JSON.stringify(storage.get(scopeFor(key)) ?? null),
      setItem: (key, value) => storage.set(scopeFor(key), JSON.parse(value)),
      removeItem: (key) => storage.delete(scopeFor(key)),
    },
  });
  const exports = {};
  const renderJsx = (factory) => (type, props, key) => type === exports.AccountActionButton
    ? type(props, null) : factory(type, props, key);
  const modules = {
    react: {
      forwardRef: (render) => render,
      useState(initial) {
        const index = hook++;
        if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
        return [state[index], (value) => { state[index] = value; }];
      },
      useRef(initial) {
        const index = hook++;
        return state[index] ??= { current: initial };
      },
      useCallback(callback, dependencies) {
        const index = hook++;
        if (!sameDependencies(state[index]?.dependencies, dependencies)) state[index] = { callback, dependencies };
        return state[index].callback;
      },
      useEffect(effect, dependencies) {
        const index = hook++;
        const slot = effects[index] ??= {};
        if (sameDependencies(slot.dependencies, dependencies)) return;
        commit.push(() => {
          slot.cleanup?.();
          slot.dependencies = dependencies;
          slot.cleanup = effect();
        });
      },
    },
    "react/jsx-runtime": { ...jsxRuntime, jsx: renderJsx(jsxRuntime.jsx), jsxs: renderJsx(jsxRuntime.jsxs) },
    "@tanstack/react-query": { useQuery: () => quotaQuery },
    "@/components/FaqDetails": { default: "details" },
    "@/components/HugeIcon": { default: "HugeIcon" },
    "@/components/marketing/MarketingShell": {
      useMarketing: () => ({ currentLanguage: { code: locale }, copy: { pricing: {} }, m: (key) => key }),
    },
    "@/components/ui/alert-dialog": Object.fromEntries(
      ["AlertDialog", "AlertDialogTrigger", "AlertDialogContent", "AlertDialogTitle", "AlertDialogDescription",
        "AlertDialogCancel", "AlertDialogAction"].map((name) => [name, name]),
    ),
    "@/lib/analytics": { track() {} },
    "@/lib/checkout-analytics": { trackBeginCheckout() {}, trackCreemOfferList: () => true },
    "@/lib/shared-account-client": {
      AccountRequestError,
      visitCreem: (url) => navigations.push(url),
      accountRequest: async (path, body, _signal, key) => {
        const request = { path, body: structuredClone(body), key };
        requests.push(request);
        return respond ? respond(request, billing) : billing;
      },
      readBillingAttempt: client.readBillingAttempt,
      saveBillingAttempt: client.saveBillingAttempt,
    },
    "@/lib/shared-account-preview": { formatCreemPrice: () => "USD 10.00" },
    "@/translations/marketing/shared-account": {
      sharedAccountCopy: () => ({ cancel: "Cancel", retry: "Retry", choosePlan: "Choose a plan",
        error: "Something went wrong", paidUntil: "Paid until {date}" }),
    },
    "@/translations/marketing/shared-account-subscription": { subscriptionCopy },
    "@/translations/marketing/pricing.json": { default: { [locale]: {} } },
    "@/translations/marketing/creem-preview.json": { default: { [locale]: {} } },
    "./account-subscription-policy": policy,
  };
  let quotaQuery;
  const window = {
    setTimeout(callback, delay) {
      const id = Symbol();
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimeout(id) { timers.delete(id); },
  };
  runInNewContext(outputText, { exports, crypto, window, AbortController, require: (name) => {
    assert.ok(modules[name], name);
    return modules[name];
  } });
  return {
    billing, current, target, requests, updates, navigations, storage, timers,
    render(currentBilling = latestBilling, quotas = { data: { plans, billingOffers } }) {
      hook = 0;
      commit = [];
      quotaQuery = quotas;
      const tree = exports.default({
        appPage, platform, billing: currentBilling, accountId: "test-account", catalog: { offers: catalogOffers }, runningAction, allowActions: true, allowCheckout: true,
        run: (action, request) => {
          runningAction = action;
          operation = request().finally(() => { runningAction = undefined; });
          return operation;
        }, onBillingChange: updateBilling,
      });
      for (const effect of commit) effect();
      return tree;
    },
    async fireTimer(delay) {
      const scheduled = [...timers].find(([, timer]) => timer.delay === delay);
      assert.ok(scheduled, `No timer for ${delay} ms`);
      timers.delete(scheduled[0]);
      await scheduled[1].callback();
    },
    operation: () => operation,
  };
}

for (const appPage of [true, false]) {
  test(`${appPage ? "/account/app" : "/account"} requires explicit selection and dialog confirmation before changing plan`, async () => {
    const { current, target, requests, render, operation } = mountSubscription(appPage);
    const primary = (tree) => find(tree, (node) => node.props.className === "mk-subscription-primary");
    const trigger = (tree) => find(primary(tree), (node) => node.type === "AlertDialogTrigger");
    const radio = (tree) => find(tree, (node) => node.props.type === "radio" && node.props.value === target.id);

    let tree = render();
    assert.equal(radio(tree).props.checked, false);
    assert.equal(trigger(tree).props.children.props.disabled, true);

    assert.equal(radio(tree).props.value, target.id);
    radio(tree).props.onChange();
    tree = render();
    assert.equal(radio(tree).props.checked, true);
    const dialogTrigger = trigger(tree);
    assert.equal(dialogTrigger.props.children.props.disabled, false);
    // Radix owns opening and canceling. The trigger itself has no billing handler.
    assert.equal(dialogTrigger.props.asChild, true);
    assert.equal(dialogTrigger.props.children.props.onClick, undefined);
    const content = find(primary(tree), (node) => node.type === "AlertDialogContent");
    assertChangeCopy(tree, copy.switchAtRenewal, copy.afterRenewal);
    assert.deepEqual(requests, []);

    const action = find(content, (node) => node.type === "AlertDialogAction");
    assert.equal(action.props.disabled, false);
    action.props.onClick();
    await operation();
    const mutations = requests.filter(({ body }) => body);
    assert.equal(mutations.length, 1);
    assert.equal(mutations[0].path, "/billing/change-plan");
    assert.deepEqual(mutations[0].body, { offer: target });
    assert.equal(radio(render()).props.checked, false);

    const standard = tierButton(tree, "standard");
    standard.props.onClick();
    assert.equal(radio(render()), undefined);
    assert.equal(trigger(render()).props.children.props.disabled, true);
    const voice = tierButton(render(), "voice");
    voice.props.onClick();
    assert.ok(find(render(), (node) => node.props.type === "radio" && node.props.value === current.id));
  });

  test(`${appPage ? "/account/app" : "/account"} lists the current Pro annual plan without accepting it as a selection`, () => {
    const { current, requests, render } = mountSubscription(appPage);
    const tree = render();
    const row = find(tree, (node) => node.type === "label" && find(node, (child) => child.props.value === current.id));
    assert.ok(row);
    assert.ok(find(row, (node) => node.props.children === subscriptionCopy.en.inUse));
    const radio = find(row, (node) => node.props.type === "radio");
    assert.equal(radio.props.disabled, true);
    assert.equal(radio.props.checked, false);
    assert.equal(radio.props.onChange, undefined);
    const primary = find(tree, (node) => node.props.className === "mk-subscription-primary");
    assert.equal(find(primary, (node) => node.type === "AlertDialogTrigger").props.children.props.disabled, true);
    const confirm = find(primary, (node) => node.type === "AlertDialogAction");
    assert.equal(confirm.props.disabled, true);
    confirm.props.onClick();
    assert.deepEqual(requests, []);
  });
}

test("the web account can still purchase an expired plan again", () => {
  const { current, render } = mountSubscription(false);
  const expired = { enabled: true, entitlement: null, subscription: { state: "expired", offerId: current.id } };
  const tree = render(expired);
  const radio = find(tree, (node) => node.props.type === "radio" && node.props.value === current.id);
  assert.equal(radio.props.disabled, false);
  radio.props.onChange();
  assert.equal(find(render(), (node) => node.props.type === "radio" && node.props.value === current.id).props.checked, false);
  assert.equal(find(render(expired), (node) => node.props.type === "radio" && node.props.value === current.id).props.checked, true);
});

test("the web account retains the benefits disclosure and the App shows a quota error with retry", () => {
  const { current, render } = mountSubscription(true);
  assert.equal(find(render(), (node) => node.type === "details"), undefined);

  const details = find(mountSubscription(false).render(), (node) => node.type === "details");
  assert.equal(details.props.open, undefined);
  assert.equal(find(details, (node) => node.type === "summary").props.children, "nav.features");
  assert.ok(find(details, (node) => node.props.children === copy.benefits.translation));

  let retried = false;
  const quotas = { isError: true, isFetching: false, refetch: () => { retried = true; } };
  const failed = render(undefined, quotas);
  assert.equal(find(failed, (node) => node.props.children === "nav.features"), undefined);
  assert.equal(offerRadio(failed, current.id).props.disabled, true);
  assert.equal(offerRadio(failed, "voice-monthly").props.disabled, true);
  const notice = find(failed, (node) => node.props.className === "mk-account-notice");
  assert.ok(find(notice, (node) => node.props.role === "alert" && node.props.children === "Something went wrong"));
  namedButton(notice, "Retry").props.onClick();
  assert.equal(retried, true);
  assert.equal(namedButton(render(undefined, { ...quotas, isFetching: true }), "Retry").props.disabled, true);
});

const offerRadio = (tree, id) => find(tree, (node) => node.props.type === "radio" && node.props.value === id);
const namedButton = (tree, title) => find(tree, (node) => node.type === "button" && node.props.children === title);
const tierButton = (tree, tier) => namedButton(tree, copy.names[tier]);
const billingButton = (tree) => find(tree, (node) => node.type === "button" && node.props["aria-labelledby"] === "subscription-portal-label");
const primary = (tree) => find(tree, (node) => node.props.className === "mk-subscription-primary");
const changeDialog = (tree) => find(primary(tree), (node) => node.type === "AlertDialogContent");
const changeAction = (tree) => find(changeDialog(tree), (node) => node.type === "AlertDialogAction");
const withSubscription = (billing, fields) => ({ ...billing, subscription: { ...billing.subscription, ...fields } });

test("Android App entries hide plan changes, checkout and payment retries but keep cancellation", async () => {
  const offer = offers.find(({ id }) => id === "voice-monthly");
  const storage = new Map([[attemptScope, { action: "change-plan", offer, timing: "deferred", key: crypto.randomUUID() }]]);
  const portalUrl = "https://billing.example/portal";
  const cancellation = Promise.withResolvers();
  const fixture = mountSubscription(true, { platform: "android", storage, respond: ({ path }) =>
    path === "/billing/portal" ? { portalUrl } : cancellation.promise });
  const periodEndsAt = "2099-12-20T12:00:00Z";
  for (const state of ["active", "scheduled_cancel", "grace", "expired"]) {
    const billing = withSubscription(fixture.billing, { state, periodEndsAt, expiresAt: periodEndsAt });
    const tree = fixture.render({ ...billing, enabled: true, entitlement: state === "expired" ? null : billing.entitlement });
    assert.ok(find(tree, (node) => node.props.className?.includes("mk-subscription-summary")));
    assert.ok(billingButton(tree));
    assert.equal(find(tree, (node) => node.props.name === "account-offer"), undefined);
    assert.equal(find(tree, (node) => node.props.children === "Choose a plan"), undefined);
    assert.equal(primary(tree), undefined);
    assert.equal(namedButton(tree, "Retry"), undefined);
    if (state === "active") {
      assert.ok(find(tree, (node) => typeof node.props.children === "string" && node.props.children.startsWith("Renews on ")));
    }
  }
  assert.deepEqual(fixture.requests, []);
  assert.equal(fixture.timers.size, 0);

  const scheduled = withSubscription(fixture.billing, { pendingChange: { offerId: offer.id, effectiveAt: periodEndsAt } });
  const tree = fixture.render(scheduled);
  assert.ok(find(tree, (node) => node.props.role === "status" && node.props.children.includes(copy.names.monthly)));
  namedButton(tree, copy.cancelChange).props.onClick();
  const waiting = fixture.render(scheduled);
  assert.equal(find(waiting, (node) => node.props.name === "account-offer"), undefined);
  assert.ok(find(waiting, (node) => node.type === "button" && node.props["aria-busy"]));
  cancellation.resolve(withSubscription(fixture.billing, { pendingChange: null }));
  await fixture.operation();
  billingButton(fixture.render()).props.onClick();
  await fixture.operation();
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/cancel-pending-change", "/billing/portal"]);
  assert.deepEqual(fixture.navigations, [portalUrl]);
});

test("App entries without a platform keep plan changes and their existing retry, with checkout off", () => {
  const fixture = mountSubscription(true, { currentId: "standard-monthly" });
  assertChangeCopy(chooseOffer(fixture.render, "standard-yearly"), copy.switchNow, copy.proration);
  assertChangeCopy(chooseOffer(fixture.render, "standard-weekly"), copy.switchAtRenewal, copy.afterRenewal);
  const expired = withSubscription(fixture.billing, { state: "expired" });
  assert.equal(primary(fixture.render({ ...expired, enabled: true, entitlement: null })), undefined);

  const offer = offers.find(({ id }) => id === "voice-monthly");
  const storage = new Map([[attemptScope, { action: "change-plan", offer, timing: "deferred", key: crypto.randomUUID() }]]);
  const pending = mountSubscription(true, { storage }).render();
  assert.ok(namedButton(pending, "Retry"));
  assert.ok(billingButton(pending));
});

function chooseOffer(render, id) {
  let tree = render();
  if (!offerRadio(tree, id)) {
    tierButton(tree, id.split("-")[0]).props.onClick();
    tree = render();
  }
  const radio = offerRadio(tree, id);
  assert.equal(radio.props.disabled, false);
  radio.props.onChange();
  return render();
}

function assertChangeCopy(tree, label, help, appPage = true, inlineHelp = help) {
  const trigger = find(primary(tree), (node) => node.type === "AlertDialogTrigger");
  assert.equal(trigger.props.children.props.disabled, false);
  assert.equal(trigger.props.children.props.children, label);
  const dialog = changeDialog(tree);
  const title = find(dialog, (node) => node.type === "AlertDialogTitle").props.children;
  const [plan, description] = find(dialog, (node) => node.type === "AlertDialogDescription").props.children.props.children;
  const action = changeAction(tree);
  assert.equal(plan.type, "strong");
  assert.equal(plan.props.className, "block");
  assert.equal(find(dialog, (node) => node.type === "AlertDialogCancel").props.children, "Cancel");
  if (label === copy.switchNow) {
    assert.match(dialog.props.className, /\bmk-subscription-dialog-charge\b/);
    const [icon, heading] = title.props.children;
    assert.equal(icon.type, "HugeIcon");
    assert.equal(icon.props.name, "credit-card");
    assert.equal(heading, copy.confirmSwitchTitle);
    const [warning, renewal] = description.props.children;
    assert.equal(warning.props.children, copy.confirmSwitchCharge);
    assert.equal(renewal?.props?.children, help === copy.changeResumesNow ? copy.changeResumesNow : undefined);
    assert.equal(action.props.children, copy.confirmSwitchAction);
    assert.equal(dialog.props.className.includes("mk-subscription-dialog-paywall"), !appPage);
    assert.equal(action.props.className, appPage ? "mk-button mk-button-danger" : "mk-button");
  } else {
    assert.equal(dialog.props.className, "marketing-site mk-subscription-dialog");
    assert.equal(title, label);
    assert.equal(description, help);
    assert.equal(action.props.children, label);
    assert.equal(action.props.className, "mk-button");
  }
  assert.ok(find(primary(tree), (node) => node.type === "p" && node.props.children === inlineHelp));
}

test("the web and App entry use the same billing management button in every subscription state", async () => {
  const portalUrl = "https://billing.example/portal";
  const billingGroup = (tree) => find(tree, (node) => node.props.id === "subscription-billing");
  for (const appPage of [false, true]) {
    for (const state of ["active", "scheduled_cancel", "grace", "expired"]) {
      const fixture = mountSubscription(appPage, { respond: () => ({ portalUrl }) });
      const periodEndsAt = "2026-12-20T12:00:00Z";
      const billing = withSubscription(fixture.billing, { state, periodEndsAt });
      if (state === "expired") billing.entitlement = null;
      const tree = fixture.render(billing);
      const group = billingGroup(tree);
      const section = group.type(group.props);
      assert.equal(find(section, (node) => node.props.id === section.props["aria-labelledby"]).props.children, copy.billingSectionTitle);
      const button = billingButton(section);
      assert.equal(find(section, (node) => node.type === "AlertDialog"), undefined);
      const row = find(button, (node) => node.props.id === "subscription-portal");
      const content = row.type(row.props);
      assert.equal(find(content, (node) => node.props.id === button.props["aria-labelledby"]).props.children,
        "Subscription & billing");
      assert.equal(find(content, (node) => node.props.id === button.props["aria-describedby"]).props.children,
        "Stop or resume renewal, update your card, and download invoices.");
      if (state === "scheduled_cancel") {
        const date = new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(periodEndsAt));
        assert.ok(find(tree, (node) => node.props.children === copy.endsOn.replace("{date}", date)));
        const trigger = find(primary(tree), (node) => node.type === "AlertDialogTrigger");
        assert.equal(trigger.props.children.props.disabled, true);
        assert.ok(find(tree, (node) => node.props.type === "radio"));
      }
      button.props.onClick();
      await fixture.operation();
      assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/portal"]);
      assert.deepEqual(fixture.navigations, [portalUrl]);
    }
    const { billing, render } = mountSubscription(appPage);
    assert.equal(billingGroup(render({ ...billing, hasPortal: false })), undefined);
  }
});

test("every website locale has localized confirmation, billing management, and account section copy", () => {
  for (const { code } of SITE_LOCALES) {
    for (const key of ["confirmSwitchTitle", "confirmSwitchCharge", "confirmSwitchAction", "crossPeriodAtRenewal",
      "manageBilling", "manageBillingHelp", "sectionTitle", "billingSectionTitle", "accountSectionTitle",
      "supportSectionTitle", "deleteAccountSummary", "supportSummary", "changeResumesNow", "changeResumesAtRenewal"]) {
      const value = subscriptionCopy[code]?.[key]?.trim();
      assert.ok(value, `${code}.${key}`);
      // Italian and Dutch use the same spelling for the noun “account”.
      if (code !== "en" && !(key === "accountSectionTitle" && ["it", "nl"].includes(code))) {
        assert.notEqual(value.toLowerCase(), copy[key].toLowerCase(), `${code}.${key}`);
      }
    }
  }
});

test("the App lets subscribers scheduled to cancel choose and confirm a plan change that resumes renewal", async () => {
  for (const [id, label, help, changedSubscription] of [
    ["standard-weekly", copy.switchAtRenewal, copy.changeResumesAtRenewal, { pendingChange: { offerId: "standard-weekly" } }],
    ["voice-yearly", copy.switchNow, copy.changeResumesNow, { offerId: "voice-yearly" }],
  ]) {
    const fixture = mountSubscription(true, { currentId: "standard-monthly", respond: ({ path }, billing) =>
      path === "/billing/status" ? scheduled : withSubscription(billing, { cancelAtPeriodEnd: false, ...changedSubscription }) });
    const scheduled = withSubscription(fixture.billing, { state: "scheduled_cancel", cancelAtPeriodEnd: true });
    const render = () => fixture.render(scheduled);
    assert.equal(offerRadio(render(), fixture.current.id).props.disabled, true);
    const tree = chooseOffer(render, id);
    assert.equal(offerRadio(tree, id).props.checked, true);
    assertChangeCopy(tree, label, help);
    assert.deepEqual(fixture.requests, []);
    changeAction(tree).props.onClick();
    await fixture.operation();
    assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/status", "/billing/change-plan"]);
    assert.deepEqual(fixture.requests[1].body, { offer: offers.find((offer) => offer.id === id) });
    assert.ok(find(fixture.render(), (node) => node.props.role === "status" && node.props.children === copy.updated));
  }
});

test("the confirmed plan button keeps its label and spins while the billing request is pending", async () => {
  for (const appPage of [true, false]) {
    for (const [offerId, label] of [["standard-yearly", copy.switchNow], ["standard-weekly", copy.switchAtRenewal]]) {
      const result = Promise.withResolvers();
      const fixture = mountSubscription(appPage, { currentId: "standard-monthly", respond: ({ path }, billing) =>
        path === "/billing/status" ? billing : result.promise });
      const tree = chooseOffer(fixture.render, offerId);
      changeAction(tree).props.onClick();
      await Promise.resolve();
      const waiting = fixture.render();
      const button = find(primary(waiting), (node) => node.type === "button" && node.props["aria-busy"]);
      assert.equal(button.props["aria-disabled"], true);
      assert.equal(button.props.children.props.children[1], label);
      assert.ok(find(button, (node) => node.type === "HugeIcon" && node.props.name === "loading-03"));
      assert.equal(billingButton(waiting).props["aria-busy"], undefined);
      result.resolve(fixture.billing);
      await fixture.operation();
      assert.equal(find(fixture.render(), (node) => node.type === "button" && node.props["aria-busy"]), undefined);
    }
  }
});

test("the cancel change button keeps spinning when the scheduled offer is absent from the catalog", async () => {
  const result = Promise.withResolvers();
  const fixture = mountSubscription(true, { respond: () => result.promise });
  const scheduled = withSubscription(fixture.billing, { pendingChange: { offerId: "retired-offer" } });
  namedButton(fixture.render(scheduled), copy.cancelChange).props.onClick();
  const waiting = fixture.render(scheduled);
  const button = find(waiting, (node) => node.type === "button" && node.props["aria-busy"]);
  assert.match(button.props.className, /\bmk-subscription-cancel-change\b/);
  assert.equal(button.props["aria-disabled"], true);
  assert.ok(find(button, (node) => node.type === "HugeIcon" && node.props.name === "loading-03"));
  result.resolve(withSubscription(fixture.billing, { pendingChange: null }));
  await fixture.operation();
  assert.equal(find(fixture.render(), (node) => node.type === "button" && node.props["aria-busy"]), undefined);
});

test("only newly deferred cross-period changes explain the current-period restriction", () => {
  for (const appPage of [true, false]) {
    for (const [id, flag, label, help, inlineHelp] of [
      ["standard-yearly", true, copy.switchAtRenewal, copy.afterRenewal, copy.crossPeriodAtRenewal],
      ["voice-monthly", true, copy.switchNow, copy.proration],
      ["standard-weekly", true, copy.switchAtRenewal, copy.afterRenewal],
      ["standard-yearly", false, copy.switchNow, copy.proration],
      ["standard-yearly", undefined, copy.switchNow, copy.proration],
    ]) {
      const fixture = mountSubscription(appPage, { currentId: "standard-monthly" });
      const billing = flag === undefined ? fixture.billing : withSubscription(fixture.billing, { crossPeriodAtRenewal: flag });
      const tree = chooseOffer(() => fixture.render(billing), id);
      assertChangeCopy(tree, label, help, appPage, inlineHelp);
    }

    const annual = mountSubscription(appPage, {
      currentId: "standard-yearly", levels: { "standard-monthly": 1 },
    });
    const restricted = withSubscription(annual.billing, { crossPeriodAtRenewal: true });
    const monthly = chooseOffer(() => annual.render(restricted), "standard-monthly");
    assertChangeCopy(monthly, copy.switchAtRenewal, copy.afterRenewal, appPage, copy.crossPeriodAtRenewal);
  }
});

test("the web deferred dialog still discloses reactivated renewal when the cross-period rule applies", () => {
  const fixture = mountSubscription(false, { currentId: "standard-monthly" });
  const scheduled = withSubscription(fixture.billing, {
    state: "scheduled_cancel", cancelAtPeriodEnd: true, crossPeriodAtRenewal: true,
  });
  const tree = chooseOffer(() => fixture.render(scheduled), "standard-yearly");
  assertChangeCopy(tree, copy.switchAtRenewal, copy.changeResumesAtRenewal, false, copy.crossPeriodAtRenewal);
});

test("the web card uses App quota copy and shows annual savings only against a comparable monthly offer", () => {
  const yearly = "standard-yearly";
  const row = (tree, id) => find(tree, (node) => node.type === "label" && !!offerRadio(node, id));
  const badge = (node) => find(node, (child) => child.props.className?.includes("mk-subscription-badge-savings"));
  for (const [annualQuote, expected] of [[{ amount: 8000 }, 33], [{ amount: 11700 }], [{ currency: "EUR" }], [{ taxMode: "exclusive" }]]) {
    const catalogOffers = offers.map((offer) => offer.id === yearly ? { ...offer, ...annualQuote } : offer);
    const { render } = mountSubscription(false, { currentId: "standard-monthly", catalogOffers, locale: "zh-tw" });
    const tree = render();
    const monthly = row(tree, "standard-monthly");
    const annual = row(tree, yearly);
    assert.ok(namedButton(tree, "Plus"));
    assert.ok(namedButton(tree, "Pro"));
    assert.ok(find(monthly, (node) => node.type === "strong" && node.props.children === "Plus · 月繳"));
    assert.equal(monthly.props["data-selected"], undefined);
    assert.equal(offerRadio(monthly, "standard-monthly").props.checked, false);
    assert.ok(find(monthly, (node) => node.type === "bdi" && node.props.children === "2,400"));
    assert.ok(find(monthly, (node) => node.props.children?.[0] === "語音翻譯 · 每月 "));
    assert.equal(find(annual, (node) => node.type === "small").props.children, "/年");
    assert.equal(badge(annual)?.props.children.join(""), expected === undefined ? undefined : `-${expected}%`);
    offerRadio(annual, yearly).props.onChange();
    assert.equal(row(render(), "standard-monthly").props["data-selected"], undefined);
    assert.equal(row(render(), yearly).props["data-selected"], true);
  }
});

test("the web account shows the current price, expiration, and an unselected mark", () => {
  const { billing, render } = mountSubscription(false, { currentId: "standard-monthly" });
  const periodEndsAt = "2026-12-20T12:00:00Z";
  const tree = render(withSubscription(billing, { periodEndsAt }));
  const row = find(tree, (node) => node.type === "label" && !!offerRadio(node, "standard-monthly"));
  const price = (id) => find(find(tree, (node) => node.type === "label" && !!offerRadio(node, id)),
    (node) => node.props.className === "mk-subscription-price");
  assert.equal(find(price("standard-monthly"), (node) => node.type === "bdi").props.children, "USD 10.00");
  for (const [period, unit] of [["weekly", "/week"], ["monthly", "/month"], ["yearly", "/year"]]) {
    assert.equal(find(price(`standard-${period}`), (node) => node.type === "small").props.children, unit);
  }
  const date = new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(periodEndsAt));
  assert.ok(find(row, (node) => node.props.children === `Paid until ${date}`));
  assert.ok(find(row, (node) => node.props.children === copy.inUse));
  assert.equal(row.props["data-selected"], undefined);
  const mark = find(row, (node) => node.props.className === "mk-subscription-mark");
  assert.equal(mark.props.children, false);
});

test("the App distinguishes immediate and renewal changes and posts the full quote only after confirmation", async () => {
  const cases = [
    ["standard-yearly", {}, copy.switchNow, copy.proration],
    ["voice-monthly", {}, copy.switchNow, copy.proration],
    ["voice-yearly", {}, copy.switchNow, copy.proration],
    ["standard-weekly", {}, copy.switchAtRenewal, copy.afterRenewal],
    ["standard-yearly", { "standard-yearly": 4 }, copy.switchAtRenewal, copy.afterRenewal],
    ["voice-monthly", { "voice-monthly": 4 }, copy.switchNow, copy.proration],
  ];
  for (const [id, levels, label, help] of cases) {
    const { render, requests, operation } = mountSubscription(true, { currentId: "standard-monthly", levels });
    assert.ok(offerRadio(render(), "standard-weekly"));
    assert.ok(offerRadio(render(), "standard-yearly"));
    const tree = chooseOffer(render, id);
    assert.equal(offerRadio(tree, id).props.checked, true);
    assertChangeCopy(tree, label, help);
    assert.deepEqual(requests, []);
    changeAction(tree).props.onClick();
    await operation();
    assert.deepEqual(requests.map(({ path }) => path), ["/billing/status", "/billing/change-plan"]);
    assert.deepEqual(requests[1].body, { offer: offers.find((offer) => offer.id === id) });
    assert.match(requests[1].key, /^[\da-f-]{36}$/);
  }
});

test("an App upgrade with a pending downgrade uses the same change-plan request as the web", async () => {
  const payloads = [];
  for (const appPage of [true, false]) {
    const fixture = mountSubscription(appPage, { currentId: "standard-monthly", respond: ({ path }, billing) =>
      path === "/billing/status" ? scheduled : withSubscription(billing, { offerId: "voice-yearly", pendingChange: null }) });
    const scheduled = withSubscription(fixture.billing, { pendingChange: { offerId: "standard-weekly" } });
    const render = () => fixture.render(scheduled);
    if (appPage) assert.equal(offerRadio(render(), "standard-weekly").props.disabled, true);
    tierButton(render(), "voice").props.onClick();
    if (appPage) assert.equal(offerRadio(render(), "voice-weekly").props.disabled, true);
    const selected = chooseOffer(render, "voice-yearly");
    assertChangeCopy(selected, copy.switchNow, copy.proration, appPage);
    changeAction(selected).props.onClick();
    await fixture.operation();
    assert.equal(fixture.updates.at(-1).subscription.pendingChange, null);
    assert.deepEqual(fixture.requests.filter(({ body }) => body).map(({ path }) => path), ["/billing/change-plan"]);
    payloads.push(fixture.requests.at(-1).body);
  }
  assert.deepEqual(payloads[0], payloads[1]);
});

test("scheduled cancellation lets the web change-plan request resume renewal and upgrade together", async () => {
  const fixture = mountSubscription(false, { currentId: "standard-monthly" });
  const scheduled = withSubscription(fixture.billing, { state: "scheduled_cancel", cancelAtPeriodEnd: true });
  const render = () => fixture.render(scheduled);
  assertChangeCopy(chooseOffer(render, "standard-weekly"), copy.switchAtRenewal, copy.changeResumesAtRenewal);
  const selected = chooseOffer(render, "standard-yearly");
  assertChangeCopy(selected, copy.switchNow, copy.changeResumesNow, false);
  changeAction(selected).props.onClick();
  await fixture.operation();
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/change-plan"]);
});

test("the App disables immediate upgrades in grace and retains deferred changes", () => {
  const fixture = mountSubscription(true, { currentId: "standard-monthly" });
  const grace = withSubscription(fixture.billing, { state: "grace" });
  const render = () => fixture.render(grace);
  assert.ok(find(render(), (node) => node.props.role === "alert" && node.props.children === copy.appGracePayment));
  assert.equal(offerRadio(render(), "standard-yearly").props.disabled, true);
  tierButton(render(), "voice").props.onClick();
  assert.equal(offerRadio(render(), "voice-yearly").props.disabled, true);
  assert.equal(offerRadio(render(), "voice-monthly").props.disabled, true);
  assertChangeCopy(chooseOffer(render, "voice-weekly"), copy.switchAtRenewal, copy.afterRenewal);
});

test("scheduled changes appear in the summary card or fall back to a notice when the summary is hidden", async () => {
  for (const appPage of [true, false]) {
    const fixture = mountSubscription(appPage, { respond: (_request, billing) => withSubscription(billing, { pendingChange: null }) });
    const scheduled = withSubscription(fixture.billing, { pendingChange: { offerId: "voice-monthly" } });
    const summary = (tree) => find(tree, (node) => node.props.className?.includes("mk-subscription-summary"));
    const note = (plan) => (node) => node.props.role === "status"
      && node.props.children === copy.changeAfterPayment.replace("{plan}", plan + copy.names.separator + copy.names.monthly);
    if (!appPage) {
      const tree = fixture.render(scheduled);
      assert.equal(summary(tree), undefined);
      const notice = find(tree, (node) => node.props.className === "mk-account-notice");
      assert.ok(find(notice, note(copy.names.voice)));
      assert.ok(namedButton(notice, copy.cancelChange));
      tierButton(tree, "standard").props.onClick();
    }

    const tree = fixture.render(scheduled);
    const card = summary(tree);
    assert.ok(find(card, note(copy.names.voice)));
    const cancel = namedButton(card, copy.cancelChange);
    assert.equal(namedButton(tree, copy.cancelChange), cancel);
    assert.equal(find(tree, (node) => node.props.className === "mk-account-notice"), undefined);
    cancel.props.onClick();
    await fixture.operation();
    assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/cancel-pending-change"]);
    assert.ok(find(fixture.render(), (node) => node.props.role === "status" && node.props.children === copy.changeCanceled));
  }
});

test("an App scheduled change keeps both tiers and all offers visible with blocked radios disabled", () => {
  const { billing, current, render } = mountSubscription(true);
  const selectedOffer = "voice-weekly";
  offerRadio(render(), selectedOffer).props.onChange();
  const scheduled = withSubscription(billing, { pendingChange: { offerId: "voice-monthly" } });
  let tree = render(scheduled);
  const hint = (node) => node.props.children === copy.cancelBeforeScheduling;
  assert.ok(find(tree, hint));
  assert.equal(find(tree, (node) => node.type === "AlertDialogTrigger").props.children.props.disabled, true);
  const currentRow = find(tree, (node) => node.type === "label" && !!offerRadio(node, current.id));
  assert.equal(currentRow.props["data-current"], true);
  assert.ok(find(currentRow, (node) => node.props.children === copy.inUse));

  for (const tier of ["voice", "standard"]) {
    const tab = tierButton(tree, tier);
    assert.equal(tab.props.disabled, false);
    tab.props.onClick();
    tree = render(scheduled);
    for (const { id } of offers.filter(({ plan }) => plan === tier)) {
      const radio = offerRadio(tree, id);
      assert.equal(radio.props.disabled, true, id);
      assert.equal(radio.props.checked, false, id);
      assert.equal(radio.props.onChange, undefined, id);
    }
    const list = find(tree, (node) => node.type === "fieldset");
    const planSection = find(tree, (node) => Array.isArray(node.props.children) && node.props.children.includes(list));
    assert.equal(planSection.props.children[planSection.props.children.indexOf(list) + 1], find(tree, hint));
  }
  assert.equal(find(render(), hint), undefined);
});

const webAttemptScope = "test-account";
const annualOffer = offers.find(({ id }) => id === "standard-yearly");
const confirming = (tree) => find(tree, (node) => node.props.role === "status" && node.props.children === copy.pending);

test("reloading a confirmed billing attempt clears storage and shows the action's success status", () => {
  for (const [action, fields] of [
    ["change-plan", { offerId: annualOffer.id }],
    ["change-plan", { pendingChange: { offerId: annualOffer.id } }],
    ["cancel-pending-change", { pendingChange: null }],
  ]) {
    const attempt = { key: crypto.randomUUID(), action, offer: action === "change-plan" ? annualOffer : undefined };
    const storage = new Map([[webAttemptScope, attempt]]);
    const fixture = mountSubscription(false, { currentId: "standard-monthly", storage });
    const updatedBilling = withSubscription(fixture.billing, fields);
    const tree = fixture.render(updatedBilling);
    assert.equal(confirming(tree), undefined);
    assert.equal(namedButton(tree, "Retry"), undefined);
    assert.equal(storage.has(webAttemptScope), false);
    const notice = action === "cancel-pending-change" ? copy.changeCanceled : copy.updated;
    assert.ok(find(fixture.render(updatedBilling), (node) => node.props.role === "status" && node.props.children === notice));
    assert.deepEqual(fixture.requests, []);
    assert.equal(fixture.timers.size, 0);
  }
});

test("old cancellation and resumption attempts are discarded on both pages without polling or retrying", () => {
  for (const appPage of [false, true]) {
    const scope = appPage ? attemptScope : webAttemptScope;
    for (const action of ["cancel", "resume"]) {
      const storage = new Map([[scope, { action, key: crypto.randomUUID() }]]);
      const fixture = mountSubscription(appPage, { storage });
      const tree = fixture.render();
      assert.equal(confirming(tree), undefined);
      assert.equal(namedButton(tree, "Retry"), undefined);
      assert.ok(billingButton(tree));
      assert.equal(storage.has(scope), false);
      assert.equal(fixture.timers.size, 0);
      assert.deepEqual(fixture.requests, []);
    }
  }
});

test("a 202 plan change remains pending through unmatched status and clears after a read confirms it", async () => {
  let reads = 0;
  const fixture = mountSubscription(false, { currentId: "standard-monthly", respond: ({ body }, billing) => {
    if (body) return { ...billing, operationPending: true };
    return ++reads === 1 ? billing : withSubscription(billing, { offerId: annualOffer.id });
  } });
  changeAction(chooseOffer(fixture.render, annualOffer.id)).props.onClick();
  await fixture.operation();
  const attempt = fixture.storage.get(webAttemptScope);
  assert.ok(confirming(fixture.render()));
  await fixture.fireTimer(3_000);
  const waiting = fixture.render();
  assert.ok(confirming(waiting));
  assert.ok(namedButton(waiting, "Retry"));
  assert.deepEqual(fixture.storage.get(webAttemptScope), attempt);
  await fixture.fireTimer(3_000);
  fixture.render();
  const completed = fixture.render();
  assert.ok(find(completed, (node) => node.props.role === "status" && node.props.children === copy.updated));
  assert.equal(namedButton(completed, "Retry"), undefined);
  assert.equal(fixture.storage.has(webAttemptScope), false);
  assert.equal(fixture.timers.size, 0);
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/change-plan", "/billing/status", "/billing/status"]);
});

test("polling times out without clearing an unresolved attempt and retry checks status before posting", async () => {
  const attempt = { key: crypto.randomUUID(), action: "change-plan", offer: annualOffer };
  const storage = new Map([[webAttemptScope, attempt]]);
  const fixture = mountSubscription(false, { currentId: "standard-monthly", storage,
    respond: ({ path }, billing) => {
      assert.equal(path, "/billing/status");
      return withSubscription(billing, { offerId: annualOffer.id });
    },
  });
  fixture.render();
  await fixture.fireTimer(120_000);
  const waiting = fixture.render();
  assert.ok(confirming(waiting));
  assert.deepEqual(storage.get(webAttemptScope), attempt);
  assert.equal(fixture.timers.size, 0);
  namedButton(waiting, "Retry").props.onClick();
  await fixture.operation();
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/status"]);
  assert.equal(storage.has(webAttemptScope), false);
  assert.equal(confirming(fixture.render()), undefined);
});

test("an App immediate upgrade survives a pending response and return with the same idempotency key", async () => {
  const fixture = mountSubscription(true, { currentId: "standard-monthly", respond: ({ path }, billing) =>
    path === "/billing/status" ? billing : { ...billing, operationPending: true } });
  changeAction(chooseOffer(fixture.render, "standard-yearly")).props.onClick();
  await fixture.operation();
  const attempt = fixture.storage.get(attemptScope);
  assert.equal(attempt.timing, "immediate");
  assert.equal(attempt.key, fixture.requests[1].key);

  const returned = mountSubscription(true, { currentId: "standard-monthly", storage: fixture.storage,
    respond: ({ path }, billing) => path === "/billing/status" ? billing : withSubscription(billing, { offerId: attempt.offer.id }) });
  const tree = returned.render();
  assert.ok(find(tree, (node) => node.props.role === "status" && node.props.children === copy.pending));
  assert.deepEqual(returned.requests, []);
  namedButton(tree, "Retry").props.onClick();
  await returned.operation();
  assert.deepEqual(returned.requests.map(({ path }) => path), ["/billing/status", "/billing/change-plan"]);
  assert.deepEqual(returned.requests[1], fixture.requests[1]);
  assert.equal(returned.updates.at(-1).subscription.offerId, attempt.offer.id);
  assert.equal(returned.storage.has(attemptScope), false);
});

test("the App refreshes billing and drops returned attempts that already applied or are no longer immediate", async () => {
  const offer = offers.find(({ id }) => id === "voice-monthly");
  for (const [fields, completed] of [
    [{ offerId: offer.id }, true],
    [{ offerId: "voice-yearly" }, false],
    [{ state: "expired" }, false],
    [{ state: "grace" }, false],
  ]) {
    const attempt = { action: "change-plan", key: crypto.randomUUID(), offer, timing: "immediate" };
    const storage = new Map([[attemptScope, attempt]]);
    const fixture = mountSubscription(true, { currentId: "standard-monthly", storage,
      respond: ({ path }, billing) => {
        assert.equal(path, "/billing/status");
        return withSubscription(billing, fields);
      } });
    namedButton(fixture.render(), "Retry").props.onClick();
    if (completed) await fixture.operation();
    else await assert.rejects(fixture.operation(), /creem_subscription_changed/);
    assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/status"]);
    assert.deepEqual(fixture.updates, [withSubscription(fixture.billing, fields)]);
    assert.equal(storage.has(attemptScope), false);
  }
});

test("the App does not charge when a confirmed deferred change becomes immediate before submission", async () => {
  const fixture = mountSubscription(true, { currentId: "voice-yearly", respond: ({ path }, billing) => {
    assert.equal(path, "/billing/status");
    return withSubscription(billing, { offerId: "standard-monthly" });
  } });
  const selected = chooseOffer(fixture.render, "voice-monthly");
  assertChangeCopy(selected, copy.switchAtRenewal, copy.afterRenewal);
  changeAction(selected).props.onClick();
  await assert.rejects(fixture.operation(), /creem_subscription_changed/);
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/status"]);
});

test("an App cross-period change is revalidated against the latest restriction before submission", async () => {
  const fixture = mountSubscription(true, { currentId: "standard-monthly", respond: ({ path }, billing) => {
    assert.equal(path, "/billing/status");
    return withSubscription(billing, { crossPeriodAtRenewal: true });
  } });
  const selected = chooseOffer(fixture.render, "standard-yearly");
  assertChangeCopy(selected, copy.switchNow, copy.proration);
  changeAction(selected).props.onClick();
  await assert.rejects(fixture.operation(), /creem_subscription_changed/);
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/status"]);
});

test("the App clears an upgrade attempt rejected by the Worker with the App-session purchase block", async () => {
  const fixture = mountSubscription(true, { currentId: "standard-monthly", respond: ({ path }, billing) => {
    if (path === "/billing/status") return billing;
    throw new AccountRequestError(403, "creem_app_session_purchase_blocked");
  } });
  changeAction(chooseOffer(fixture.render, "standard-yearly")).props.onClick();
  await assert.rejects(fixture.operation(), /creem_app_session_purchase_blocked/);
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/status", "/billing/change-plan"]);
  assert.equal(fixture.storage.has(attemptScope), false);
});

test("the App exposes no checkout for unsubscribed or expired accounts even with checkout enabled", () => {
  const { current, render, requests } = mountSubscription(true);
  for (const subscription of [null, { state: "expired", offerId: current.id }]) {
    const tree = render({ enabled: true, entitlement: null, subscription });
    assert.equal(find(tree, (node) => node.props.type === "radio"), undefined);
    assert.equal(primary(tree), undefined);
  }
  assert.deepEqual(requests, []);
});

test("the App disables targets when either group level is missing or invalid", () => {
  for (const value of [undefined, 0]) {
    for (const id of ["standard-monthly", "standard-yearly"]) {
      const { render } = mountSubscription(true, { currentId: "standard-monthly", levels: { [id]: value } });
      const tree = render();
      assert.equal(offerRadio(tree, "standard-yearly").props.disabled, true);
      assert.equal(offerRadio(tree, "standard-monthly").props.disabled, true);
    }
  }
});
