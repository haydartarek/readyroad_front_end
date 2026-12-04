"use client";

import { useLocalizedRouter } from "@/hooks/use-localized-router";

import axios from "axios";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "@/components/localized-link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Flag,
  Shapes,
} from "lucide-react";
import { SignImage } from "@/components/traffic-signs/sign-image";
import { ExamQuestionImageFrame } from "@/components/exam/exam-question-image-frame";
import { FocusedExamShell } from "@/components/exam/focused-exam-shell";
import { FocusedQuestionCard } from "@/components/exam/focused-question-card";
import { ExitConfirmDialog } from "@/components/exam/exit-confirm-dialog";
import { ResultAnswerBlock } from "@/components/results/result-review";
import { SignPracticeResultView } from "@/components/results/sign-practice-result-view";
import { ServiceUnavailableBanner } from "@/components/ui/service-unavailable-banner";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/language-context";
import { apiClient, isServiceUnavailable, logApiError } from "@/lib/api";
import { API_ENDPOINTS } from "@/lib/constants";
import { resolveTrafficSignImage } from "@/lib/sign-image-resolver";
import { getTrafficSignName } from "@/lib/traffic-sign-presentation";
import type { TrafficSign } from "@/lib/types";
import {
  getPracticeResults,
  abandonPracticeSession,
  startPracticeSession,
  submitPracticeAnswer,
  type SignChoice,
  type SignPracticeAnswerResponse,
  type SignPracticeSession,
  type SignQuizQuestion,
} from "@/services";

type Lang = "en" | "ar" | "nl" | "fr";

type AnswerState = {
  response: SignPracticeAnswerResponse;
  selectedChoiceId: number;
  timeTaken: number;
};

function getQuestionText(question: SignQuizQuestion, language: Lang) {
  const key =
    `question${language.charAt(0).toUpperCase() + language.slice(1)}` as keyof SignQuizQuestion;
  return (question[key] as string) || question.questionEn || "";
}

function getChoiceText(choice: SignChoice, language: Lang) {
  const key =
    `text${language.charAt(0).toUpperCase() + language.slice(1)}` as keyof SignChoice;
  return (choice[key] as string) || choice.textEn || "";
}

function getExplanation(
  response: SignPracticeAnswerResponse,
  language: Lang,
): string {
  const key =
    `explanation${language.charAt(0).toUpperCase() + language.slice(1)}` as keyof SignPracticeAnswerResponse;
  return (response[key] as string) || response.explanationEn || "";
}

function getApiErrorStatusAndMessage(error: unknown): {
  status?: number;
  message?: string;
} {
  if (!axios.isAxiosError(error)) {
    return {};
  }

  const data = error.response?.data;
  const message =
    data && typeof data === "object" && "message" in data
      ? (data as { message?: unknown }).message
      : undefined;

  return {
    status: error.response?.status,
    message: typeof message === "string" ? message : undefined,
  };
}

function LoadingState() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-background to-muted/35">
      <div className="container mx-auto max-w-7xl px-4 py-5 md:py-6 space-y-4">
        <div className="h-5 w-56 animate-pulse rounded-full bg-muted" />
        <div className="rounded-[1.75rem] border border-border/60 bg-card p-5 shadow-sm md:p-6">
          <div className="grid gap-4 lg:grid-cols-[190px_minmax(0,1fr)] lg:items-center">
            <div className="mx-auto h-40 w-40 animate-pulse rounded-[1.5rem] bg-muted" />
            <div className="space-y-4">
              <div className="h-8 w-40 animate-pulse rounded-full bg-muted" />
              <div className="h-12 w-2/3 animate-pulse rounded-2xl bg-muted" />
              <div className="h-6 w-1/2 animate-pulse rounded-xl bg-muted" />
            </div>
          </div>
        </div>
        <div className="h-80 animate-pulse rounded-[1.75rem] bg-card" />
      </div>
    </div>
  );
}

