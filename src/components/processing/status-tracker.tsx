"use client";

import { Loader2, CheckCircle2, Circle, XCircle } from "lucide-react";
import type { UploadStatus } from "@/types";

const STAGES: { key: UploadStatus; label: string }[] = [
  { key: "UPLOADING", label: "Upload" },
  { key: "PREPROCESSING", label: "Preprocessing (blank removal & rotation)" },
  { key: "OCR_CRAWLING", label: "OCR (reading pages)" },
  { key: "SEGMENTING", label: "Segmentation (grouping documents)" },
  { key: "REVIEW", label: "Ready for review" },
];

const STATUS_ORDER: UploadStatus[] = [
  "UPLOADING",
  "PREPROCESSING",
  "OCR_CRAWLING",
  "SEGMENTING",
  "REVIEW",
];

export function StatusTracker({
  status,
  errorMessage,
}: {
  status: UploadStatus;
  errorMessage: string | null;
}) {
  const currentIndex = STATUS_ORDER.indexOf(status);

  return (
    <div className="space-y-6">
      <h2 className="text-2xl font-bold text-center mb-8">
        Processing your PDF...
      </h2>

      <div className="space-y-4">
        {STAGES.map((stage, i) => {
          const stageIndex = STATUS_ORDER.indexOf(stage.key);
          const isComplete = stageIndex < currentIndex;
          const isCurrent = stageIndex === currentIndex;
          const isFailed = status === "FAILED" && isCurrent;

          return (
            <div key={stage.key} className="flex items-center gap-3">
              {isFailed ? (
                <XCircle className="w-5 h-5 text-red-500" />
              ) : isComplete ? (
                <CheckCircle2 className="w-5 h-5 text-green-500" />
              ) : isCurrent ? (
                <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
              ) : (
                <Circle className="w-5 h-5 text-gray-300" />
              )}
              <span
                className={
                  isFailed
                    ? "text-red-600 font-medium"
                    : isCurrent
                      ? "text-blue-600 font-medium"
                      : isComplete
                        ? "text-green-600"
                        : "text-gray-400"
                }
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>

      {errorMessage && (
        <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md text-sm text-red-700">
          {errorMessage}
        </div>
      )}
    </div>
  );
}
