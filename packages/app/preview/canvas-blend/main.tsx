/**
 * Preview page for the Studio canvas itself: the real board (BlueprintCanvasCore) on sample cards, on
 * the Studio's desk, with no account and no editor around it. Mounted the way the pack preview mounts
 * it (features/bundles/bundle-canvas-embed.tsx): guest mode, an ephemeral load.
 *
 * ?c=one|three|cellar|driving|scam|table   &ai=<AI key>  (opens that AI on load, for screenshots)
 * &idea puts the new card's idea note beside the card, to see that it stands clear of the AIs.
 * ?json=local/x.json draws a card file kept beside this page (preview/canvas-blend/local/ is ignored
 * by git: a real creator's card is looked at here and never committed).
 */
import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../preview.css";
import i18n from "@/lib/i18n";
import { migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { useEditorStore } from "@/stores/editor";
import { BlueprintCanvasCore } from "@/features/studio/panels/blueprint-panel";
import { GRAPH_LAYOUT_VERSION } from "@/features/studio/panels/blueprint/layout-version";
import { makeIdeaNote } from "@/features/studio/lib/idea-note";
import { AiSummary } from "@/features/studio/panels/blueprint/ai-summary";
import { driving, scam, table, tavern, tavernCellar } from "../../../engine/src/card-map/__tests__/samples";

const CARDS: Record<string, () => WorldDefinition> = { one: () => tavern(false), three: () => tavern(true), cellar: tavernCellar, driving, scam, table };
const q = new URLSearchParams(location.search);
const noDrill = () => {};

function Page({ world }: { world: WorldDefinition }) {
  const [n, setN] = useState(0);
  // &phone: an AI's row opens the top of its page, as the phone's board does (the form under it is the Studio's).
  const [opened, setOpened] = useState<string | null>(null);
  useEffect(() => {
    const store = useEditorStore.getState();
    // Guest mode is read-only. &edit draws the board as its author sees it (the load is still ephemeral: nothing is saved).
    store.setGuestMode(!q.has("edit"));
    // For a headless check of what an edit on the board did to the card (and that undo takes it back).
    if (q.has("edit")) (window as unknown as { __editor?: typeof useEditorStore }).__editor = useEditorStore;
    const { graphLayout: _layout, ...card } = migrateWorldDefinition(world as never) as WorldDefinition & { graphLayout?: unknown };
    const withNote = q.has("idea") ? { ...card, graphLayout: { version: GRAPH_LAYOUT_VERSION, nodes: {}, notes: [makeIdeaNote(["The game:", "Each turn the player:", "They come back for:"])] } } : card;
    store.loadWorldDefinition(withNote as WorldDefinition, { ephemeral: true });
    setN(1);
  }, [world]);
  // Open one AI's row, as a click on it would.
  useEffect(() => {
    const ai = q.get("ai");
    if (!n || !ai) return;
    const timer = setTimeout(() => document.querySelector<HTMLElement>(`[data-place-ai="${CSS.escape(ai)}"]`)?.click(), 1400);
    return () => clearTimeout(timer);
  }, [n]);
  return (
    <div className="dark studio-desk flex h-[100dvh] w-full flex-col text-foreground">
      <div className="studio-canvas relative min-h-0 flex-1">
        {n > 0 && <BlueprintCanvasCore onDrillPanel={noDrill} phone={q.has("phone") ? { onOpen: (id) => setOpened(id) } : undefined} sandboxedScreen={<div className="flex h-full min-h-[120px] w-full items-center justify-center bg-[#121318] text-xs text-white/40" />} />}
      </div>
      {opened?.startsWith("ai:") && (
        <div className="absolute inset-0 z-50 overflow-y-auto bg-[#121318] p-3.5" data-preview-page={opened} onClick={() => setOpened(null)}>
          <AiSummary world={useEditorStore.getState().worldDraft} pageId={opened} />
        </div>
      )}
      <div id="ready" data-n={n} />
    </div>
  );
}

void (async () => {
  let world = (CARDS[q.get("c") ?? "one"] ?? CARDS.one!)();
  if (q.get("json")) {
    const raw = await (await fetch(q.get("json")!)).json() as { schema?: unknown; world?: unknown };
    world = (raw.schema ?? raw.world ?? raw) as WorldDefinition;
  }
  if (q.get("lang")) await i18n.changeLanguage(q.get("lang")!);
  await i18n.loadNamespaces(["editor", "common", "hub"]);
  createRoot(document.getElementById("root")!).render(<Page world={world} />);
})();
