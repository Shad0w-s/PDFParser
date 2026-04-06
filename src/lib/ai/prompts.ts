export const OCR_PROMPT = `You are an OCR agent. Extract ALL text visible in this document page image.

Instructions:
- Read every piece of text you can see: headers, body text, footers, page numbers, stamps, handwriting, table contents, form fields, watermarks, and captions.
- Preserve the structure and reading order as much as possible.
- For tables, represent them with aligned columns or pipe-separated values.
- If text is partially obscured or low quality, provide your best reading of it.
- If the page is truly blank with no visible text or content at all, respond with exactly: [EMPTY PAGE]

Return only the extracted text, nothing else.`;

export const SEGMENTATION_PROMPT = `You are a document segmentation agent. Below are OCR results from a multi-document PDF scan. Each entry is labeled with its page number.

Your task: Determine which pages belong to which logical document. Look for document boundaries such as:
- Title pages or cover sheets
- Changes in document type (e.g., letter to form to report)
- Clear topic/subject changes
- Header/footer changes indicating a new document
- Page numbering resets

Return ONLY a JSON array with this exact format (no markdown, no explanation):
[
  {
    "label": "Brief descriptive name for the document",
    "pages": [1, 2, 3],
    "reasoning": "Brief explanation of why these pages are grouped together"
  }
]

Every non-blank page must be assigned to exactly one segment. Page numbers should be sorted ascending within each segment.

OCR Results:
`;
