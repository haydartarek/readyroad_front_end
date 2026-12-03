import type { PaymentPlan } from "@/services/paymentService";
import { PLAN_PRICE_EUR } from "@/lib/payment-prices";
import {
  GOOGLE_ANALYTICS_ID,
  isGoogleAnalyticsExcludedPathname,
} from "@/lib/google-analytics";


type PaymentAnalyticsWindow = Window & {
  gtag?: (...args: unknown[]) => void;
  [key: `ga-disable-${string}`]: boolean | undefined;
};

function analyticsIsEnabled(): boolean {
  if (typeof window === "undefined") return false;
  if (isGoogleAnalyticsExcludedPathname(window.location.pathname)) return false;
  const analyticsWindow = window as unknown as PaymentAnalyticsWindow;
  // The existing consent provider sets this flag ONLY after analytics opt-in.
  return analyticsWindow[`ga-disable-${GOOGLE_ANALYTICS_ID}`] === false &&
    typeof analyticsWindow.gtag === "function";
}

function sendEvent(eventName: string, params: Record<string, unknown>): boolean {
  if (!analyticsIsEnabled()) return false;
  const analyticsWindow = window as unknown as PaymentAnalyticsWindow;
  try {
    const gtag = analyticsWindow.gtag;
    if (typeof gtag !== "function") return false;
    gtag("event", eventName, params);
    return true;
  } catch {
    // Analytics must never interrupt checkout or navigation.
    return false;
  }
}

function item(plan: PaymentPlan) {
  return {
    item_id: plan,
    item_name: plan,
    price: PLAN_PRICE_EUR[plan],
    quantity: 1,
  };
}

export function trackPricingViewed(plans: readonly PaymentPlan[]): boolean {
  return sendEvent("view_item_list", {
    currency: "EUR",
    item_list_id: "rijvia_plans",
    item_list_name: "Rijvia access plans",
    items: plans.map(item),
  });
}

export function trackPlanSelected(plan: PaymentPlan): void {
  sendEvent("select_item", {
    currency: "EUR",
    item_list_id: "rijvia_plans",
    items: [item(plan)],
  });
}

export function trackCheckoutAuthRequired(plan: PaymentPlan): void {
  sendEvent("checkout_auth_required", { plan });
}

export function trackCheckoutStarted(plan: PaymentPlan): void {
  sendEvent("begin_checkout", {
    currency: "EUR",
    value: PLAN_PRICE_EUR[plan],
    items: [item(plan)],
  });
}

export function trackCheckoutError(
  stage: "create_checkout" | "resume_checkout",
  status?: number,
  plan?: PaymentPlan,
): void {
  sendEvent("checkout_error", {
    stage,
    ...(typeof status === "number" ? { http_status: status } : {}),
    ...(plan ? { plan } : {}),
  });
}

export function trackCheckoutCanceled(): boolean {
  return sendEvent("checkout_cancel", { stage: "returned_from_stripe" });
}

const purchaseEmittedThisPage = new Set<string>();

export function trackConfirmedPurchase(purchaseId: string, plan: PaymentPlan, paidAmountMinor?: number | null, paidCurrency?: string | null): boolean {
  if (typeof paidAmountMinor !== "number" || !Number.isSafeInteger(paidAmountMinor) || paidAmountMinor < 0 || paidCurrency?.toUpperCase() !== "EUR") return false;
  const value = paidAmountMinor / 100;
  // Purchase ID is returned by the authenticated Backend; never use session_id.
  if (!analyticsIsEnabled() || purchaseEmittedThisPage.has(purchaseId)) return false;
  const storageKey = `rijvia.ga4.purchase.${purchaseId}`;
  try {
    if (window.localStorage.getItem(storageKey) === "1") return false;
  } catch {
    // Private browsing may disable localStorage; GA4 also deduplicates by transaction_id.
  }

  const tracked = sendEvent("purchase", {
    transaction_id: purchaseId,
    currency: "EUR",
    value,
    items: [{ ...item(plan), price: value }],
  });
  if (!tracked) return false;
  purchaseEmittedThisPage.add(purchaseId);

  try {
    window.localStorage.setItem(storageKey, "1");
  } catch {
    // Keep payment flows working without optional browser storage.
  }
  return true;
}
