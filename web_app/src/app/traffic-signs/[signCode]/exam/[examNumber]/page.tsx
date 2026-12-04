"use client";

import { useLocalizedRouter } from "@/hooks/use-localized-router";

import { useEffect, useState, useCallback, useRef, useMemo } from "react";
import { useParams } from "next/navigation";
import Link from "@/components/localized-link";
import { FocusedExamShell } from "@/components/exam/focused-exam-shell";
import { ExitConfirmDialog } from "@/components/exam/exit-confirm-dialog";
import { FocusedQuestionCard } from "@/components/exam/focused-question-card";
import { ExamQuestionImageFrame } from "@/components/exam/exam-question-image-frame";
import { SignImage } from "@/components/traffic-signs/sign-image";
import { SignExamResultView } from "@/components/results/sign-exam-result-view";
import { Button } from "@/components/ui/button";
import {
  PageHeroDescription,
  PageHeroSurface,
  PageHeroTitle,
} from "@/components/ui/page-surface";
import { TrafficSign } from "@/lib/types";
import { resolveTrafficSignImage } from "@/lib/sign-image-resolver";
import { apiClient, logApiError } from "@/lib/api";
import { API_ENDPOINTS } from "@/lib/constants";
import { useLanguage } from "@/contexts/language-context";
import { cn } from "@/lib/utils";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Lock,
  Flag,
} from "lucide-react";
import {
  getExamQuestions,
  submitExam,
  type SignExamQuestions,
  type SignQuizQuestion,
  type SignChoice,
  type SignExamResult,
} from "@/services";

// ─── Types ──────────────────────────────────────────────

type Lang = "en" | "ar" | "nl" | "fr";

// ─── Helpers ────────────────────────────────────────────

function qText(q: SignQuizQuestion, lang: Lang) {
  return (
    (q[
      `question${lang.charAt(0).toUpperCase() + lang.slice(1)}` as keyof SignQuizQuestion
    ] as string) ||
    q.questionEn ||
    ""
  );
}

function cText(c: SignChoice, lang: Lang) {
  const key =
    `text${lang.charAt(0).toUpperCase() + lang.slice(1)}` as keyof SignChoice;
  return (c[key] as string) || c.textEn || "";
}

const QUESTION_TIME = 10; // seconds per question

// ─── Page ───────────────────────────────────────────────

