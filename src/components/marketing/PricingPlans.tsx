/// <reference lib="es2021.intl" />
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import AppStoreLink from "@/components/AppStoreLink";
import HugeIcon from "@/components/HugeIcon";
import { useLocation, useNavigate } from "react-router-dom";
import { track } from "@/lib/analytics";
import { trackBeginCheckout, trackCreemOfferList } from "@/lib/checkout-analytics";
import { creemPrice } from "@/lib/creem-price";
import { useCreemOffer, type BillingPeriod, type CreemOffer } from "@/lib/shared-account-preview";
import { accountRequest, AccountRequestError, clearStoredCheckoutAttempt, readCheckoutAttempt, visitCreem } from "@/lib/shared-account-client";
import { sharedAccountCopy } from "@/translations/marketing/shared-account";
import { guestCheckoutCopy } from "@/translations/marketing/shared-account-guest";
import creemCopy from "@/translations/marketing/creem-preview.json";
import { Arrow, useMarketing } from "./MarketingShell";
import pricing from "@/translations/marketing/pricing.json";
import comparison from "@/translations/marketing/plan-comparison.json";
import currentPricing from "@/data/main-pricing.json";
import ascPrices from "@/data/asc-prices.json";
import { snapshotQuote } from "@/data/asc-price-snapshot.mjs";
import "./PricingPlans.css";

const billingOptions = ["week", "month", "year"] as const;
type Billing = (typeof billingOptions)[number];
type Storefront = { territory: string; currency: string; prices: Record<string, string> };
type PriceQuote = Storefront & { fetchedAt: string; region: string };
type PlanQuotas = typeof currentPricing.plans;
type PlanId = keyof PlanQuotas;
const tiers = {
  plus: { name: "Plus", product: "basic", offer: "standard", subscribe: "subscribePlus" },
  pro: { name: "Pro", product: "voice", offer: "voice", subscribe: "subscribePro" },
} as const;
type Tier = keyof typeof tiers;
type PlanView = "free" | Tier;
type PaidProduct = Exclude<PlanId, "free">;
type ShownPrice = { amount: number; currency: string; label: string };
const copy: Record<string, Record<string, string>> = pricing;
const comparisonCopy: Record<string, Record<string, string>> = comparison.locales;
const tierOrder = ["plus", "pro"] as const;
const planViews = ["free", ...tierOrder] as const;
const subscribeToPrerender = () => () => {};
const offerPeriods: Record<Billing, BillingPeriod> = { week: "weekly", month: "monthly", year: "yearly" };
const pricePeriods: Record<Billing, string> = { week: "perWeek", month: "perMonth", year: "perYear" };

function productId(tier: Tier, billing: Billing): PaidProduct {
  return `com.gpt.langpt.${tiers[tier].product}.1${billing}`;
}

function shownPrice(locale: string, product: PaidProduct, offer?: CreemOffer, storefront?: Storefront): ShownPrice | undefined {
  if (offer) {
    const { formatter, value } = creemPrice(offer, locale);
    return { amount: value, currency: offer.currency, label: formatter.format(value) };
  }
  const amount = Number(storefront?.prices[product]);
  if (!storefront || !Number.isFinite(amount) || amount <= 0) return undefined;
  const { currency } = storefront;
  const label = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    currencyDisplay: "code",
    ...(Number.isInteger(amount) && { minimumFractionDigits: 0 }),
  }).format(amount);
  return { amount, currency, label };
}

// Keep the twelve-month anchor and the rounded 5% threshold from the App.
function annualSavings(month?: ShownPrice, year?: ShownPrice) {
  if (!month || !year || month.currency !== year.currency) return undefined;
  const anchor = month.amount * 12;
  if (anchor <= 0 || year.amount >= anchor) return undefined;
  const percent = Math.round(100 * (1 - year.amount / anchor));
  return percent >= 5 ? percent : undefined;
}

function isRegion(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z]{2}$/.test(value);
}

function browserRegion() {
  const languages = navigator.languages?.length ? navigator.languages : [navigator.language];
  const locales = languages.flatMap((language) => {
    try { return [new Intl.Locale(language)]; } catch { return []; }
  });
  return locales.find(({ region }) => isRegion(region))?.region
    ?? locales[0]?.maximize().region ?? "US";
}

