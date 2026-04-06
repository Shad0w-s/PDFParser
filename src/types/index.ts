export type UploadStatus =
  | "UPLOADING"
  | "PREPROCESSING"
  | "OCR_CRAWLING"
  | "SEGMENTING"
  | "REVIEW"
  | "FINALIZED"
  | "FAILED";

export type UploadWithCounts = {
  id: string;
  originalName: string;
  fileSize: number;
  totalPages: number;
  status: UploadStatus;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
};

export type PageData = {
  id: string;
  pageNumber: number;
  isBlank: boolean;
  isRemoved: boolean;
  ocrText: string | null;
  ocrCompleted: boolean;
  segmentId: string | null;
};

export type SegmentData = {
  id: string;
  label: string;
  colorHex: string;
  sortOrder: number;
  aiReasoning: string | null;
  pages: PageData[];
};

export type LibraryItemData = {
  id: string;
  segmentLabel: string;
  fileName: string;
  pageCount: number;
  fileSize: number;
  sourcePages: number[];
  sourceFileName: string;
  createdAt: string;
};