export default function TrafficSignPracticePage() {
  const params = useParams<{ signCode: string }>();
  const routeParam = params.signCode;
  const router = useLocalizedRouter();
  const { t, language, isRTL } = useLanguage();
  const currentLanguage = (["nl", "en", "ar", "fr"] as Lang[]).includes(
    language as Lang,
  )
    ? (language as Lang)
    : "en";

  const [sign, setSign] = useState<TrafficSign | null>(null);
  const [session, setSession] = useState<SignPracticeSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submissionError, setSubmissionError] = useState<string | null>(null);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);
  const [initialAnsweredCount, setInitialAnsweredCount] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);
  const [answerState, setAnswerState] = useState<AnswerState | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [startedAt, setStartedAt] = useState<number>(Date.now());
  const [done, setDone] = useState(false);
  const [showExitDialog, setShowExitDialog] = useState(false);

  const actionRef = useRef<HTMLDivElement | null>(null);
  const requestedCode = routeParam.trim();

  const routeCode = sign?.routeCode ?? routeParam;

  const initializeSession = useCallback(async (identifier: string) => {
    const [signResponse, practiceSession] = await Promise.all([
      apiClient.get<TrafficSign>(
        API_ENDPOINTS.TRAFFIC_SIGNS.DETAIL(identifier),
      ),
      startPracticeSession(identifier),
    ]);

    const practiceResults = await getPracticeResults(practiceSession.sessionId);
    const answeredQuestionIds = new Set(practiceResults.questionResults.map((detail) => detail.questionId));
    const remainingQuestions = practiceSession.questions.filter((question) => !answeredQuestionIds.has(question.id));

    setSign(signResponse.data);
    setSession({
      ...practiceSession,
      questions: remainingQuestions,
    });
    setInitialAnsweredCount(answeredQuestionIds.size);
    setCurrentIndex(0);
    setSelectedChoice(null);
    setAnswerState(null);
    setDone(practiceSession.status === "COMPLETED" || remainingQuestions.length === 0);
    setStartedAt(Date.now());
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadError(null);
    setSubmissionError(null);
    setServiceUnavailable(false);

    initializeSession(requestedCode)
      .catch((apiError) => {
        logApiError("Failed to initialize sign practice session", apiError);
        if (!cancelled) {
          if (isServiceUnavailable(apiError)) {
            setServiceUnavailable(true);
          } else {
            setLoadError(t("sign_quiz.error_load"));
          }
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [initializeSession, requestedCode, t]);

  useEffect(() => {
    if (!sign) {
      return;
    }

    const canonicalCode = sign.routeCode;
    if (!canonicalCode || routeParam === canonicalCode) {
      return;
    }

    router.replace(`/traffic-signs/${canonicalCode}/practice`);
  }, [routeParam, router, sign]);

  const questions = session?.questions ?? [];
  const currentQuestion = questions[currentIndex];
  const answeredCount =
    initialAnsweredCount + currentIndex + (answerState ? 1 : 0);
  const progressPercentage = session?.totalQuestions
    ? (answeredCount / session.totalQuestions) * 100
    : 0;
  const displayQuestionNumber = Math.min(
    initialAnsweredCount + currentIndex + 1,
    session?.totalQuestions ?? 0,
  );

  const handleSubmit = useCallback(async () => {
    if (!session || !currentQuestion || selectedChoice === null || submitting) {
      return;
    }

    const elapsedSeconds = Math.max(
      1,
      Math.round((Date.now() - startedAt) / 1000),
    );

    setSubmissionError(null);
    setSubmitting(true);
    try {
      const response = await submitPracticeAnswer(
        session.sessionId,
        currentQuestion.id,
        selectedChoice,
        elapsedSeconds,
      );

      setAnswerState({
        response,
        selectedChoiceId: selectedChoice,
        timeTaken: elapsedSeconds,
      });


      if (response.sessionCompleted) {
        setDone(true);
      }

      setTimeout(() => {
        actionRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        });
      }, 120);
    } catch (apiError) {
      logApiError("Failed to submit practice answer", apiError);
      const { status, message } = getApiErrorStatusAndMessage(apiError);

      if (
        status === 409 &&
        message?.toLowerCase().includes("already answered")
      ) {
        try {
          await initializeSession(routeCode);
          return;
        } catch (reloadError) {
          logApiError(
            "Failed to resync sign practice session after duplicate answer",
            reloadError,
          );
        }
      }

      setSubmissionError(t("practice.submission_error"));
    } finally {
      setSubmitting(false);
    }
  }, [
    currentQuestion,
    initializeSession,
    routeCode,
    selectedChoice,
    session,
    startedAt,
    submitting,
    t,
  ]);

  const handleNext = useCallback(() => {
    if (currentIndex + 1 >= questions.length) {
      setDone(true);
      return;
    }

    setCurrentIndex((value) => value + 1);
    setSelectedChoice(null);
    setAnswerState(null);
    setStartedAt(Date.now());
  }, [currentIndex, questions.length]);

  const handleRestart = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setSubmissionError(null);

    try {
      await initializeSession(routeCode);
    } catch (apiError) {
      logApiError("Failed to restart sign practice session", apiError);
      if (isServiceUnavailable(apiError)) {
        setServiceUnavailable(true);
      } else {
        setLoadError(t("sign_quiz.error_load"));
      }
    } finally {
      setLoading(false);
    }
  }, [initializeSession, routeCode, t]);

  const handleAbandon = useCallback(async () => {
    if (!session || done) return;
    try {
      setSubmitting(true);
      await abandonPracticeSession(session.sessionId);
      router.push(`/traffic-signs/${routeCode}`);
    } catch (apiError) {
      logApiError("Failed to abandon sign practice", apiError);
      setSubmissionError(t("practice.submission_error"));
      setSubmitting(false);
    }
  }, [done, routeCode, router, session, t]);

  if (serviceUnavailable) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <ServiceUnavailableBanner
          onRetry={() => {
            setServiceUnavailable(false);
            setLoadError(null);
            setSubmissionError(null);
            setLoading(true);
            initializeSession(requestedCode)
              .catch((apiError) => {
                logApiError("Retry failed for sign practice", apiError);
                if (isServiceUnavailable(apiError)) {
                  setServiceUnavailable(true);
                } else {
                  setLoadError(t("sign_quiz.error_load"));
                }
              })
              .finally(() => setLoading(false));
          }}
          className="max-w-xl"
        />
      </div>
    );
  }

  if (loading) {
    return <LoadingState />;
  }

  if (loadError || !sign || !session) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6">
        <div className="max-w-md rounded-[2rem] border border-border/60 bg-card p-8 text-center shadow-sm">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Shapes className="h-8 w-8" />
          </div>
          <p className="text-base text-muted-foreground">
            {loadError || t("sign_quiz.error_load")}
          </p>
          <div className="mt-6 flex justify-center">
            <Button asChild className="rounded-xl">
              <Link href={`/traffic-signs/${routeCode}`}>
                {isRTL ? (
                  <ArrowRight className="mr-2 h-4 w-4" />
                ) : (
                  <ArrowLeft className="mr-2 h-4 w-4" />
                )}
                {t("sign_quiz.practice.back_to_sign")}
              </Link>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const signName = getTrafficSignName(sign, currentLanguage);
  if (done) {
    return <SignPracticeResultView key={session.sessionId} sessionId={session.sessionId} sign={sign} onRetry={() => void handleRestart()} />;
  }

  const difficultyLabel = currentQuestion
    ? t(`sign_quiz.${currentQuestion.difficulty.toLowerCase()}`)
    : undefined;

  return (
    <div className="px-4 pb-8 pt-1 md:pt-2 lg:px-8">
    <FocusedExamShell
      dir={isRTL ? "rtl" : "ltr"}
      counter={`${displayQuestionNumber} / ${session.totalQuestions}`}
      difficultyLabel={difficultyLabel}
      difficultyClassName="bg-primary/10 text-primary"
      progressPercent={progressPercentage}
      compactInformationBar
      afterCard={
        <div data-testid="exam-actions" className="mt-5 grid grid-cols-2 gap-3 border-t border-border pt-5 pb-3">
          <Button variant="destructive" size="lg" className="w-full whitespace-normal px-3" onClick={() => setShowExitDialog(true)}>
            {t("practice.exit_leave")}
          </Button>
          <Button variant="outline" size="lg" className="w-full whitespace-normal px-3" asChild>
            <Link href="/contact">
              <Flag className="h-4 w-4" />
              {t("practice_exam.report_question")}
            </Link>
          </Button>
        </div>
      }
    >
      {currentQuestion ? (
        <FocusedQuestionCard
          compactOptionGap
          compactMobile
          difficultyBadge={
            difficultyLabel ? (
              <span
                className="inline-flex min-h-8 items-center rounded-full border border-primary/20 bg-primary/10 px-3 text-xs font-black text-primary"
              >
                {difficultyLabel}
              </span>
            ) : null
          }
          media={
            <ExamQuestionImageFrame variant="theory" className="max-lg:max-h-[28svh] max-lg:p-1.5">
              <SignImage
                src={resolveTrafficSignImage(sign)}
                alt={signName}
                className="object-contain"
              />
            </ExamQuestionImageFrame>
          }
          title={getQuestionText(currentQuestion, currentLanguage)}
          options={currentQuestion.choices.map((choice) => {
            const isSelected = selectedChoice === choice.id;
            const isCorrect = answerState?.response.correctChoiceId === choice.id;
            const isWrong =
              !!answerState && isSelected && !answerState.response.isCorrect;

            return {
              key: choice.id,
              text: getChoiceText(choice, currentLanguage),
              disabled: !!answerState,
              state: !answerState
                ? isSelected
                  ? "selected"
                  : "idle"
                : isCorrect
                  ? "correct"
                  : isWrong
                    ? "incorrect"
                    : "neutral",
              selected: isSelected,
              onSelect: () => {
                setSelectedChoice(choice.id);
                setSubmissionError(null);
              },
            };
          })}
          footer={
            <div ref={actionRef}>
              <Button
                data-testid="exam-next"
                size="lg"
                className="w-full shadow-md shadow-primary/20"
                disabled={submitting || (!answerState && selectedChoice === null)}
                onClick={answerState ? handleNext : () => void handleSubmit()}
              >
                {!answerState ? (submitting ? t("practice.submitting") : t("sign_quiz.practice.select_answer")) : currentIndex + 1 < questions.length ? t("practice_exam.next_btn") : t("sign_quiz.practice.session_complete")}
                {answerState && (isRTL ? <ArrowLeft className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />)}
              </Button>
            </div>
          }
          feedback={
            <>
              {submissionError && !answerState ? (
                <div className="rounded-[1rem] border border-red-200 bg-red-50 px-3.5 py-3">
                  <p className="text-sm font-medium text-red-700">
                    {submissionError}
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {t("practice.submission_error_hint")}
                  </p>
                </div>
              ) : null}
              {answerState ? (
                <ResultAnswerBlock
                  label={
                    answerState.response.isCorrect
                      ? t("practice.answer_correct")
                      : t("practice.answer_incorrect")
                  }
                  tone={answerState.response.isCorrect ? "correct" : "incorrect"}
                >
                  {getExplanation(answerState.response, currentLanguage) || null}
                </ResultAnswerBlock>
              ) : null}
            </>
          }
        />
      ) : null}
      <ExitConfirmDialog
        open={showExitDialog}
        onOpenChange={setShowExitDialog}
        onStay={() => undefined}
        onLeave={() => void handleAbandon()}
        context="practice"
      />
    </FocusedExamShell>
    </div>
  );
}
