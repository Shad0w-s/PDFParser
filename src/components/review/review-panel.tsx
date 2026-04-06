"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import type { SegmentData, PageData } from "@/types";

type Props = {
  uploadId: string;
  segments: SegmentData[];
  pages: PageData[];
  onRefresh: () => void;
};

export function ReviewPanel({ uploadId, segments, pages, onRefresh }: Props) {
  const [selectedPage, setSelectedPage] = useState<number | null>(
    pages.find((p) => !p.isRemoved)?.pageNumber ?? null
  );
  const [localSegments, setLocalSegments] = useState(segments);
  const [saving, setSaving] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [showOcr, setShowOcr] = useState(true);

  const unassignedPages = pages.filter(
    (p) => !p.isRemoved && !p.segmentId
  );

  // Find OCR text for the currently selected page
  const selectedPageData = selectedPage
    ? pages.find((p) => p.pageNumber === selectedPage)
    : null;

  const handleRemovePageFromSegment = (segmentId: string, pageId: string) => {
    setLocalSegments((prev) =>
      prev.map((seg) =>
        seg.id === segmentId
          ? { ...seg, pages: seg.pages.filter((p) => p.id !== pageId) }
          : seg
      )
    );
  };

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      const assignments = localSegments.flatMap((seg) =>
        seg.pages.map((p) => ({ pageId: p.id, segmentId: seg.id }))
      );
      await fetch(`/api/uploads/${uploadId}/segments`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ assignments }),
      });
      onRefresh();
    } finally {
      setSaving(false);
    }
  };

  const handleFinalize = async () => {
    setFinalizing(true);
    try {
      await fetch(`/api/uploads/${uploadId}/finalize`, { method: "POST" });
      onRefresh();
    } finally {
      setFinalizing(false);
    }
  };

  return (
    <div className="flex flex-1 overflow-hidden">
      {/* Left sidebar - segments */}
      <div className="w-[380px] border-r bg-white overflow-y-auto p-4 space-y-4">
        <h3 className="font-semibold text-lg">Document Segments</h3>

        {localSegments.map((segment) => (
          <div
            key={segment.id}
            className="border rounded-lg overflow-hidden"
          >
            <div
              className="px-3 py-2 text-white text-sm font-medium"
              style={{ backgroundColor: segment.colorHex }}
            >
              {segment.label}
            </div>
            <div className="p-3">
              {segment.aiReasoning && (
                <p className="text-xs text-gray-500 mb-2">
                  {segment.aiReasoning}
                </p>
              )}
              <div className="flex flex-wrap gap-1">
                {segment.pages.map((page) => (
                  <button
                    key={page.id}
                    onClick={() => setSelectedPage(page.pageNumber)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium transition-colors
                      ${selectedPage === page.pageNumber
                        ? "ring-2 ring-offset-1 ring-blue-500"
                        : ""
                      }`}
                    style={{
                      backgroundColor: segment.colorHex + "20",
                      color: segment.colorHex,
                    }}
                  >
                    p.{page.pageNumber}
                    <span
                      className="ml-1 hover:text-red-500 cursor-pointer"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRemovePageFromSegment(segment.id, page.id);
                      }}
                    >
                      &times;
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        ))}

        {unassignedPages.length > 0 && (
          <div className="border rounded-lg overflow-hidden border-dashed">
            <div className="px-3 py-2 bg-gray-100 text-gray-600 text-sm font-medium">
              Unassigned Pages
            </div>
            <div className="p-3 flex flex-wrap gap-1">
              {unassignedPages.map((page) => (
                <button
                  key={page.id}
                  onClick={() => setSelectedPage(page.pageNumber)}
                  className={`px-2 py-1 rounded text-xs font-medium bg-gray-100 text-gray-600
                    ${selectedPage === page.pageNumber
                      ? "ring-2 ring-offset-1 ring-blue-500"
                      : ""
                    }`}
                >
                  p.{page.pageNumber}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2 pt-4 border-t">
          <button
            onClick={handleSaveChanges}
            disabled={saving}
            className="flex-1 px-3 py-2 text-sm bg-white border rounded-md hover:bg-gray-50 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
          <button
            onClick={handleFinalize}
            disabled={finalizing}
            className="flex-1 px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50"
          >
            {finalizing ? "Finalizing..." : "Finalize & Save"}
          </button>
        </div>
      </div>

      {/* Main area - PDF viewer + OCR output */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Page image viewer */}
        <div className="flex-1 flex items-center justify-center bg-gray-100 p-4 overflow-auto">
          {selectedPage ? (
            <div className="max-w-full max-h-full">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={`/api/uploads/${uploadId}/pages/${selectedPage}/image`}
                alt={`Page ${selectedPage}`}
                className="max-h-[55vh] shadow-lg rounded"
              />
              <p className="text-center text-sm text-gray-500 mt-2">
                Page {selectedPage}
              </p>
            </div>
          ) : (
            <p className="text-gray-400">Select a page to preview</p>
          )}
        </div>

        {/* OCR output panel */}
        {selectedPage && (
          <div className="border-t bg-white">
            <div className="flex items-center justify-between px-4 py-2 border-b bg-gray-50">
              <span className="text-sm font-medium text-gray-700">
                OCR Output — Page {selectedPage}
                {selectedPageData?.ocrCompleted === false && (
                  <span className="ml-2 text-yellow-600">(not yet processed)</span>
                )}
              </span>
              <button
                onClick={() => setShowOcr(!showOcr)}
                className="flex items-center gap-1 text-xs text-gray-500 hover:text-gray-700"
              >
                {showOcr ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                {showOcr ? "Hide" : "Show"}
              </button>
            </div>
            {showOcr && (
              <div className="px-4 py-3 max-h-[25vh] overflow-y-auto">
                {selectedPageData?.ocrText ? (
                  <pre className="text-xs text-gray-700 whitespace-pre-wrap font-mono leading-relaxed">
                    {selectedPageData.ocrText}
                  </pre>
                ) : (
                  <p className="text-xs text-gray-400 italic">
                    {selectedPageData?.ocrCompleted
                      ? "No OCR text returned for this page (model returned empty)"
                      : "OCR has not been run on this page yet"}
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