export default function ExamPage() {
  const { signCode, examNumber } = useParams<{
    signCode: string;
    examNumber: string;
  }>();
  const router = useLocalizedRouter();
  const examNum = Number(examNumber) as 1 | 2;
  const { t, language, isRTL } = useLanguage();
  const lang = language as Lang;
  const requestedCode = signCode.trim();

  const [sign, setSign] = useState<TrafficSign | null>(null);
  const [examData, setExamData] = useState<SignExamQuestions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [locked, setLocked] = useState(false);

  // answers: questionId → choiceId
  const [answers, setAnswers] = useState<Map<number, number>>(new Map());
  const [currentIdx, setCurrentIdx] = useState(0);
  const [showExitDialog, setShowExitDialog] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<SignExamResult | null>(null);
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const submissionKeyRef = useRef(
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `sign-exam-${Date.now()}`,
  );
  const submissionInFlightRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLocked(false);

    Promise.all([
      apiClient.get<TrafficSign>(
        API_ENDPOINTS.TRAFFIC_SIGNS.DETAIL(requestedCode),
      ),
      getExamQuestions(requestedCode, examNum),
    ])
      .then(([signRes, exam]) => {
        if (!cancelled) {
          setSign(signRes.data);
          setExamData(exam);
        }
      })
      .catch((err) => {
        logApiError("Exam load error", err);
        if (!cancelled) {
          if (err?.response?.status === 423) setLocked(true);
          else setError(t("sign_quiz.error_load"));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [requestedCode, examNum, t]);

  const questions = useMemo(() => examData?.questions ?? [], [examData]);
  const total = questions.length;
  const current = questions[currentIdx];
  const routeCode = sign?.routeCode ?? signCode;

  useEffect(() => {
    if (!sign) {
      return;
    }

    const canonicalCode = sign.routeCode ?? sign.signCode;
    if (!canonicalCode || signCode === canonicalCode) {
      return;
    }

    router.replace(`/traffic-signs/${canonicalCode}/exam/${examNum}`);
  }, [examNum, router, sign, signCode]);

  const handleSelect = useCallback((questionId: number, choiceId: number) => {
    setAnswers((prev) => {
      const next = new Map(prev);
      next.set(questionId, choiceId);
      return next;
    });
  }, []);

  const handleForceSubmit = useCallback(async () => {
    if (!examData || submitting || submissionInFlightRef.current) return;
    submissionInFlightRef.current = true;
    setSubmitting(true);
    const payload = questions
      .map((q) => ({
        questionId: q.id,
        choiceId: answers.get(q.id) ?? -1,
      }))
      .filter((a) => a.choiceId !== -1);
    try {
      const res = await submitExam(
        requestedCode,
        examNum,
        payload,
        submissionKeyRef.current,
      );
      if (res.resultId) {
        router.push(`/exam/results?signExamResultId=${res.resultId}`);
      } else {
        setResult(res);
      }
    } catch (err) {
      logApiError("Submit exam error", err);
    } finally {
      submissionInFlightRef.current = false;
      setSubmitting(false);
    }
  }, [examData, submitting, questions, answers, requestedCode, examNum, router]);

  // ── Per-question countdown timer ─────────────────────────────────────────
  useEffect(() => {
    if (!examData || result) return;
    setTimeLeft(QUESTION_TIME);
    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [currentIdx, examData, result]);

  useEffect(() => {
    if (timeLeft !== 0) return;
    if (currentIdx < total - 1) {
      setCurrentIdx((i) => i + 1);
    } else {
      handleForceSubmit();
    }
  }, [timeLeft]); // eslint-disable-line react-hooks/exhaustive-deps

  const questionText = current ? qText(current, lang) : "";
  const questionImageUrl = sign ? resolveTrafficSignImage(sign) : null;
  const questionCounter = `${currentIdx + 1} / ${total}`;
  const questionProgressPercent =
    total > 0 ? ((currentIdx + 1) / total) * 100 : 0;
  const timerPillClass =
    timeLeft >= 10
      ? "text-green-700"
      : timeLeft >= 5
        ? "text-orange-600"
        : "text-red-600 animate-pulse";

  // ── Loading ──
  if (loading) {
    return (
      <div
        dir={isRTL ? "rtl" : "ltr"}
        className="min-h-screen bg-gradient-to-b from-background via-background to-muted/35"
      >
        <div className="container mx-auto max-w-6xl px-4 py-6">
          <PageHeroSurface>
            <div className="grid gap-6 lg:grid-cols-[220px_minmax(0,1fr)] lg:items-center">
              <div className="mx-auto h-44 w-44 animate-pulse rounded-[1.75rem] bg-muted" />
              <div className="space-y-4">
                <div className="h-8 w-40 animate-pulse rounded-full bg-muted" />
                <div className="h-14 w-2/3 animate-pulse rounded-2xl bg-muted" />
                <div className="grid gap-3 md:grid-cols-3">
                  <div className="h-28 animate-pulse rounded-[1.5rem] bg-muted" />
                  <div className="h-28 animate-pulse rounded-[1.5rem] bg-muted" />
                  <div className="h-28 animate-pulse rounded-[1.5rem] bg-muted" />
                </div>
              </div>
            </div>
          </PageHeroSurface>
        </div>
      </div>
    );
  }

  // ── Locked ──
  if (locked) {
    return (
      <div
        dir={isRTL ? "rtl" : "ltr"}
        className="min-h-screen bg-gradient-to-b from-background via-background to-muted/35"
      >
        <div className="container mx-auto max-w-5xl px-4 py-6">
          <PageHeroSurface>
            <div className="mx-auto max-w-3xl space-y-6 text-center">
              <div className="flex justify-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-[1.75rem] bg-primary/10 text-primary ring-1 ring-primary/15">
                  <Lock className="h-10 w-10" />
                </div>
              </div>
              <div className="space-y-2">
                <PageHeroTitle>{t("sign_quiz.locked")}</PageHeroTitle>
                <PageHeroDescription>
                  {t("sign_quiz.exam_locked_desc")}
                </PageHeroDescription>
              </div>
              {sign && (
                <div className="mx-auto w-fit rounded-[1.5rem] border border-border/60 bg-background/85 p-4 shadow-sm">
                  <div className="relative h-24 w-24">
                    <SignImage
                      src={resolveTrafficSignImage(sign)}
                      alt={sign.nameEn}
                    />
                  </div>
                </div>
              )}
              <div className="flex flex-col justify-center gap-3 sm:flex-row">
                <Button variant="outline" className="rounded-xl" asChild>
                  <Link href={`/traffic-signs/${signCode}`}>
                    {isRTL ? (
                      <ArrowRight className="w-4 h-4 mr-2" />
                    ) : (
                      <ArrowLeft className="w-4 h-4 mr-2" />
                    )}
                    {t("sign_quiz.exam.back_to_sign")}
                  </Link>
                </Button>
                <Button className="rounded-xl" asChild>
                  <Link href={`/traffic-signs/${signCode}/exam/1`}>
                    {t("sign_quiz.start_exam")}
                  </Link>
                </Button>
              </div>
            </div>
          </PageHeroSurface>
        </div>
      </div>
    );
  }

  // ── Error ──
  if (error || !sign || !examData) {
    return (
      <div
        dir={isRTL ? "rtl" : "ltr"}
        className="min-h-screen bg-gradient-to-b from-background via-background to-muted/35"
      >
        <div className="container mx-auto max-w-4xl px-4 py-6">
          <PageHeroSurface>
            <div className="mx-auto max-w-2xl space-y-5 text-center">
              <div className="space-y-2">
                <PageHeroTitle>{t("common.error_title")}</PageHeroTitle>
                <PageHeroDescription>
                  {error || t("sign_quiz.error_load")}
                </PageHeroDescription>
              </div>
              <div className="flex justify-center">
                <Button variant="outline" className="rounded-xl" asChild>
                  <Link href={`/traffic-signs/${signCode}`}>
                    {isRTL ? (
                      <ArrowRight className="w-4 h-4 mr-2" />
                    ) : (
                      <ArrowLeft className="w-4 h-4 mr-2" />
                    )}
                    {t("sign_quiz.exam.back_to_sign")}
                  </Link>
                </Button>
              </div>
            </div>
          </PageHeroSurface>
        </div>
      </div>
    );
  }

  // ── Result Screen ──
  if (result) {
    return <SignExamResultView result={{ ...result, routeCode: result.routeCode ?? routeCode, signImagePath: result.signImagePath ?? resolveTrafficSignImage(sign) }} />;
  }

  return (
    <div className="px-4 pb-8 pt-1 md:pt-2 lg:px-8">
    <FocusedExamShell
      dir={isRTL ? "rtl" : "ltr"}
      counter={questionCounter}
      difficultyLabel={t(`sign_quiz.${current.difficulty.toLowerCase()}`)}
      difficultyClassName="bg-primary/10 text-primary"
      timerPill={
        <div
          className={cn(
            "inline-flex items-center gap-1.5 text-[13px] font-black tabular-nums sm:text-sm",
            timerPillClass,
          )}
        >
          <Clock className="h-4 w-4" />
          {timeLeft}s
        </div>
      }
      progressPercent={questionProgressPercent}
      compactInformationBar
      afterCard={
        <>
        <div
          data-testid="exam-actions"
          className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-5 pb-3"
        >
          <Button
            variant="destructive"
            size="lg"
            className="w-full whitespace-normal px-3"
            onClick={() => setShowExitDialog(true)}
          >
            {t("practice_exam.end_exam")}
          </Button>
          <Button
            variant="outline"
            size="lg"
            className="w-full whitespace-normal px-3"
            asChild
          >
            <Link href="/contact">
              <Flag className="h-4 w-4" />
              {t("practice_exam.report_question")}
            </Link>
          </Button>
        </div>
        <ExitConfirmDialog
          open={showExitDialog}
          onOpenChange={setShowExitDialog}
          onStay={() => setShowExitDialog(false)}
          onLeave={() => router.push(`/traffic-signs/${routeCode}`)}
        />
        </>
      }
    >
      <FocusedQuestionCard
        compactOptionGap
        compactMobile
        footer={
          <Button
            data-testid="exam-next"
            size="lg"
            onClick={currentIdx < total - 1 ? () => setCurrentIdx((i) => i + 1) : handleForceSubmit}
            disabled={submitting || !answers.has(current.id)}
            className="w-full shadow-md shadow-primary/20"
          >
            {currentIdx + 1 === total
              ? submitting ? t("sign_quiz.exam.submitting") : t("practice_exam.submit_btn")
              : t("practice_exam.next_btn")}
            {currentIdx + 1 === total ? null : isRTL ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
          </Button>
        }
        difficultyBadge={
          <span
            className="inline-flex min-h-8 items-center rounded-full border border-primary/20 bg-primary/10 px-3 text-xs font-black text-primary"
          >
            {t(`sign_quiz.${current.difficulty.toLowerCase()}`)}
          </span>
        }
        media={
          questionImageUrl ? (
            <ExamQuestionImageFrame variant="theory" className="max-lg:max-h-[28svh] max-lg:p-1.5">
              <SignImage
                src={questionImageUrl}
                alt={sign.nameEn}
                className="object-contain"
              />
            </ExamQuestionImageFrame>
          ) : null
        }
        title={questionText}
        options={current.choices.map((choice) => ({
          key: choice.id,
          text: cText(choice, lang),
          selected: answers.get(current.id) === choice.id,
          onSelect: () => handleSelect(current.id, choice.id),
        }))}
      />
    </FocusedExamShell>
    </div>
  );
}
