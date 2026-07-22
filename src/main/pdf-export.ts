const CSS_PIXELS_PER_INCH = 96
const A4_WIDTH_INCHES = 8.27
const MAX_PAGE_HEIGHT_INCHES = 100
const VERTICAL_PADDING_PIXELS = 80

export interface PdfPageSize {
  width: number
  height: number
}

/** Electron printToPDF custom page dimensions are inches, not microns. */
export function getPdfPageSize(contentHeightPixels: number): PdfPageSize {
  const contentHeightInches = (contentHeightPixels + VERTICAL_PADDING_PIXELS) / CSS_PIXELS_PER_INCH
  return {
    width: A4_WIDTH_INCHES,
    height: Math.min(Math.max(contentHeightInches, A4_WIDTH_INCHES), MAX_PAGE_HEIGHT_INCHES),
  }
}
