import sharp from "sharp";
import {
  BLANK_PAGE_CONTENT_DENSITY_THRESHOLD,
  BLANK_PAGE_TEXT_LENGTH_THRESHOLD,
} from "@/lib/constants";

export type PageAnalysis = {
  contentDensity: number;
  textLength: number;
  isBlank: boolean;
};

/**
 * Analyze a rendered page image for blankness.
 * Uses pixel density analysis: converts to grayscale, counts non-white pixels.
 */
export async function analyzePageImage(
  imagePath: string,
  extractedText: string
): Promise<PageAnalysis> {
  const image = sharp(imagePath);
  const { width, height } = await image.metadata();

  if (!width || !height) {
    console.warn(`[analyzer] Image has no dimensions: ${imagePath}`);
    return { contentDensity: 0, textLength: 0, isBlank: true };
  }
  console.log(`[analyzer] Analyzing ${imagePath} (${width}x${height})`);

  // Convert to grayscale raw pixels
  const rawBuffer = await image
    .grayscale()
    .raw()
    .toBuffer();

  // Count pixels darker than threshold (240 out of 255 = content)
  let contentPixels = 0;
  const totalPixels = rawBuffer.length;
  for (let i = 0; i < totalPixels; i++) {
    if (rawBuffer[i] < 240) {
      contentPixels++;
    }
  }

  const contentDensity = contentPixels / totalPixels;
  const textLength = extractedText.trim().length;

  const isBlank =
    contentDensity < BLANK_PAGE_CONTENT_DENSITY_THRESHOLD &&
    textLength < BLANK_PAGE_TEXT_LENGTH_THRESHOLD;

  return { contentDensity, textLength, isBlank };
}
