import { forwardRef, useCallback, useEffect, useRef, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import FaqDetails from "@/components/FaqDetails";
import HugeIcon from "@/components/HugeIcon";
import { useMarketing } from "@/components/marketing/MarketingShell";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { track } from "@/lib/analytics";
import type { AccountAppLaunch } from "@/lib/account-app-entry";
import { trackBeginCheckout, trackCreemOfferList } from "@/lib/checkout-analytics";
import {
  accountRequest, AccountRequestError, readAccountPlanQuotas, visitCreem,
  readBillingAttempt, saveBillingAttempt, type BillingAttempt, type SubscriptionAction,
  type AccountBilling, type AccountPlanQuota,
} from "@/lib/shared-account-client";
import { formatCreemPrice, type BillingPeriod, type BillingPlan, type CreemOffer, type useCreemOffer } from "@/lib/shared-account-preview";
import { sharedAccountCopy } from "@/translations/marketing/shared-account";
import { subscriptionCopy } from "@/translations/marketing/shared-account-subscription";
import pricingCopy from "@/translations/marketing/pricing.json";
import creemCopy from "@/translations/marketing/creem-preview.json";
import { appAllowsPlanAction, appNextCharge, appPlanChangeTiming, appPlanOffers, planChangeTiming } from "./account-subscription-policy";

const tiers = ["standard", "voice"] as const;
const periods = ["weekly", "monthly", "yearly"] as const;
const priceUnit = { weekly: "perWeek", monthly: "perMonth", yearly: "perYear" } as const;
const states = { active: "inUse", scheduled_cancel: "scheduledCancel", grace: "grace", expired: "expired" } as const;
const billingConflicts = new Set([
  "creem_same_plan", "creem_billing_operation_pending", "creem_subscription_inactive",
  "creem_subscription_changed", "creem_subscription_cancel_scheduled",
  "creem_no_pending_plan_change", "creem_plan_change_already_pending",
]);

export type AccountAction = "cancel-pending-change" | "switchNow" | "switchAtRenewal" | "retry-change" | "checkout" | "portal"
  | "send-code" | "resend-code" | "verify-code" | "delete" | "pair" | "resend-app-link" | "passkey" | "retry-payment" | "sign-out";

export type RunAccountAction = (action: AccountAction, request: () => Promise<void>) => Promise<void>;

type Props = {
  billing: AccountBilling;
  accountId: string;
  catalog: ReturnType<typeof useCreemOffer>;
  runningAction: AccountAction | undefined;
  allowCheckout: boolean;
  allowActions: boolean;
  appPage?: boolean;
  platform?: AccountAppLaunch["platform"];
  secondaryActions?: ReactNode;
  run: RunAccountAction;
  onBillingChange: (status: AccountBilling) => void;
};

type ActionButtonProps = ComponentPropsWithoutRef<"button"> & {
  pending: boolean;
  icon?: { name: string; className: string };
};

export const AccountActionButton = forwardRef<HTMLButtonElement, ActionButtonProps>(function AccountActionButton(
  { pending, icon, children, disabled, onClick, ...props }, ref,
) {
  const leading = pending ? <HugeIcon name="loading-03" className={`${icon?.className ?? "h-5 w-5"} motion-safe:animate-spin`} />
    : icon && <HugeIcon {...icon} />;
  return (
    // The running button keeps its enabled look; aria-disabled plus a swallowed click stop a second submit.
    <button {...props} ref={ref} disabled={pending ? undefined : disabled} aria-disabled={pending || undefined}
      aria-busy={pending || undefined} onClick={pending ? (event) => event.preventDefault() : onClick}>
      {leading ? <>{leading}{children}</> : children}
    </button>
  );
});

export function AccountSettingsGroup({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mk-account-settings" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="mk-account-settings-title">{title}</h2>
      <div className="mk-account-settings-card">{children}</div>
    </section>
  );
}

export function AccountSettingsRowContent({ id, icon, title, description }: {
  id: string; icon?: string; title: string; description: string;
}) {
  return (
    <>
      {icon && <HugeIcon name={icon} className="mk-account-settings-icon" />}
      <span className="mk-account-settings-copy">
        <span id={`${id}-label`}>{title}</span>
        <span id={`${id}-help`} className="mk-account-settings-help">{description}</span>
      </span>
      <HugeIcon name="arrow-right-01-round" className="mk-account-settings-chevron" />
    </>
  );
}

function planState(entitlement: AccountBilling["entitlement"]) {
  if (!entitlement) return null;
  const { status, expiresAt } = entitlement;
  if (["expired", "canceled", "cancelled"].includes(status) || Date.parse(expiresAt) <= Date.now()) return "expired";
  if (status === "scheduled_cancel") return "scheduledCancel";
  if (["grace", "past_due", "unpaid"].includes(status)) return "grace";
  if (status === "active" || status === "trialing") return "inUse";
  return null;
}

function billingShowsCompletion(attempt: BillingAttempt, { subscription }: AccountBilling) {
  if (!subscription) return false;
  if (attempt.action === "cancel-pending-change") {
    return subscription.state !== "expired" && subscription.pendingChange === null;
  }
  const offerId = attempt.offer?.id;
  return !!offerId && (subscription.offerId === offerId || subscription.pendingChange?.offerId === offerId);
}

export default function AccountSubscription({
  accountId, billing, catalog, runningAction, allowCheckout, allowActions, appPage = false, platform, secondaryActions, run, onBillingChange,
}: Props) {
  const busy = runningAction !== undefined;
  const allowPlanChanges = !appPage || appAllowsPlanAction("change-plan", platform);
  const { currentLanguage, copy: marketing, m } = useMarketing();
  const locale = currentLanguage.code;
  const copy = subscriptionCopy[locale];
  const { planCard } = copy;
  const messages = sharedAccountCopy(locale);
  const pricing = pricingCopy[locale];
  const quotaQuery = useQuery({
    queryKey: ["account-plan-quotas"],
    queryFn: ({ signal }) => readAccountPlanQuotas(signal),
    staleTime: 300_000,
    retry: false,
  });
  const { entitlement, subscription } = billing;
  const state = subscription ? states[subscription.state] : planState(entitlement);
  const currentOfferId = subscription?.offerId ?? entitlement?.offerId;
  const [chosenTier, setChosenTier] = useState<BillingPlan>();
  const [selection, setSelection] = useState<CreemOffer["id"]>();
  const [updated, setUpdated] = useState<SubscriptionAction>();
  const trackedOfferList = useRef(false);
  const stopStatusPoll = useRef<() => void>();
  const attemptScope = appPage ? `app.${accountId}` : accountId;
  const [storedAttempt, setPending] = useState(() => readBillingAttempt(attemptScope));
  const savedAttempt = appPage && storedAttempt?.action === "change-plan" && !appAllowsPlanAction(storedAttempt.timing, platform)
    ? undefined : storedAttempt;
  const completedAttempt = savedAttempt && billingShowsCompletion(savedAttempt, billing)
    ? savedAttempt : undefined;
  const pending = completedAttempt ? undefined : savedAttempt;
  const finishAttempt = useCallback((action?: SubscriptionAction) => {
    saveBillingAttempt(attemptScope, undefined);
    setPending(undefined);
    if (action) setUpdated(action);
  }, [attemptScope]);

  useEffect(() => {
    if (completedAttempt) finishAttempt(completedAttempt.action);
  }, [completedAttempt, finishAttempt]);

  useEffect(() => {
    if (!pending || busy) return;
    const controller = new AbortController();
    let nextCheck: number | undefined;
    const deadline = window.setTimeout(stop, 120_000);

    function stop() {
      controller.abort();
      window.clearTimeout(nextCheck);
      window.clearTimeout(deadline);
    }

    async function checkStatus() {
      try {
        const status = await accountRequest<AccountBilling>("/billing/status", undefined, controller.signal);
        if (!controller.signal.aborted && status && "subscription" in status) onBillingChange(status);
      } catch {
        // Keep the last confirmed state while retrying a failed read.
      }
      if (!controller.signal.aborted) nextCheck = window.setTimeout(checkStatus, 3_000);
    }

    stopStatusPoll.current = stop;
    nextCheck = window.setTimeout(checkStatus, 3_000);
    return () => {
      stop();
      stopStatusPoll.current = undefined;
    };
  }, [pending, busy, onBillingChange]);

  const offers = catalog.offers ?? [];
  const currentOffer = offers.find(({ id }) => currentOfferId === id);
  const currentDefinition = currentOffer ?? (subscription?.offerId && quotaQuery.data?.billingOffers[subscription.offerId]);
  const currentTier = currentDefinition?.plan ?? tiers.find((tier) => tier === entitlement?.plan);
  const currentPeriod = currentDefinition?.period ?? periods.find((period) => period === entitlement?.period);
  const quota = (offerId: string) => {
    const definitions = quotaQuery.data;
    const productId = definitions?.billingOffers[offerId]?.productId;
    return productId ? definitions?.plans[productId] : undefined;
  };
  const number = new Intl.NumberFormat(locale);

  function planTitle(plan: BillingPlan, period?: BillingPeriod) {
    const name = copy.names[plan];
    return period ? [name, copy.names[period]].join(copy.names.separator) : name;
  }
  function selectTier(next: BillingPlan) {
    if (next === tier) return;
    track("pricing_period_select", { period: "all", plan: next });
    setUpdated(undefined);
    setChosenTier(next);
    setSelection(undefined);
  }

  function allowance(amount: number, period: AccountPlanQuota["quotaPeriod"]) {
    return amount === -1 ? pricing.unlimited : `${number.format(amount)} ${pricing.minutes} ${pricing[period === "week" ? "perWeek" : "perMonth"]}`;
  }

  function planCardQuota(feature: "audio" | "agent", amount: number, period: AccountPlanQuota["quotaPeriod"]) {
    if (amount < 0) return feature === "audio" ? planCard.unlimitedAudio : `${planCard.agent} · ${planCard.unlimited}`;
    const template = period === "week" ? planCard.quotaPerWeek : planCard.quotaPerMonth;
    const [before, after] = template.replace("{feature}", planCard[feature]).split("{minutes}");
    return <>{before}<strong><bdi>{number.format(amount)}</bdi></strong>{after}</>;
  }

  const isCreem = entitlement?.source === "creem_live" || entitlement?.source === "creem_test";
  const hasPlan = state !== "expired" && (entitlement !== null || subscription != null);
  const canManage = allowActions && !pending && isCreem && subscription != null;
  const canChangeActive = canManage && (state === "inUse" || state === "grace");
  const canChangeCanceled = canManage && state === "scheduledCancel";
  const canChoosePlan = allowPlanChanges && (canChangeActive || canChangeCanceled);
  function timingFor(offer: CreemOffer, status = billing, crossPeriodAtRenewal = status.subscription?.crossPeriodAtRenewal) {
    const fromOfferId = status.subscription?.offerId;
    if (!fromOfferId || offer.id === fromOfferId) return;
    const definition = offers.find(({ id }) => id === fromOfferId) ?? quotaQuery.data?.billingOffers[fromOfferId];
    const fromPeriod = definition?.period ?? periods.find((period) => period === status.entitlement?.period);
    return planChangeTiming(
      { groupLevel: quota(fromOfferId)?.groupLevel, period: fromPeriod },
      { groupLevel: quota(offer.id)?.groupLevel, period: offer.period },
      crossPeriodAtRenewal,
    );
  }
  const confirmedChange = subscription?.pendingChange;
  const canCancelChange = canChangeActive && !!confirmedChange;
  const cancelingChange = runningAction === "cancel-pending-change";
  const switching = allowPlanChanges && (runningAction === "switchNow" || runningAction === "switchAtRenewal");
  const canCheckout = allowActions && allowCheckout && !pending && !hasPlan && billing.enabled === true
    && (!appPage || appAllowsPlanAction("checkout", platform));
  const showOffers = !appPage || canCheckout || canChoosePlan || switching || (allowPlanChanges && cancelingChange);
  const visibleOffers = showOffers ? offers : [];
  const selectableOffers = appPage && canChoosePlan
    ? appPlanOffers(visibleOffers, timingFor, subscription) : visibleOffers;
  const blockedByScheduledChange = appPage && canChoosePlan && confirmedChange
    && appPlanOffers(visibleOffers, timingFor, { ...subscription, pendingChange: null }).length > selectableOffers.length;
  const availableTiers = tiers.filter((tab) => visibleOffers.some(({ plan }) => plan === tab));
  const initialTier = currentTier && availableTiers.includes(currentTier) ? currentTier : availableTiers[0];
  const tier = chosenTier && availableTiers.includes(chosenTier) ? chosenTier : (initialTier ?? "standard");
  const options = periods.flatMap((period) => {
    const offer = visibleOffers.find((entry) => entry.plan === tier && entry.period === period);
    return offer ? [offer] : [];
  });
  const monthlyOffer = options.find(({ period }) => period === "monthly");
  function annualSavings(offer: CreemOffer) {
    if (!monthlyOffer || offer.period !== "yearly" || monthlyOffer.amount <= 0 ||
      offer.currency !== monthlyOffer.currency || offer.taxMode !== monthlyOffer.taxMode) return undefined;
    const savings = Math.round(100 * (1 - offer.amount / (12 * monthlyOffer.amount)));
    return savings >= 5 ? savings : undefined;
  }

  useEffect(() => {
    if (trackedOfferList.current || catalog.loading) return;
    trackedOfferList.current = trackCreemOfferList(options);
  }, [catalog.loading, options]);
  const selected = options.find((offer) => offer.id === selection && (!hasPlan || offer.id !== currentOfferId)
    && selectableOffers.includes(offer));
  const previewOffer = selected ?? options.find(({ id }) => id === currentOfferId)
    ?? monthlyOffer ?? options.at(-1);
  const showChange = canChoosePlan && !!subscription?.offerId && options.length > 0;
  const changesCurrent = showChange && !!selected;
  const timing = changesCurrent ? timingFor(selected) : undefined;
  const canChange = changesCurrent && !!timing && selected.id !== confirmedChange?.offerId
    && !(timing === "deferred" && confirmedChange);
  const resumesRenewalOnChange = canChangeCanceled && canChange;
  const immediateChange = timing === "immediate";
  const crossPeriodDeferred = subscription?.crossPeriodAtRenewal && timing === "deferred" && selected
    && timingFor(selected, billing, false) === "immediate";
  const changeLabel = immediateChange ? copy.switchNow
    : timing === "deferred" ? copy.switchAtRenewal : copy.changePlan;
  const changeHelp = resumesRenewalOnChange
    ? (immediateChange ? copy.changeResumesNow : copy.changeResumesAtRenewal)
    : (immediateChange ? copy.proration : copy.afterRenewal);
  const showPortal = billing.hasPortal ?? (isCreem || subscription != null);
  const formatter = new Intl.DateTimeFormat(locale, { dateStyle: "medium" });
  function displayDate(value?: string | null) {
    const date = value ? Date.parse(value) : NaN;
    return Number.isFinite(date) ? formatter.format(date) : undefined;
  }
  const periodEnd = displayDate(subscription?.periodEndsAt ?? entitlement?.periodEndsAt
    ?? (!subscription ? entitlement?.expiresAt : undefined));
  const accessEnd = displayDate(subscription?.expiresAt ?? entitlement?.expiresAt);
  const paidUntil = appPage ? accessEnd : state === "inUse" ? periodEnd : undefined;
  const currentNote = state === "scheduledCancel"
    ? periodEnd ? copy.endsOn.replace("{date}", periodEnd) : copy.endsAtPeriodEnd
    : state === "grace"
      ? !appPage && (accessEnd ? copy.graceUntil.replace("{date}", accessEnd) : copy.gracePayment)
      : paidUntil ? messages.paidUntil.replace("{date}", paidUntil) : undefined;
  const currentShown = !appPage && !!currentOffer && currentOffer.plan === tier && state !== "expired";
  const showSummary = (entitlement || subscription) && !currentShown;
  const nextCharge = appPage ? appNextCharge(subscription, offers) : undefined;

  const nextOffer = confirmedChange && (quotaQuery.data?.billingOffers[confirmedChange.offerId]
    ?? offers.find(({ id }) => id === confirmedChange.offerId));
  const nextPlan = nextOffer && planTitle(nextOffer.plan, nextOffer.period);
  const nextDate = confirmedChange?.effectiveAt && Date.parse(confirmedChange.effectiveAt) > Date.now()
    ? displayDate(confirmedChange.effectiveAt) : undefined;
  const nextPlanNote = nextPlan && (state === "scheduledCancel"
    ? copy.changeIfResumed.replace("{plan}", nextPlan)
    : nextDate ? copy.changeScheduledFor.replace("{date}", nextDate).replace("{plan}", nextPlan)
      : copy.changeAfterPayment.replace("{plan}", nextPlan));

  function submitPlanChange(button: AccountAction, action: SubscriptionAction, offer?: CreemOffer) {
    if (action === "change-plan" && !allowPlanChanges) return;
    return run(button, async () => {
      stopStatusPoll.current?.();
      setUpdated(undefined);
      let attempt: BillingAttempt = pending ?? { key: crypto.randomUUID(), action, offer };
      const appOffer = appPage && attempt.action === "change-plan" ? attempt.offer : undefined;
      if (pending || appOffer) {
        const latest = await accountRequest<AccountBilling>("/billing/status");
        if (pending && billingShowsCompletion(attempt, latest)) {
          onBillingChange(latest);
          finishAttempt(attempt.action);
          return;
        }
        if (appOffer) {
          const latestTiming = appPlanChangeTiming(latest.subscription, appOffer.id, timingFor(appOffer, latest));
          if (!latestTiming || latestTiming !== (pending ? pending.timing : timing)) {
            onBillingChange(latest);
            finishAttempt();
            throw new Error("creem_subscription_changed");
          }
          attempt = { ...attempt, timing: latestTiming };
        }
      }
      saveBillingAttempt(attemptScope, attempt);
      setPending(attempt);
      try {
        const result = await accountRequest<AccountBilling>(`/billing/${attempt.action}`,
          attempt.offer ? { offer: attempt.offer } : {}, undefined, attempt.key);
        if (!result || !("subscription" in result)) throw new Error("request_failed");
        onBillingChange(result);
        if (!result.operationPending) {
          track("subscription_change", {
            action: attempt.action,
            from_offer: currentOfferId,
            to_offer: attempt.offer?.id ?? result.subscription?.offerId,
          });
          finishAttempt(attempt.action);
        }
      } catch (error) {
        if (error instanceof AccountRequestError && error.status >= 400 && error.status < 500
          && ![401, 429].includes(error.status)) finishAttempt();
        if (error instanceof AccountRequestError && billingConflicts.has(error.message)) {
          const latest = await accountRequest<AccountBilling>("/billing/status").catch((failure) => {
            if (appPage && failure instanceof AccountRequestError && failure.status === 401) throw failure;
            return undefined;
          });
          if (latest) {
            onBillingChange(latest);
            if (billingShowsCompletion(attempt, latest)) {
              finishAttempt(attempt.action);
              return;
            }
          }
        }
        if (error instanceof AccountRequestError && ["creem_quote_changed", "creem_invalid_offer"].includes(error.message)) {
          await catalog.refetch();
        }
        throw error;
      }
    });
  }

  function checkout(offer: CreemOffer) {
    setUpdated(undefined);
    return run("checkout", async () => {
      try {
        trackBeginCheckout(offer);
        const { checkoutUrl } = await accountRequest<{ checkoutUrl: string }>("/billing/checkout", { offer, locale });
        visitCreem(checkoutUrl, "account", offer.id);
      } catch (error) {
        if (error instanceof AccountRequestError && error.message === "creem_quote_changed") await catalog.refetch();
        throw error;
      }
    });
  }

  function openPortal() {
    return run("portal", async () => {
      const { portalUrl } = await accountRequest<{ portalUrl: string }>("/billing/portal", {});
      visitCreem(portalUrl);
      track("billing_portal_open");
    });
  }

  function confirmControl({ label, description, onConfirm, disabled = false, charge = false }: {
    label: string;
    description: ReactNode;
    onConfirm: () => void;
    disabled?: boolean;
    charge?: boolean;
  }) {
    return (
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <AccountActionButton className="mk-button" type="button" disabled={busy || disabled} pending={switching}>
            {label}
          </AccountActionButton>
        </AlertDialogTrigger>
        <AlertDialogContent className={`marketing-site mk-subscription-dialog${charge
          ? appPage ? " mk-subscription-dialog-charge" : " mk-subscription-dialog-charge mk-subscription-dialog-paywall"
          : ""}`}>
          <AlertDialogTitle>
            {charge ? <><HugeIcon name="credit-card" className="h-5 w-5" />{copy.confirmSwitchTitle}</> : label}
          </AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
          <div className="mk-account-actions">
            <AlertDialogCancel className="mk-button mk-button-secondary">{messages.cancel}</AlertDialogCancel>
            <AlertDialogAction className={charge && appPage ? "mk-button mk-button-danger" : "mk-button"}
              disabled={busy || disabled} onClick={onConfirm}>{charge ? copy.confirmSwitchAction : label}</AlertDialogAction>
          </div>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  function planBenefits(selectedQuota: AccountPlanQuota | undefined) {
    if (!selectedQuota?.features?.length) return null;
    const benefits = copy.benefits;
    const featureCopy: Record<string, { title: string; description: string; icon: string }> = {
      translation: {
        title: m("feature.text"),
        description: selectedQuota?.translateCount === -1 ? benefits.translation : "",
        icon: "language-square",
      },
      smartScan: { title: benefits.scanTitle, description: benefits.scan, icon: "file-search" },
      liveTranslation: { title: marketing.pricing.voiceLabel, description: benefits.voice, icon: "mic-01" },
      saveRecordings: { title: copy.recordingsTitle, description: benefits.recordings, icon: "mic-01" },
      shareRecordingLinks: { title: copy.sharingTitle, description: benefits.sharing, icon: "link-01" },
      multilingualSubtitles: { title: copy.subtitlesTitle, description: benefits.subtitles, icon: "closed-caption" },
      voiceAgent: { title: marketing.pricing.chatVoiceLabel, description: benefits.agent, icon: "bot" },
      screenTranslation: { title: m("feature.screen-translation"), description: benefits.screen, icon: "closed-caption" },
      learningWidget: { title: m("feature.widget"), description: benefits.widget, icon: "book" },
      customHelpers: { title: pricing.profiles, description: benefits.helper, icon: "bubble-chat-question" },
    };
    return (
      <ul className="mk-subscription-benefits" aria-label={m("nav.features")}>
        {selectedQuota.features.map(({ id, quotaKey, maxPhotosPerBatch, maxLanguages }) => {
          const feature = featureCopy[id];
          if (!Object.prototype.hasOwnProperty.call(featureCopy, id)) return null;
          const amount = quotaKey && selectedQuota[quotaKey];
          const count = maxPhotosPerBatch ?? maxLanguages ?? (id === "customHelpers" ? amount : undefined);
          const description = feature.description.includes("{count}")
            ? typeof count === "number" && count >= 0 ? feature.description.replace("{count}", number.format(count))
              : count === -1 ? pricing.unlimited : undefined
            : feature.description;
          const usage = quotaKey === "audioMinutes" || quotaKey === "voiceAgentMinutes"
            ? allowance(selectedQuota[quotaKey], selectedQuota.quotaPeriod)
            : id === "translation" && typeof amount === "number" && amount >= 0
              ? `${number.format(amount)} ${pricing[selectedQuota.quotaPeriod === "week" ? "perWeek" : "perMonth"]}`
              : null;
          return (
            <li key={id}>
              <HugeIcon name={feature.icon} className="h-5 w-5" />
              <div>
                <strong>{feature.title}</strong>
                {description && <span>{description}</span>}
                {usage && <span>{usage}</span>}
              </div>
            </li>
          );
        })}
      </ul>
    );
  }

  function badges(inUseOnly = false) {
    if (!state && !inUseOnly) return null;
    return (
      <span className="mk-subscription-badges">
        {(inUseOnly || state !== "expired") && (
          <span className="mk-subscription-badge mk-subscription-badge-current">{copy.inUse}</span>
        )}
        {!inUseOnly && state && state !== "inUse" && <span className="mk-subscription-badge">{copy[state]}</span>}
      </span>
    );
  }

  const operationNote = updated === "cancel-pending-change" ? copy.changeCanceled : copy.updated;
  const scheduledChangeContent = (nextPlanNote || canCancelChange || cancelingChange) && (
    <>
      {nextPlanNote && <p role="status">{nextPlanNote}</p>}
      {(canCancelChange || cancelingChange) && (
        <AccountActionButton className="mk-button mk-button-secondary mk-subscription-cancel-change" type="button"
          disabled={busy} pending={cancelingChange}
          onClick={() => void submitPlanChange("cancel-pending-change", "cancel-pending-change")}>
          {copy.cancelChange}
        </AccountActionButton>
      )}
    </>
  );
  const benefits = !appPage && previewOffer && planBenefits(quota(previewOffer.id));
  const quotaProblem = appPage ? quotaQuery.isError && !quotaQuery.data
    : quotaQuery.isError || (!quotaQuery.isPending && changesCurrent && !timing);
  const catalogUnavailable = !catalog.loading && !catalog.offers;
  const showOfferLoading = allowPlanChanges && catalog.loading;
  const showAppSubscriptionHeading = appPage && (entitlement || subscription || updated || pending || quotaProblem
    || showOfferLoading || catalogUnavailable || visibleOffers.length > 0);
  const SummaryTitle = appPage ? "h2" : "h3";
  return (
    <div className={appPage ? "mk-subscription" : "mk-subscription mk-subscription-web"}>
      {showAppSubscriptionHeading && <h2 className="mk-account-settings-title">{copy.sectionTitle}</h2>}
      {showSummary && (
        <div className="mk-price-card mk-price-pro mk-subscription-summary">
          <div className="mk-card-top">
            {currentTier && <SummaryTitle>{planTitle(currentTier, currentPeriod)}</SummaryTitle>}
            {badges()}
          </div>
          {appPage && currentOffer && (
            <div className="mk-price-details">
              <h3><bdi>{formatCreemPrice(locale, currentOffer)}</bdi> <span className="mk-price-period">{pricing[priceUnit[currentOffer.period]]}</span></h3>
            </div>
          )}
          {nextCharge && <p>{copy.nextCharge.replace("{date}", formatter.format(nextCharge.date))
            .replace("{amount}", formatCreemPrice(locale, nextCharge.offer))}</p>}
          {currentNote && <p>{currentNote}</p>}
          {scheduledChangeContent}
        </div>
      )}

      {appPage && state === "grace" && <p className="mk-account-notice" role="alert">{copy.appGracePayment}</p>}

      {!showSummary && scheduledChangeContent && (
        <div className="mk-account-notice">{scheduledChangeContent}</div>
      )}

      {benefits && (
        <FaqDetails questionId="subscription_quota" className="mk-price-card mk-price-pro mk-faq">
          <summary>{m("nav.features")}</summary>
          {benefits}
        </FaqDetails>
      )}

      {(quotaProblem || catalogUnavailable) && (
        <div className="mk-account-notice">
          <p role="alert">{messages.error}</p>
          <button type="button" className="mk-button mk-button-secondary"
            disabled={busy || (appPage && quotaProblem && quotaQuery.isFetching)} onClick={() => {
              if (quotaProblem) void quotaQuery.refetch();
              if (!catalog.offers) void catalog.refetch();
            }}>{messages.retry}</button>
        </div>
      )}

      {showOfferLoading ? <div aria-hidden="true" className="mk-account-skeleton" />
        : visibleOffers.length > 0 && (
          <>
            {appPage && <div className="mk-section-heading"><h2>{messages.choosePlan}</h2></div>}
            <div className="mk-blog-filters mk-pricing-periods" role="group" aria-label={messages.choosePlan}>
              {availableTiers.map((tab) => (
                <button key={tab} type="button" aria-pressed={tier === tab} disabled={busy}
                  onClick={() => selectTier(tab)}>
                  {planTitle(tab)}
                </button>
              ))}
            </div>
            <fieldset className="mk-price-card mk-price-pro mk-subscription-options" disabled={busy}>
              <legend className="mk-sr-only">{pricing.billing}</legend>
              {options.map((offer) => {
                const current = hasPlan && offer.id === currentOfferId;
                const disabled = current || !selectableOffers.includes(offer);
                const data = quota(offer.id);
                const checked = offer.id === selected?.id;
                const marked = !appPage && checked;
                const savings = !appPage && !current ? annualSavings(offer) : undefined;
                return (
                  <label className="mk-subscription-option" data-current={current || undefined}
                    data-selected={marked || undefined} key={offer.id}>
                    <input type="radio" name="account-offer" value={offer.id} checked={checked} disabled={disabled}
                      onChange={disabled ? undefined : () => {
                        track("pricing_period_select", { period: offer.period, plan: offer.plan });
                        setSelection(offer.id);
                        setUpdated(undefined);
                      }} />
                    <span aria-hidden="true" className="mk-subscription-mark">
                      {marked && <HugeIcon name="tick-02" className="h-5 w-5" />}
                    </span>
                    <span className="mk-subscription-option-copy">
                      <strong>{planTitle(offer.plan, offer.period)}</strong>
                      {savings !== undefined && <bdi dir="ltr" className="mk-subscription-badge mk-subscription-badge-savings">-{savings}%</bdi>}
                      {current && badges(appPage)}
                      <span className="mk-subscription-price"><bdi>{formatCreemPrice(locale, offer)}</bdi>{" "}
                        <small>{(appPage ? pricing : planCard)[priceUnit[offer.period]]}</small>
                      </span>
                      {data && <>
                        <span>{appPage
                          ? <>{marketing.pricing.voiceLabel} · {allowance(data.audioMinutes, data.quotaPeriod)}</>
                          : planCardQuota("audio", data.audioMinutes, data.quotaPeriod)}</span>
                        <span>{appPage
                          ? <>{marketing.pricing.chatVoiceLabel} · {allowance(data.voiceAgentMinutes, data.quotaPeriod)}</>
                          : planCardQuota("agent", data.voiceAgentMinutes, data.quotaPeriod)}</span>
                      </>}
                      {current && !appPage && currentNote && <span>{currentNote}</span>}
                    </span>
                  </label>
                );
              })}
            </fieldset>
            {blockedByScheduledChange && <p className="mk-small">{copy.cancelBeforeScheduling}</p>}
            {canCheckout && selected?.taxMode === "exclusive" && <p className="mk-small">{creemCopy[locale].taxAtCheckout}</p>}
          </>
        )}

      {updated && <p className="mk-subscription-updated" role="status">{operationNote}</p>}
      {pending && (!busy || runningAction === "retry-change") && (
        <div className="mk-account-notice">
          <p role="status">{copy.pending}</p>
          {allowActions && <AccountActionButton className="mk-button mk-button-secondary" type="button" disabled={busy}
            pending={runningAction === "retry-change"} onClick={() => void submitPlanChange("retry-change", pending.action, pending.offer)}>
            {messages.retry}
          </AccountActionButton>}
        </div>
      )}
      {(canCheckout || showChange || switching) && (
        <div className="mk-subscription-primary">
          {canCheckout ? (
            <AccountActionButton className="mk-button" type="button" disabled={busy || !selected} pending={runningAction === "checkout"}
              onClick={() => selected && void checkout(selected)} icon={appPage ? undefined : { name: "crown", className: "h-5 w-5" }}>
              {pricing[tier === "standard" ? "subscribePlus" : "subscribePro"]}
            </AccountActionButton>
          ) : confirmControl({
            label: switching ? copy[runningAction] : changeLabel,
            charge: immediateChange,
            description: selected && <>
              <strong className="block">{planTitle(selected.plan, selected.period)}</strong>
              {immediateChange ? <>
                <span className="block">{copy.confirmSwitchCharge}</span>
                {resumesRenewalOnChange && <span className="block">{copy.changeResumesNow}</span>}
              </> : changeHelp}
            </>,
            disabled: !canChange,
            onConfirm: () => {
              if (!canChange || !selected || busy) return;
              setSelection(undefined);
              void submitPlanChange(immediateChange ? "switchNow" : "switchAtRenewal", "change-plan", selected);
            },
          })}
          {canChange && <p className="mk-small">{crossPeriodDeferred ? copy.crossPeriodAtRenewal : changeHelp}</p>}
          {!appPage && timing === "deferred" && confirmedChange && selected.id !== confirmedChange.offerId &&
            <p className="mk-small">{copy.cancelBeforeScheduling}</p>}
        </div>
      )}

      {showPortal && (
        <AccountSettingsGroup id="subscription-billing" title={copy.billingSectionTitle}>
          <AccountActionButton className="mk-account-settings-row" type="button" disabled={busy} pending={runningAction === "portal"}
            icon={{ name: "credit-card", className: "mk-account-settings-icon" }} aria-labelledby="subscription-portal-label"
            aria-describedby="subscription-portal-help" onClick={() => void openPortal()}>
            <AccountSettingsRowContent id="subscription-portal" title={copy.manageBilling} description={copy.manageBillingHelp} />
          </AccountActionButton>
        </AccountSettingsGroup>
      )}
      {secondaryActions}
    </div>
  );
}
