"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/contexts/language-context";
import apiClient, { isServiceUnavailable, logApiError } from "@/lib/api";
import { ServiceUnavailableBanner } from "@/components/ui/service-unavailable-banner";
import { ExamResultView, type ExamResults } from "@/components/results/exam-result-view";
import { toast } from "sonner";
import { ClipboardList, RefreshCw } from "lucide-react";

function LoadingSpinner({
  message,
  subtitle,
}: {
  message: string;
  subtitle: string;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background via-background to-muted/35 px-4">
      <div className="flex flex-col items-center gap-5 text-center">
        <div className="relative h-20 w-20">
          <div className="absolute inset-0 rounded-full border-4 border-primary/20" />
          <div className="absolute inset-0 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <div className="absolute inset-0 flex items-center justify-center">
            <ClipboardList className="h-8 w-8 text-primary" />
          </div>
        </div>
        <div className="space-y-1">
          <p className="font-semibold text-foreground">{message}</p>
          <p className="text-sm text-muted-foreground">{subtitle}</p>
        </div>
      </div>
    </div>
  );
}

export default function ExamResultsPage() {
  const params = useParams();
  const { t } = useLanguage();
  const paramIdRaw = (params as Record<string, string | string[] | undefined>)
    .id;
  const paramId = Array.isArray(paramIdRaw) ? paramIdRaw[0] : paramIdRaw;
  const fromParam = paramId ? parseInt(paramId, 10) : NaN;

  const fromStorage = useMemo(() => {
    if (typeof window === "undefined") return NaN;
    try {
      const raw = localStorage.getItem("current_exam");
      if (!raw) return NaN;
      const parsed = JSON.parse(raw);
      return typeof parsed?.examId === "number" ? parsed.examId : NaN;
    } catch {
      return NaN;
    }
  }, []);

  const examId = Number.isFinite(fromParam) ? fromParam : fromStorage;
  const [results, setResults] = useState<ExamResults | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);
  const [fetchKey, setFetchKey] = useState(0);
  useEffect(() => {
    if (!Number.isFinite(examId) || examId <= 0) {
      setIsLoading(false);
      setError(t("exam.results_invalid"));
      return;
    }

    const fetchResults = async () => {
      try {
        setIsLoading(true);
        const response = await apiClient.get<ExamResults>(
          `/exams/simulations/${examId}/results`,
        );
        setResults(response.data);
        setError(null);
      } catch (err) {
        logApiError("Failed to fetch results", err);
        if (isServiceUnavailable(err)) {
          setServiceUnavailable(true);
        } else {
          const message = t("exam.results_load_failed");
          setError(message);
          toast.error(message);
        }
      } finally {
        setIsLoading(false);
      }
    };

    fetchResults();
  }, [examId, fetchKey, t]);

  if (isLoading) {
    return (
      <LoadingSpinner
        message={t("exam.results_loading")}
        subtitle={t("practice_exam.badge")}
      />
    );
  }

  if (serviceUnavailable) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background via-background to-muted/35 px-4">
        <ServiceUnavailableBanner
          onRetry={() => {
            setServiceUnavailable(false);
            setFetchKey((current) => current + 1);
          }}
          className="max-w-md"
        />
      </div>
    );
  }

  if (error || !results) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-background via-background to-muted/35 px-4">
        <div className="w-full max-w-md space-y-4 text-center">
          <div className="text-6xl">⚠️</div>
          <Alert variant="destructive">
            <AlertDescription>
              {error || t("exam.results_not_found")}
            </AlertDescription>
          </Alert>
          <Button
            variant="outline"
            onClick={() => {
              setError(null);
              setFetchKey((current) => current + 1);
            }}
            className="gap-2"
          >
            <RefreshCw className="h-4 w-4" />
            {t("common.retry")}
          </Button>
        </div>
      </div>
    );
  }

  return <ExamResultView results={results} />;
}
