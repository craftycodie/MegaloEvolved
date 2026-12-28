export const REQUISITION_PALETTE_BASELINES = [
  "empty",
  "spartan",
  "elite",
  "full",
] as const;

export type RequisitionPaletteBaseline =
  (typeof REQUISITION_PALETTE_BASELINES)[number];

export const REQUISITION_ITEM_STATES = ["enabled", "disabled", "full"] as const;

export type RequisitionItemState = (typeof REQUISITION_ITEM_STATES)[number];

export interface RequisitionPaletteItem {
  /** Numeric cost when present (`item "needler" 100`). */
  cost?: number;
  /** Absolute object type index from objects list / quoted name resolution. */
  objectTypeIndex: number;
  /** Identifier state when no numeric cost is given. */
  state?: RequisitionItemState;
}

export interface RequisitionPalette {
  baseline: RequisitionPaletteBaseline;
  items: RequisitionPaletteItem[];
  name: string;
}
