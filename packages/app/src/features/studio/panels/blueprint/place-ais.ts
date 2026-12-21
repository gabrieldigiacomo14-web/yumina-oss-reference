/**
 * Who is on a card and where, for the canvas. The working-out lives in the engine
 * (`@yumina/engine`, card-map/place-ais.ts) so the Studio assistant and the MCP read the same
 * rows the board draws. This file keeps the canvas's import path.
 */
export {
  AI_BANDS, aiBandHeads, aiBandOf, aiBands, aisLivingIn, aiTypeOf, callsReading, codeCallRows, entryReadBy, gameAiRows, gameBookIds,
  jobOf, livesSomewhere, namedByNote, placeAis, platformRows, returnsOf, storyAiIsCalled,
} from "@yumina/engine";
export type { AiBand, PlaceAiRow, PlaceAis } from "@yumina/engine";