function readJson(url: string, signal: AbortSignal) {
  return fetch(url, { signal }).then((response) => response.ok ? response.json() : null).catch(() => null);
}

function isPriceQuote(value: PriceQuote | null, region: string): value is PriceQuote {
  return !!value && value.region === region && /^[A-Z]{3}$/.test(value.territory) &&
    /^[A-Z]{3}$/.test(value.currency) && Number.isFinite(Date.parse(value.fetchedAt)) &&
    !!value.prices && typeof value.prices === "object" && !Array.isArray(value.prices) &&
    Object.values(value.prices).every((price) => typeof price === "string" && /^\d+(?:\.\d+)?$/.test(price));
}

function isPlanQuotas(value: Partial<PlanQuotas> | null | undefined): value is PlanQuotas {
  return !!value && Number.isInteger(value.free?.periodDays) && value.free.periodDays > 0 &&
    (Object.keys(currentPricing.plans) as PlanId[]).every((id) => {
      const quota = value[id];
      return !!quota && ["week", "month"].includes(quota.quotaPeriod) &&
        [quota.translateCount, quota.audioMinutes, quota.voiceAgentMinutes, quota.helperCount]
          .every((amount) => Number.isFinite(amount) && amount >= -1);
    });
}

export default function PricingPlans() {
  const { m, currentLanguage, copy: currentCopy } = useMarketing();
  const mainCopy = currentCopy.pricing;
  const locale = currentLanguage.code;
  const messages = creemCopy[locale];
  const { search, hash } = useLocation();
  const navigate = useNavigate();
  const plan = new URLSearchParams(search).get("plan");
  const requested: PlanView = plan === "free" || plan === "pro" ? plan : "plus";
  // The host serves the canonical Plus prerender for every query variant.
  const selected = useSyncExternalStore(subscribeToPrerender, () => requested, (): PlanView =>
    typeof document !== "undefined" && document.querySelector('#root[data-prerendered] .mk-price-comparison-table[data-selected="plus"]')
      ? "plus" : requested);
  const [selectedRegion, setSelectedRegion] = useState<string>();
  const [liveQuotes, setLiveQuotes] = useState<Record<string, PriceQuote>>({});
  const [quotas, setQuotas] = useState<PlanQuotas>(currentPricing.plans);
  const [submitting, setSubmitting] = useState<CreemOffer["id"]>();
  const [checkoutError, setCheckoutError] = useState<{ id: CreemOffer["id"]; code: string }>();
  const request = useRef<AbortController | null>(null);
  const attempts = useRef(new Map<CreemOffer["id"], string>());
  const trackedOfferLists = useRef(new Set<Tier>());
  const catalog = useCreemOffer();
  const paidTier = selected === "free" ? undefined : selected;
  const plans = !paidTier ? [] : billingOptions.map((billing) => {
    const tier = tiers[paidTier];
    const product = productId(paidTier, billing);
    const offerId = `${tier.offer}-${offerPeriods[billing]}` as const;
    const offer = catalog.guestCheckoutEnabled ? catalog.offers?.find(({ id }) => id === offerId) : undefined;
    return { tier, billing, product, quota: quotas[product], offerId, offer };
  });
  const needsApplePrices = !catalog.loading && plans.some(({ offer }) => !offer);
  const p = (key: string) => copy[locale][key];
  const app = comparisonCopy[locale];
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 });
  const snapshot = selectedRegion && snapshotQuote(ascPrices, selectedRegion);
  const live = selectedRegion ? liveQuotes[selectedRegion] : undefined;
  const storefront = live && (!snapshot || live.fetchedAt >= snapshot.fetchedAt) ? live : snapshot;

  useEffect(() => {
    const next = new URLSearchParams(search);
    if (!next.has("term") && !(requested === "plus" && next.has("plan"))) return;
    next.delete("term");
    if (requested === "plus") next.delete("plan");
    navigate({ search: next.toString(), hash }, { replace: true });
  }, [search, hash, requested, navigate]);

  useEffect(() => {
    if (!paidTier || trackedOfferLists.current.has(paidTier) || catalog.loading) return;
    if (trackCreemOfferList(plans.flatMap(({ offer }) => offer ? [offer] : []))) {
      trackedOfferLists.current.add(paidTier);
    }
  }, [catalog.loading, plans, paidTier]);

  useEffect(() => {
    if (!needsApplePrices || selectedRegion) return;
    const controller = new AbortController();
    let unmounted = false;
    const timeout = window.setTimeout(() => controller.abort(), 4_000);
    void readJson("/api/asc-prices", controller.signal).then((data) => {
      if (!unmounted) setSelectedRegion(isRegion(data?.region) ? data.region : browserRegion());
    }).finally(() => window.clearTimeout(timeout));
    return () => {
      unmounted = true;
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [needsApplePrices, selectedRegion]);

  useEffect(() => {
    if (!needsApplePrices || !selectedRegion) return;
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 8_000);
    void readJson(`/api/asc-prices?region=${selectedRegion}`, controller.signal).then((data) => {
      if (!controller.signal.aborted && isPriceQuote(data, selectedRegion)) {
        setLiveQuotes((quotes) => ({ ...quotes, [selectedRegion]: data }));
      }
    }).finally(() => window.clearTimeout(timeout));
    return () => {
      controller.abort();
      window.clearTimeout(timeout);
    };
  }, [needsApplePrices, selectedRegion]);

  useEffect(() => {
    const controller = new AbortController();
    void readJson("/api/plan-quotas", controller.signal).then((data) => {
      if (!controller.signal.aborted && isPlanQuotas(data?.plans)) setQuotas(data.plans);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function restore(event: PageTransitionEvent) {
      if (!event.persisted) return;
      request.current?.abort();
      request.current = null;
      setSubmitting(undefined);
    }
    window.addEventListener("pageshow", restore);
    return () => {
      request.current?.abort();
      request.current = null;
      window.removeEventListener("pageshow", restore);
    };
  }, []);

  async function startCheckout(offer: CreemOffer) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSubmitting(offer.id);
    setCheckoutError(undefined);
    function resetAttempt() {
      attempts.current.delete(offer.id);
      clearStoredCheckoutAttempt(offer.id);
    }

    function submit() {
      const attemptId = attempts.current.get(offer.id) ?? readCheckoutAttempt(offer.id);
      attempts.current.set(offer.id, attemptId);
      return accountRequest<{ checkoutUrl: string }>("/billing/guest-checkout", {
        attemptId, offer, locale,
      }, controller.signal);
    }
    try {
      trackBeginCheckout(offer);
      const { checkoutUrl } = await submit().catch((failure) => {
        if (controller.signal.aborted || !(failure instanceof AccountRequestError)
          || failure.status !== 409 || failure.message !== "creem_checkout_expired") throw failure;
        resetAttempt();
        return submit();
      });
      if (!controller.signal.aborted) {
        visitCreem(checkoutUrl, true, offer.id);
        resetAttempt();
      }
    } catch (failure) {
      if (controller.signal.aborted) return;
      const code = failure instanceof AccountRequestError ? failure.message : "request_failed";
      if (failure instanceof AccountRequestError && failure.status === 409) {
        if (code === "creem_checkout_expired" || code === "creem_quote_changed") resetAttempt();
        if (code === "creem_quote_changed") await catalog.refetch();
      }
      if (controller.signal.aborted) return;
      setCheckoutError({ id: offer.id, code });
      request.current = null;
      setSubmitting(undefined);
    }
  }

  const prices = plans.map(({ product, offer }) => shownPrice(locale, product, offer, storefront || undefined));
  const savings = catalog.loading ? undefined : annualSavings(prices[1], prices[2]);
  const free = quotas.free;
  const freeDays = free.periodDays;
  const freeQuota = p(freeDays === 1 ? "freeQuotaDay" : freeDays === 7 ? "freeQuotaWeek" :
    freeDays === 30 ? "freeQuotaMonth" : "freeQuotaDays");
  function freeAllowance(value: number, amount: string) {
    return value === -1 ? p("unlimited")
      : freeQuota.replace("{amount}", amount).replace("{days}", number.format(freeDays));
  }
  const category = new Intl.PluralRules(locale).select(free.translateCount);
  const translations = p(category === "one" ? "translationCountOne" :
    category === "few" ? "translationCountFew" : "translationCountOther");
  function paidMinutes(feature: string, value: number, period: PlanQuotas[PaidProduct]["quotaPeriod"]) {
    return app[period === "week" ? "PlanFeatureMinutesPerWeek" : "PlanFeatureMinutesPerMonth"]
      .replace(/@feature/g, feature).replace(/@minutes/g, number.format(value));
  }

  return (
    <>
      <div className="mk-wrap">
        <div className="mk-blog-filters mk-pricing-tiers" role="group" aria-label={m("pricing.title")}>
          {planViews.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={selected === option}
              className={selected === option ? "is-active" : ""}
              disabled={!!submitting}
              onClick={() => {
                if (option === selected) return;
                track("pricing_plan_select", { plan: option === "free" ? option : tiers[option].offer });
                const next = new URLSearchParams(search);
                next.delete("term");
                if (option === "plus") next.delete("plan");
                else next.set("plan", option);
                navigate({ search: next.toString(), hash }, { replace: true });
              }}
            >
              {option === "free" ? m("pricing.free") : tiers[option].name}
            </button>
          ))}
        </div>
      </div>
      <section className="mk-wrap mk-pricing-grid" aria-label={m("nav.pricing")}>
        {plans.map(({ tier, billing, quota, offerId, offer }, index) => {
          const price = prices[index];
          const waiting = catalog.loading;
          const pricePending = waiting || (!offer && !selectedRegion);
          const monthly = billing === "month";
          const errorCode = checkoutError?.id === offerId ? checkoutError.code : undefined;
          const actionClass = monthly ? "mk-button" : "mk-button mk-button-secondary";
          return (
            <article key={offerId} className={`mk-price-card ${monthly ? "mk-price-pro" : ""}`.trimEnd()}>
              <div className="mk-card-top">
                <h2>{p(billing)}</h2>
                {billing === "year" && savings !== undefined && (
                  <span className="mk-price-savings"><bdi>{new Intl.NumberFormat(locale, { style: "percent" }).format(-savings / 100)}</bdi></span>
                )}
              </div>
              <div className="mk-price-details" aria-live="polite" aria-busy={pricePending}>
                <p className="mk-price-amount">
                  {pricePending
                    ? <span className="mk-price-placeholder" aria-hidden="true" />
                    : price
                      ? <><bdi>{price.label}</bdi> <span className="mk-price-period">{p(pricePeriods[billing])}</span></>
                      : <span className="mk-price-period">{p("priceUnavailable")}</span>}
                </p>
                {offer?.taxMode === "exclusive" && <p className="mk-small">{messages.taxAtCheckout}</p>}
              </div>
              <ul className="mk-price-allowances">
                <li>{quota.audioMinutes < 0 ? app.PlanQuotaUnlimitedAudio
                  : paidMinutes(app.AudioQuotaLabel, quota.audioMinutes, quota.quotaPeriod)}</li>
                <li>{quota.voiceAgentMinutes < 0 ? `${app.VoiceAgentAgent} · ${app.UsageUnlimited}`
                  : paidMinutes(app.VoiceAgentAgent, quota.voiceAgentMinutes, quota.quotaPeriod)}</li>
              </ul>
              {billing === "year" && <p className="mk-small">{mainCopy.annualQuotaNote}</p>}
              {errorCode && <p role="alert">{errorCode === "creem_quote_changed" ? messages.quoteChanged
                : errorCode === "creem_checkout_expired" ? guestCheckoutCopy[locale].checkoutExpired
                : sharedAccountCopy(locale).error}</p>}
              <div className="mk-price-action">
                {waiting ? <div className="mk-price-action-placeholder" aria-hidden="true" /> : offer ? (
                  <button className={actionClass} type="button" disabled={!!submitting}
                    aria-busy={submitting === offer.id} onClick={() => void startCheckout(offer)}>
                    {p(tier.subscribe)} <span className="mk-sr-only">· {p(billing)}</span>
                    <Arrow />
                  </button>
                ) : (
                  <AppStoreLink source={`pricing-${tier.product}-${billing}`} className={actionClass}>
                    {p(tier.subscribe)} <span className="mk-sr-only">· {p(billing)} ({p("subscribeInApp")})</span>
                    <Arrow />
                  </AppStoreLink>
                )}
              </div>
            </article>
          );
        })}
        {selected === "free" && (
          <article className="mk-price-card mk-price-free">
            <h2>{m("pricing.free")}</h2>
            <p>{mainCopy.freeAllowance}</p>
            <p className="mk-price-amount">{m("pricing.freePrice")}</p>
            <ul className="mk-price-allowances">
              <li>{m("feature.text")} · {freeAllowance(free.translateCount, translations.replace("{count}", number.format(free.translateCount)))}</li>
              <li>{mainCopy.voiceLabel} · {freeAllowance(free.audioMinutes, `${number.format(free.audioMinutes)} ${p("minutes")}`)}</li>
              <li>{mainCopy.chatVoiceLabel} · {freeAllowance(free.voiceAgentMinutes, `${number.format(free.voiceAgentMinutes)} ${p("minutes")}`)}</li>
            </ul>
            <div className="mk-price-invite">
              <h3>{p("inviteTitle")}</h3>
              <p>{p("inviteBody")}</p>
              <p className="mk-small">{p("inviteLimit")}</p>
            </div>
            <div className="mk-price-action">
              <AppStoreLink source="pricing-free-month" className="mk-button mk-button-secondary">
                {m("download.ios")}
                <Arrow />
              </AppStoreLink>
            </div>
          </article>
        )}
      </section>
      <section className="mk-wrap mk-price-comparison" aria-labelledby="pricing-comparison-heading">
        <table className="mk-price-comparison-table" aria-labelledby="pricing-comparison-heading" data-selected={selected}>
          <thead>
            <tr>
              <th scope="col" id="pricing-comparison-heading">
                {app.PlanComparisonEntry.replace(/@plus/g, tiers.plus.name).replace(/@pro/g, tiers.pro.name)}
              </th>
              {tierOrder.map((option) => <th key={option} scope="col">{tiers[option].name}</th>)}
            </tr>
          </thead>
          {comparison.groups.map(({ id, titleKey, quotaKey, features }) => (
            <tbody key={id}>
              <tr className="mk-price-group">
                <th scope="rowgroup">{app[titleKey]}</th>
                {tierOrder.map((option) => {
                  const quota = quotas[productId(option, "month")];
                  const amount = quota[quotaKey as "translateCount" | "audioMinutes" | "voiceAgentMinutes"];
                  return (
                    <td key={option}>
                      {amount < 0 ? app.PlanComparisonUnlimited : (
                        <>
                          {id === "text" ? number.format(amount) : `${number.format(amount)} ${app.comparisonMinutesUnit}`}
                          <small>{app[quota.quotaPeriod === "week" ? "PlanComparisonPerWeek" : "PlanComparisonPerMonth"]}</small>
                        </>
                      )}
                    </td>
                  );
                })}
              </tr>
              {features.map(({ id: featureId, titleKey: featureTitle, detailKey, needsVoicePlan }) => (
                <tr key={featureId}>
                  <th scope="row">
                    {app[featureTitle]}
                    {detailKey && <small>{app[detailKey]}</small>}
                  </th>
                  {tierOrder.map((option) => {
                    const included = !needsVoicePlan || option === "pro";
                    return (
                      <td key={option}>
                        <HugeIcon name={included ? "tick-02" : "minus-sign"} className="mk-price-mark" />
                        <span className="mk-sr-only">{app[included ? "PlanComparisonIncluded" : "PlanComparisonNotIncluded"]}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </section>
      <div className="mk-wrap mk-pricing-note">
        {needsApplePrices && (
          <p className="mk-small" role="status">
            {storefront
              ? p("lastChecked").replace("{date}", new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(storefront.fetchedAt)))
              : selectedRegion && p("regionUnavailable")}
          </p>
        )}
        <p className="mk-small">{mainCopy.legacyNote}</p>
        <p className="mk-small">{mainCopy.quotaNote}</p>
      </div>
    </>
  );
}
