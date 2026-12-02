/**
 * Label sizes for the designer (ADR-0036 in maker-5-shared): the sticker
 * papers already bought (as in global.css's die-cut sheets), a few common
 * sizes, and the stock's own label cells. Width × height in mm, the corner
 * radius of the die-cut. Measurements only: no brand's template data.
 */
export interface LabelSize { id: string; w: number; h: number; r: number }

export const LABEL_SIZES: LabelSize[] = [
  { id: "70x37", w: 70, h: 37, r: 0 },
  { id: "63.5x38.1", w: 63.5, h: 38.1, r: 2 },
  { id: "38.1x21.2", w: 38.1, h: 21.2, r: 1.5 },
  { id: "100x50", w: 100, h: 50, r: 2 },
  { id: "89x36", w: 89, h: 36, r: 2 },
  { id: "50x25", w: 50, h: 25, r: 1.5 },
  { id: "40x40", w: 40, h: 40, r: 2 },
  { id: "30x30", w: 30, h: 30, r: 1.5 },
  { id: "25x10", w: 25, h: 10, r: 1 },
  { id: "18x10", w: 18, h: 10, r: 0.5 },
  { id: "105x148", w: 105, h: 148, r: 0 },
];

export const sizeLabel = (s: { w: number; h: number }) => `${s.w} × ${s.h} mm`;
