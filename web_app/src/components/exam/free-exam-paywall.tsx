"use client";

import { useRef, useState } from "react";
import { Check, CheckCircle2, Lock } from "lucide-react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/auth-context";
import { useLanguage } from "@/contexts/language-context";
import { formatPlanPrice } from "@/lib/payment-prices";
import { PlanGlyph } from "@/components/payment/plan-identity";
import {
  checkoutRequestId,
  createCheckout,
  forgetCheckoutRequest,
  navigateToCheckout,
  PAYMENTS_ENABLED,
  rememberExamCheckoutResume,
  rememberCategoryCheckoutResume,
  type PaymentPlan,
} from "@/services/paymentService";

const PAYWALL_PLANS: readonly PaymentPlan[] = [
  "RIJVIA_1_WEEK",
  "RIJVIA_2_WEEKS",
  "RIJVIA_4_WEEKS",
];

export function FreeExamPaywall({
  open,
  examId,
  categoryCode,
  totalQuestions,
  completedQuestions,
  onOpenChange,
  onCheckoutNavigationStart,
  onCheckoutNavigationFailed,
}: {
  open: boolean;
  examId?: number;
  categoryCode?: string;
  totalQuestions: number;
  completedQuestions: number;
  onOpenChange: (open: boolean) => void;
  onCheckoutNavigationStart?: () => void;
  onCheckoutNavigationFailed?: () => void;
}) {
  const { user, isAuthenticated } = useAuth();
  const { language, t, isRTL } = useLanguage();

  const [selectedPlan, setSelectedPlan] =
    useState<PaymentPlan>("RIJVIA_1_WEEK");

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(
    null,
  );

  const submitting = useRef(false);

  const safeTotalQuestions = Math.max(1, totalQuestions);
  const safeCompletedQuestions = Math.min(
    Math.max(0, completedQuestions),
    safeTotalQuestions,
  );
  const remainingQuestions = Math.max(
    0,
    safeTotalQuestions - safeCompletedQuestions,
  );
  const nextQuestionNumber = safeCompletedQuestions + 1;
  const progressPercent = Math.round(
    (safeCompletedQuestions / safeTotalQuestions) * 100,
  );

  async function continueToCheckout() {
    if (
      submitting.current ||
      !PAYMENTS_ENABLED
    ) {
      return;
    }

    if (!isAuthenticated || !user) {
      setError("payment.login_required");
      return;
    }

    submitting.current = true;
    setBusy(true);
    setError(null);

    let checkoutNavigationStarted = false;

    try {
      const requestId = checkoutRequestId(
        user.username,
        selectedPlan,
      );

      const checkout = await createCheckout(
        selectedPlan,
        requestId,
        language,
      );

      if (categoryCode) {
        rememberCategoryCheckoutResume(categoryCode, checkout.purchaseId);
      } else if (examId) {
        rememberExamCheckoutResume(examId, checkout.purchaseId);
      }

      onCheckoutNavigationStart?.();
      checkoutNavigationStarted = true;

      navigateToCheckout(
        checkout.checkoutUrl,
      );
    } catch (err) {
      if (checkoutNavigationStarted) {
        onCheckoutNavigationFailed?.();
      }

      const status =
        (err as { response?: { status?: number } })
          .response?.status;

      if (status === 409 || status === 410) {
        forgetCheckoutRequest(
          user.username,
          selectedPlan,
        );
        setError("payment.expired");
      } else {
        setError("payment.checkout_error");
      }
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!busy) onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        dir={isRTL ? "rtl" : "ltr"}
        className="max-h-[calc(100dvh-1rem)] gap-6 overflow-y-auto p-4 sm:max-w-2xl sm:p-6"
      >
        <DialogHeader className={isRTL ? "pr-8 text-right sm:text-right" : "pl-0 pr-8 text-left sm:text-left"}>
          <DialogTitle className="text-xl font-black leading-snug text-secondary sm:text-2xl">
            {t(categoryCode ? "category_exam.title" : "exam.paywall.title", { number: nextQuestionNumber })}
          </DialogTitle>

          <DialogDescription className={["text-sm leading-6 text-muted-foreground sm:text-base", isRTL ? "text-right" : "text-left"].join(" ")}>
            {t(categoryCode ? "category_exam.paywall_description" : "exam.paywall.description", { number: nextQuestionNumber })}
          </DialogDescription>
        </DialogHeader>

        <section className="space-y-2">
          <div className="flex items-baseline justify-between gap-4">
            <p className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
              <bdi
                dir="ltr"
                className="text-2xl font-black tracking-tight text-foreground"
              >
                {safeCompletedQuestions} / {safeTotalQuestions}
              </bdi>

              <span className="text-sm font-semibold text-muted-foreground">
                {t("exam.paywall.progress_label")}
              </span>
            </p>

            <span className="text-sm font-bold text-muted-foreground">
              {progressPercent}%
            </span>
          </div>

          <div
            role="progressbar"
            aria-label={t("exam.paywall.progress_label")}
            aria-valuemin={0}
            aria-valuemax={safeTotalQuestions}
            aria-valuenow={safeCompletedQuestions}
            className="h-2 overflow-hidden rounded-full bg-muted"
          >
            <div
              className="h-full rounded-full bg-primary transition-[width]"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          <p className="text-sm text-muted-foreground">
            {t("exam.paywall.remaining", {
              count: remainingQuestions,
            })}
          </p>

          {!categoryCode && (
            <p className="flex items-start gap-2 pt-1 text-sm font-semibold text-foreground">
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                aria-hidden
              />
              <span>
                {t("exam.paywall.answers_saved", { number: nextQuestionNumber })}
              </span>
            </p>
          )}
        </section>

        <section className="space-y-3">
          <p className="text-start text-base font-black text-secondary">
            {t("exam.paywall.choose_plan")}
          </p>

          <div className="grid gap-3 md:grid-cols-3 md:gap-4 md:pt-3">
            {PAYWALL_PLANS.map((plan) => {
              const selected = selectedPlan === plan;

              return (
                <button
                  key={plan}
                  type="button"
                  aria-pressed={selected}
                  data-testid={`exam-paywall-${plan}`}
                  onClick={() => setSelectedPlan(plan)}
                  className={[
                    "relative flex items-center gap-3 rounded-2xl border-2 p-4 text-start outline-none transition focus-visible:ring-[3px] focus-visible:ring-ring/50 md:flex-col md:items-stretch md:gap-3 md:px-4 md:pb-5 md:pt-6 md:text-center",
                    selected
                      ? "border-primary bg-primary/5 shadow-sm"
                      : "border-border bg-card hover:border-primary/50",
                  ].join(" ")}
                >
                  <span
                    aria-hidden
                    className={[
                      "grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 transition md:absolute md:end-3 md:top-3",
                      selected
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-border bg-background",
                    ].join(" ")}
                  >
                    {selected ? (
                      <Check className="h-3 w-3" strokeWidth={3} />
                    ) : null}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1 md:flex-none">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 md:justify-center">
                      <PlanGlyph
                        plan={plan}
                        className="h-4 w-4 shrink-0 text-secondary"
                      />
                      <p className="text-base font-black text-foreground">
                        {t(`payment.plan.${plan}`)}
                      </p>
                      <span className="shrink-0 rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold text-secondary-foreground md:absolute md:start-1/2 md:top-0 md:-translate-y-1/2 md:whitespace-nowrap md:px-3 md:ltr:-translate-x-1/2 md:rtl:translate-x-1/2">
                        {t(`home.pricing.badge.${plan}`)}
                      </span>
                    </div>

                    <p className="hidden text-sm leading-5 text-muted-foreground md:block">
                      {t(`home.pricing.tagline.${plan}`)}
                    </p>
                  </div>

                  <div className="shrink-0 text-end md:text-center" dir="ltr">
                    <bdi
                      dir="ltr"
                      className={[
                        "block text-xl font-black md:text-3xl",
                        selected ? "text-primary" : "text-foreground",
                      ].join(" ")}
                    >
                      {formatPlanPrice(plan, language)}
                    </bdi>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {error ? (
          <p
            role="alert"
            className="rounded-xl border border-destructive/40 bg-destructive/5 px-4 py-3 text-sm font-semibold text-destructive"
          >
            {t(error)}
          </p>
        ) : null}

        <div className="space-y-3">
          <Button
            size="lg"
            className="h-12 w-full gap-2 text-base font-black shadow-md shadow-primary/20"
            disabled={busy || !PAYMENTS_ENABLED}
            onClick={() => void continueToCheckout()}
          >
            {busy ? (
              t("payment.opening")
            ) : (
              <>
                <span>
                  {t(
                    categoryCode
                      ? "category_exam.continue"
                      : "exam.paywall.continue",
                    { number: nextQuestionNumber },
                  )}
                </span>
                <bdi dir="ltr">{formatPlanPrice(selectedPlan, language)}</bdi>
              </>
            )}
          </Button>

          <p className="flex items-center justify-center gap-2 text-center text-sm font-medium text-muted-foreground">
            <Lock className="h-4 w-4 shrink-0" aria-hidden />
            <span>{t("exam.paywall.trust")}</span>
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
