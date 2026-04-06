"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import { StatusTracker } from "@/components/processing/status-tracker";
import { ReviewPanel } from "@/components/review/review-panel";
import type { UploadStatus } from "@/types";

type UploadDetail = {
  id: string;
  originalName: string;
  totalPages: number;
  status: UploadStatus;
  errorMessage: string | null;
  pages: Array<{
    id: string;
    pageNumber: number;
    isBlank: boolean;
    isRemoved: boolean;
    ocrText: string | null;
    ocrCompleted: boolean;
    segmentId: string | null;
  }>;
  segments: Array<{
    id: string;
    label: string;
    colorHex: string;
    sortOrder: number;
    aiReasoning: string | null;
    pages: Array<{
      id: string;
      pageNumber: number;
      isBlank: boolean;
      isRemoved: boolean;
      ocrText: string | null;
      ocrCompleted: boolean;
      segmentId: string | null;
    }>;
  }>;
};

const PROCESSING_STATUSES: UploadStatus[] = [
  "PREPROCESSING",
  "OCR_CRAWLING",
  "SEGMENTING",
];

export default function UploadPage() {
  const params = useParams();
  const id = params.id as string;
  const [upload, setUpload] = useState<UploadDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [skipPreprocessing, setSkipPreprocessing] = useState(false);
  const [started, setStarted] = useState(false);
  const processTriggered = useRef(false);

  const fetchUpload = useCallback(async () => {
    try {
      const res = await fetch(`/api/uploads/${id}`);
      if (!res.ok) throw new Error("Failed to fetch upload");
      const data = await res.json();
      setUpload(data);
    } catch {
      setError("Failed to load upload data");
    }
  }, [id]);

  // Initial fetch
  useEffect(() => {
    fetchUpload();
  }, [fetchUpload]);

  // Poll while processing
  useEffect(() => {
    if (!upload || !PROCESSING_STATUSES.includes(upload.status)) return;

    const interval = setInterval(fetchUpload, 3000);
    return () => clearInterval(interval);
  }, [upload?.status, fetchUpload]);

  const handleStartProcessing = () => {
    if (processTriggered.current) return;
    processTriggered.current = true;
    setStarted(true);
    const qs = skipPreprocessing ? "?skipPreprocessing=true" : "";
    fetch(`/api/uploads/${id}/process${qs}`, { method: "POST" }).catch(
      console.error
    );
  };

  if (error) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <div className="text-center">
          <p className="text-red-500 mb-4">{error}</p>
          <Link href="/" className="text-blue-600 hover:underline">
            Back to Home
          </Link>
        </div>
      </div>
    );
  }

  if (!upload) {
    return (
      <div className="min-h-screen bg-zinc-50 flex items-center justify-center">
        <p className="text-gray-500">Loading...</p>
      </div>
    );
  }

  const isProcessing = started && PROCESSING_STATUSES.includes(upload.status);
  const showStartScreen = upload.status === "PREPROCESSING" && !started;

  return (
    <div className="min-h-screen bg-zinc-50 flex flex-col">
      <header className="border-b bg-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/" className="text-sm text-gray-500 hover:text-gray-700">
              &larr; Back
            </Link>
            <h1 className="text-lg font-semibold">{upload.originalName}</h1>
            <span className="text-sm text-gray-500">
              {upload.totalPages} pages
            </span>
          </div>
          <Link
            href="/library"
            className="text-sm text-blue-600 hover:text-blue-800"
          >
            Library
          </Link>
        </div>
      </header>

      {/* Start screen — shown before processing begins */}
      {showStartScreen && (
        <div className="max-w-md mx-auto w-full px-6 py-16 text-center">
          <h2 className="text-2xl font-bold mb-6">Ready to Process</h2>
          <p className="text-gray-600 mb-8">
            {upload.totalPages} pages will be rendered, OCR'd, and segmented into documents.
          </p>

          <div className="mb-6 p-4 bg-white border rounded-lg text-left">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={skipPreprocessing}
                onChange={(e) => setSkipPreprocessing(e.target.checked)}
                className="w-4 h-4 rounded border-gray-300"
              />
              <div>
                <p className="text-sm font-medium">Skip preprocessing</p>
                <p className="text-xs text-gray-500">
                  Disable blank page removal and auto-rotation. Use this if pages are getting incorrectly removed.
                </p>
              </div>
            </label>
          </div>

          <button
            onClick={handleStartProcessing}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 font-medium"
          >
            Start Processing
          </button>
        </div>
      )}

      {isProcessing && (
        <div className="max-w-2xl mx-auto w-full px-6 py-16">
          <StatusTracker
            status={upload.status}
            errorMessage={upload.errorMessage}
          />
        </div>
      )}

      {upload.status === "REVIEW" && (
        <ReviewPanel
          uploadId={upload.id}
          segments={upload.segments}
          pages={upload.pages}
          onRefresh={fetchUpload}
        />
      )}

      {upload.status === "FINALIZED" && (
        <div className="max-w-2xl mx-auto w-full px-6 py-16 text-center">
          <h2 className="text-2xl font-bold mb-4">
            Documents saved to library!
          </h2>
          <Link
            href="/library"
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            Go to Library
          </Link>
        </div>
      )}

      {upload.status === "FAILED" && (
        <div className="max-w-2xl mx-auto w-full px-6 py-16 text-center">
          <h2 className="text-2xl font-bold text-red-600 mb-4">
            Processing Failed
          </h2>
          <p className="text-gray-600 mb-4">{upload.errorMessage}</p>
          <Link href="/" className="text-blue-600 hover:underline">
            Try Again
          </Link>
        </div>
      )}
    </div>
  );
}
