import type { RequisitionPaletteElementNode } from "src/frontend/abstract-syntax-tree/elements/requisition_palette";
import {
  REQUISITION_ITEM_STATES,
  REQUISITION_PALETTE_BASELINES,
} from "src/frontend/intermediate-representation/game/megalogamengine/megalogamengine_requisitions";
import {
  emitElementKeyword,
  emitLocation,
} from "src/language-service/highlighting/emit";
import { highlightEnumKeyword } from "src/language-service/highlighting/helpers";
import type { SemanticToken } from "src/language-service/highlighting/types";

export const highlightRequisitionPalette = (
  out: SemanticToken[],
  element: RequisitionPaletteElementNode
): void => {
  emitElementKeyword(out, element.keywordLocation);
  for (const location of element.baselineKeywords) {
    emitLocation(out, location, "parameter");
  }
  if (element.baseline !== undefined) {
    highlightEnumKeyword(out, element.baseline, REQUISITION_PALETTE_BASELINES);
  }
  for (const item of element.items) {
    emitLocation(out, item.keywordLocation, "parameter");
    highlightEnumKeyword(out, item.state, REQUISITION_ITEM_STATES);
  }
};
