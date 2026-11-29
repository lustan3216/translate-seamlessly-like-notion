import { track } from "./analytics.ts";
import { creemPrice } from "./creem-price.ts";
import type { BillingPeriod, BillingPlan, CreemOffer } from "./shared-account-preview.ts";

const prefix = "anytranslator.analytics";
const sentPurchases = new Set<string>();

function creemItem(offerId: CreemOffer["id"], price: number) {
  const [plan, period] = offerId.split("-") as [BillingPlan, BillingPeriod];
  return {
    item_id: offerId,
    item_name: plan === "standard" ? "AnyTranslator Standard" : "AnyTranslator Voice",
    item_category: plan,
    item_variant: period,
    price,
    quantity: 1,
  };
}

export function trackCreemOfferList(offers: CreemOffer[]) {
  const currency = offers[0]?.currency;
  return offers.length > 0 && track("view_item_list", {
    ...(offers.every((offer) => offer.currency === currency) && { currency }),
    items: offers.map((offer) => creemItem(offer.id, creemPrice(offer).value)),
  });
}

export function trackBeginCheckout(offer: CreemOffer) {
  const { value } = creemPrice(offer);
  const params = { currency: offer.currency, value, items: [creemItem(offer.id, value)] };
  try {
    window.sessionStorage.setItem(`${prefix}.offer.${offer.id}`, JSON.stringify({ offerId: offer.id, ...params }));
  } catch { /* Checkout still works if browser storage is unavailable. */ }
  track("begin_checkout", params);
}

export function bindCheckoutQuote(offerId: CreemOffer["id"], checkoutId: string) {
  try {
    const storage = window.sessionStorage;
    const offerKey = `${prefix}.offer.${offerId}`;
    const quote = storage.getItem(offerKey);
    if (quote) storage.setItem(`${prefix}.quote.${checkoutId}`, quote);
    storage.removeItem(offerKey);
  } catch { /* A return without the original quote still has the transaction ID. */ }
}

function readCheckoutQuote(checkoutId: string) {
  try {
    const quote = JSON.parse(window.sessionStorage.getItem(`${prefix}.quote.${checkoutId}`) ?? "null");
    if (typeof quote?.offerId !== "string" || !/^(standard|voice)-(weekly|monthly|yearly)$/.test(quote.offerId)
      || typeof quote.currency !== "string" || !/^[A-Z]{3}$/.test(quote.currency)
      || !Number.isFinite(quote.value) || quote.value < 0) return;
    return { currency: quote.currency, value: quote.value, items: [creemItem(quote.offerId, quote.value)] };
  } catch { /* An unreadable quote has no reported value. */ }
}

export async function trackPurchase(checkoutId: string) {
  if (typeof window === "undefined" || !/^ch_[A-Za-z0-9_-]+$/.test(checkoutId)) return;
  const key = `${prefix}.purchase.${checkoutId}`;
  const stores = ["sessionStorage", "localStorage"] as const;
  const send = () => {
    if (sentPurchases.has(checkoutId)) return;
    for (const store of stores) {
      try { if (window[store].getItem(key) === "1") return; }
      catch { /* The other store or the current document may still deduplicate. */ }
    }
    if (!track("purchase", { transaction_id: checkoutId, ...readCheckoutQuote(checkoutId) })) return;
    sentPurchases.add(checkoutId);
    for (const store of stores) {
      try { window[store].setItem(key, "1"); }
      catch { /* The in-memory marker still deduplicates within the page. */ }
    }
  };

  // Serialize the storage check and event across tabs on the same origin.
  try {
    if (window.navigator?.locks) {
      await window.navigator.locks.request(key, send);
      return;
    }
  } catch { /* Embedded or restricted browsers may deny Web Locks. */ }
  send();
}
