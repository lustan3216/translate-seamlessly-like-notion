import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";
import * as policy from "../src/pages/account-subscription-policy.ts";
import { subscriptionCopy } from "../src/translations/marketing/shared-account-subscription.ts";

const source = await readFile(new URL("../src/pages/AccountSubscription.tsx", import.meta.url), "utf8");
const { outputText } = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
});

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

function mountSubscription(appPage, { currentId = "voice-yearly", levels = {}, storage = new Map(), respond } = {}) {
  const current = offers.find(({ id }) => id === currentId);
  const target = offers.find(({ id }) => id === "voice-monthly");
  const billing = { entitlement: { source: "creem_live" }, subscription: { state: "active", offerId: current.id } };
  const groupLevels = { ...defaultLevels, ...levels };
  const plans = Object.fromEntries(offers.map(({ id }) => [id, { groupLevel: groupLevels[id] }]));
  Object.assign(plans[current.id], { features: [{ id: "translation" }], translateCount: -1 });
  const billingOffers = Object.fromEntries(offers.map((offer) => [offer.id, { ...offer, productId: offer.id }]));
  const requests = [];
  const updates = [];
  const state = [];
  let hook = 0;
  let operation;
  const modules = {
    react: {
      useState(initial) {
        const index = hook++;
        if (!(index in state)) state[index] = typeof initial === "function" ? initial() : initial;
        return [state[index], (value) => { state[index] = value; }];
      },
      useRef(initial) {
        const index = hook++;
        return state[index] ??= { current: initial };
      },
      useEffect() {},
    },
    "react/jsx-runtime": jsxRuntime,
    "@tanstack/react-query": { useQuery: () => quotaQuery },
    "@/components/FaqDetails": { default: "details" },
    "@/components/HugeIcon": { default: "HugeIcon" },
    "@/components/marketing/MarketingShell": {
      useMarketing: () => ({ currentLanguage: { code: "en" }, copy: { pricing: {} }, m: (key) => key }),
    },
    "@/components/ui/alert-dialog": Object.fromEntries(
      ["AlertDialog", "AlertDialogTrigger", "AlertDialogContent", "AlertDialogTitle", "AlertDialogDescription",
        "AlertDialogCancel", "AlertDialogAction"].map((name) => [name, name]),
    ),
    "@/lib/analytics": { track() {} },
    "@/lib/checkout-analytics": { trackBeginCheckout() {}, trackCreemOfferList: () => true },
    "@/lib/shared-account-client": {
      AccountRequestError,
      accountRequest: async (path, body, _signal, key) => {
        const request = { path, body: structuredClone(body), key };
        requests.push(request);
        return respond ? respond(request, billing) : billing;
      },
      readBillingAttempt: (scope) => structuredClone(storage.get(scope)),
      saveBillingAttempt: (scope, attempt) => {
        if (attempt) storage.set(scope, structuredClone(attempt));
        else storage.delete(scope);
      },
    },
    "@/lib/shared-account-preview": { formatCreemPrice: () => "USD 10.00" },
    "@/translations/marketing/shared-account": { sharedAccountCopy: () => ({ cancel: "Cancel", retry: "Retry" }) },
    "@/translations/marketing/shared-account-subscription": { subscriptionCopy },
    "@/translations/marketing/pricing.json": { default: { en: {} } },
    "@/translations/marketing/creem-preview.json": { default: { en: {} } },
    "./account-subscription-policy": policy,
  };
  let quotaQuery;
  const exports = {};
  runInNewContext(outputText, { exports, crypto, require: (name) => {
    assert.ok(modules[name], name);
    return modules[name];
  } });
  return {
    billing, current, target, requests, updates, storage,
    render(currentBilling = billing, quotas = { data: { plans, billingOffers } }) {
      hook = 0;
      quotaQuery = quotas;
      return exports.default({
        appPage, billing: currentBilling, accountId: "test-account", catalog: { offers }, busy: false, allowActions: true, allowCheckout: true,
        run: (action) => { operation = action(); return operation; }, onBillingChange: (status) => updates.push(status),
      });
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
    assert.ok(content);
    assert.equal(find(content, (node) => node.type === "AlertDialogTitle").props.children, "Switch at renewal");
    assert.ok(find(content, (node) => node.type === "AlertDialogCancel"));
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

    const standard = find(tree, (node) => node.type === "button" && node.props.children === "Standard");
    standard.props.onClick();
    assert.equal(radio(render()), undefined);
    assert.equal(trigger(render()).props.children.props.disabled, true);
    const voice = find(render(), (node) => node.type === "button" && node.props.children === "Voice");
    voice.props.onClick();
    assert.ok(find(render(), (node) => node.props.type === "radio" && node.props.value === current.id));
  });

  test(`${appPage ? "/account/app" : "/account"} lists the current Voice annual plan without accepting it as a selection`, () => {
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

test("the app keeps benefits in a closed disclosure and can retry a failed quota request", () => {
  const { current, render } = mountSubscription(true);
  const details = find(render(), (node) => node.type === "details");
  assert.equal(details.props.open, undefined);
  assert.equal(find(details, (node) => node.type === "summary").props.children, "nav.features");
  assert.ok(find(details, (node) => node.props.children === subscriptionCopy.en.benefits.translation));

  let retried = false;
  const failed = render(undefined, { isError: true, refetch: () => { retried = true; } });
  assert.equal(find(failed, (node) => node.type === "details"), undefined);
  assert.equal(find(failed, (node) => node.props.value === current.id).props.disabled, true);
  const retry = find(failed, (node) => node.type === "button" && node.props.children === "Retry");
  retry.props.onClick();
  assert.equal(retried, true);
});

test("the app offers resume as the primary action while cancellation is scheduled", async () => {
  const { billing, requests, render, operation } = mountSubscription(true);
  const tree = render({ ...billing, subscription: { ...billing.subscription, state: "scheduled_cancel" } });
  const primary = find(tree, (node) => node.props.className === "mk-subscription-primary");
  const resume = find(primary, (node) => node.type === "button");
  assert.equal(resume.props.children, subscriptionCopy.en.resumeSubscription);
  assert.ok(find(primary, (node) => node.props.children === copy.appResumeToChange));
  assert.equal(find(tree, (node) => node.props.type === "radio"), undefined);
  resume.props.onClick();
  await operation();
  assert.equal(requests[0].path, "/billing/resume");
});

const offerRadio = (tree, id) => find(tree, (node) => node.props.type === "radio" && node.props.value === id);
const namedButton = (tree, title) => find(tree, (node) => node.type === "button" && node.props.children === title);
const primary = (tree) => find(tree, (node) => node.props.className === "mk-subscription-primary");
const changeDialog = (tree) => find(primary(tree), (node) => node.type === "AlertDialogContent");
const changeAction = (tree) => find(changeDialog(tree), (node) => node.type === "AlertDialogAction");
const withSubscription = (billing, fields) => ({ ...billing, subscription: { ...billing.subscription, ...fields } });

function chooseOffer(render, id) {
  let tree = render();
  if (!offerRadio(tree, id)) {
    namedButton(tree, copy.names[id.split("-")[0]]).props.onClick();
    tree = render();
  }
  const radio = offerRadio(tree, id);
  assert.equal(radio.props.disabled, false);
  radio.props.onChange();
  return render();
}

function assertChangeCopy(tree, label, help) {
  const trigger = find(primary(tree), (node) => node.type === "AlertDialogTrigger");
  assert.equal(trigger.props.children.props.disabled, false);
  assert.equal(trigger.props.children.props.children, label);
  const dialog = changeDialog(tree);
  assert.equal(find(dialog, (node) => node.type === "AlertDialogTitle").props.children, label);
  assert.ok(find(dialog, (node) => node.type === "AlertDialogDescription").props.children.props.children.includes(help));
  assert.ok(find(primary(tree), (node) => node.type === "p" && node.props.children === help));
}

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

test("an App upgrade with a pending downgrade uses the web change-plan request and hides deferred alternatives", async () => {
  const payloads = [];
  for (const appPage of [true, false]) {
    const fixture = mountSubscription(appPage, { currentId: "standard-monthly", respond: ({ path }, billing) =>
      path === "/billing/status" ? scheduled : withSubscription(billing, { offerId: "voice-yearly", pendingChange: null }) });
    const scheduled = withSubscription(fixture.billing, { pendingChange: { offerId: "standard-weekly" } });
    const render = () => fixture.render(scheduled);
    if (appPage) assert.equal(offerRadio(render(), "standard-weekly"), undefined);
    namedButton(render(), copy.names.voice).props.onClick();
    if (appPage) assert.equal(offerRadio(render(), "voice-weekly"), undefined);
    const selected = chooseOffer(render, "voice-yearly");
    assertChangeCopy(selected, copy.switchNow, copy.proration);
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
  const selected = chooseOffer(() => fixture.render(scheduled), "standard-yearly");
  assertChangeCopy(selected, copy.switchNow, copy.changeResumesNow);
  assert.equal(namedButton(primary(selected), copy.resumeSubscription).props.className, "mk-button mk-button-secondary");
  changeAction(selected).props.onClick();
  await fixture.operation();
  assert.deepEqual(fixture.requests.map(({ path }) => path), ["/billing/change-plan"]);
});

test("the App hides immediate upgrades in grace and retains deferred changes", () => {
  const fixture = mountSubscription(true, { currentId: "standard-monthly" });
  const grace = withSubscription(fixture.billing, { state: "grace" });
  const render = () => fixture.render(grace);
  assert.ok(find(render(), (node) => node.props.role === "alert" && node.props.children === copy.appGracePayment));
  assert.equal(offerRadio(render(), "standard-yearly"), undefined);
  namedButton(render(), copy.names.voice).props.onClick();
  assert.equal(offerRadio(render(), "voice-yearly"), undefined);
  assert.equal(offerRadio(render(), "voice-monthly"), undefined);
  assertChangeCopy(chooseOffer(render, "voice-weekly"), copy.switchAtRenewal, copy.afterRenewal);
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
    [{ state: "scheduled_cancel", cancelAtPeriodEnd: true }, false],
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

test("the App hides targets when either group level is missing or invalid", () => {
  for (const value of [undefined, 0]) {
    for (const id of ["standard-monthly", "standard-yearly"]) {
      const { render } = mountSubscription(true, { currentId: "standard-monthly", levels: { [id]: value } });
      const tree = render();
      assert.equal(offerRadio(tree, "standard-yearly"), undefined);
      assert.equal(offerRadio(tree, "standard-monthly").props.disabled, true);
    }
  }
});
