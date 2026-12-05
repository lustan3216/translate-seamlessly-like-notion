import type { AccountBilling } from "@/lib/shared-account-client";
import type { BillingPeriod, CreemOffer } from "@/lib/shared-account-preview";

type PlanTerms = { groupLevel?: number; period?: BillingPeriod };
export type PlanChangeTiming = "deferred" | "immediate";

const APP_PAGE_ALLOW_PURCHASE = false;

export function appAllowsPlanAction(timing?: PlanChangeTiming | "checkout") {
  // owner 2026-12-03: existing subscribers may upgrade (charged now) from the App page; new checkout stays off.
  return timing === "deferred" || timing === "immediate" || (timing === "checkout" && APP_PAGE_ALLOW_PURCHASE);
}

export function appPlanChangeTiming(subscription: AccountBilling["subscription"], offerId: CreemOffer["id"], timing: PlanChangeTiming | undefined) {
  if (!appAllowsPlanAction(timing) || offerId === subscription?.pendingChange?.offerId
    || (timing === "deferred" && subscription?.pendingChange)) return;
  const state = subscription?.state;
  if (state === "active" || state === "scheduled_cancel" || (state === "grace" && timing === "deferred")) return timing;
}

export function appPlanOffers(offers: readonly CreemOffer[], timingFor: (offer: CreemOffer) => PlanChangeTiming | undefined,
  subscription: NonNullable<AccountBilling["subscription"]>) {
  return offers.filter((offer) => offer.id === subscription.offerId || appPlanChangeTiming(subscription, offer.id, timingFor(offer)));
}

export function appNextCharge(subscription: AccountBilling["subscription"], offers: readonly CreemOffer[], now = Date.now()) {
  if (subscription?.state !== "active" || subscription.cancelAtPeriodEnd) return;

  const { pendingChange, offerId, periodEndsAt } = subscription;
  const date = Date.parse((pendingChange ? pendingChange.effectiveAt : periodEndsAt) ?? "");
  if (!(date > now)) return;

  const nextOfferId = pendingChange ? pendingChange.offerId : offerId;
  const offer = offers.find(({ id }) => id === nextOfferId);
  if (offer) return { date, offer };
}

export function planChangeTiming(current: PlanTerms, target: PlanTerms, crossPeriodAtRenewal?: boolean): PlanChangeTiming | undefined {
  const fromLevel = current.groupLevel;
  const toLevel = target.groupLevel;
  if (!Number.isSafeInteger(fromLevel) || !Number.isSafeInteger(toLevel)
    || fromLevel < 1 || toLevel < 1 || !current.period || !target.period) return;

  const crossPeriod = target.period !== current.period;
  return toLevel > fromLevel || (crossPeriod && (toLevel === fromLevel || crossPeriodAtRenewal === true))
    ? "deferred" : "immediate";
}
