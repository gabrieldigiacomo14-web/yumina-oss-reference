/**
 * The Map: what a card holds and who acts on it, worked out from the card alone. The working-out
 * lives in the engine (`@yumina/engine`, card-map/card-map.ts) so the Studio assistant and the MCP
 * read the same picture this page draws. This file keeps the page's import path.
 */
export {
  AI_COLOURS, aiColours, cardMapOf, GAME_BOX, loreBoxId, MAX_TAGS, memBoxId, NEUTRAL_AI, orderAis, readsOf, tagsOf, usesBox, varBoxId, writesTo,
} from "@yumina/engine";
export type { CardMapView, MapAi, MapBox, MapIcon, MapKind, MapKnow, MapOut, MapRow, CardMapTranslate as Translate } from "@yumina/engine";
