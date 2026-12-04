"use client";

import { ExamResultView } from "@/components/results/exam-result-view";
import type { SignExamResult } from "@/services/signQuizService";

export function SignExamResultView({ result }: { result: SignExamResult }) {
  const retryHref = `/traffic-signs/${encodeURIComponent(result.routeCode || result.signCode)}/exam/${result.examNumber}`;
  return (
    <ExamResultView
      retryHref={retryHref}
      showAnalytics={false}
      results={{
        totalQuestions: result.totalLinked,
        correctAnswers: result.correctAnswers,
        wrongAnswers: result.wrongAnswers,
        unansweredCount: result.unansweredCount,
        answeredCount: result.answeredCount,
        scorePercentage: result.scorePercentage,
        passed: result.passed,
        passingScore: result.passingThreshold,
        passingThreshold: result.passingThreshold,
        timeTakenSeconds: null,
        averageTimePerQuestion: null,
        categoryBreakdown: [],
        incorrectQuestions: [],
        allAnswers: result.questionResults.map((q) => ({
          questionId: q.questionId,
          questionTextEn: q.questionEn,
          questionTextAr: q.questionAr,
          questionTextNl: q.questionNl,
          questionTextFr: q.questionFr,
          selectedOptionText: null,
          selectedOptionTextEn: q.selectedTextEn ?? (q.isCorrect ? q.correctTextEn : null),
          selectedOptionTextAr: q.selectedTextAr ?? (q.isCorrect ? q.correctTextAr : null),
          selectedOptionTextNl: q.selectedTextNl ?? (q.isCorrect ? q.correctTextNl : null),
          selectedOptionTextFr: q.selectedTextFr ?? (q.isCorrect ? q.correctTextFr : null),
          correctOptionText: null,
          correctOptionTextEn: q.correctTextEn,
          correctOptionTextAr: q.correctTextAr,
          correctOptionTextNl: q.correctTextNl,
          correctOptionTextFr: q.correctTextFr,
          explanationEn: q.explanationEn,
          explanationAr: q.explanationAr,
          explanationNl: q.explanationNl,
          explanationFr: q.explanationFr,
          categoryName: result.signCode,
          categoryNameEn: result.nameEn,
          categoryNameAr: result.nameAr,
          categoryNameNl: result.nameNl,
          categoryNameFr: result.nameFr,
          categoryCode: result.signCode,
          contentImageUrl: result.signImagePath,
          difficulty: q.difficulty,
          isCorrect: q.isCorrect === true,
          wasTimeout: !q.answered,
        })),
      }}
    />
  );
}
