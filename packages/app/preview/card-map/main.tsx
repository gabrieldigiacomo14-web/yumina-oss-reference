/**
 * Preview page for the Studio's Map: the real component (features/studio/card-map) on sample cards,
 * with no account and no editor around it.
 *
 * ?c=one|three|cellar   &ai=<AI id>   &box=<box id>   (the last two pick something on load, for screenshots)
 * &bare hides the card picker; &lang=zh shows another language.
 */
import { useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "../preview.css";
import i18n from "@/lib/i18n";
import { migrateWorldDefinition, type WorldDefinition } from "@yumina/engine";
import { CardMap, type CardMapEdit, type CardMapPick } from "@/features/studio/card-map/card-map";
import { driving, scam, tavern, tavernCellar } from "../../../engine/src/card-map/__tests__/samples";

const CARDS: [string, string, () => WorldDefinition][] = [
  ["one", "Roleplay, one AI", () => tavern(false)],
  ["three", "Roleplay, three AIs", () => tavern(true)],
  ["cellar", "With a scenario of its own", tavernCellar],
  ["driving", "A game with one character", driving],
  ["scam", "A game with several characters", scam],
];
const q = new URLSearchParams(location.search);

function Page() {
  const [card, setCard] = useState(q.get("c") ?? "one");
  const first = useMemo(() => migrateWorldDefinition((CARDS.find(([k]) => k === card) ?? CARDS[0]!)[2]() as never) as WorldDefinition, [card]);
  // The page keeps its own copy of the card, so the Map's changes can be tried here with no editor.
  const [changed, setChanged] = useState<{ card: string; world: WorldDefinition } | null>(null);
  const world = changed?.card === card ? changed.world : first;
  type Loose = { entries: { id: string; worldbookId?: string }[]; worldbooks: { id: string; station?: { sees?: Record<string, unknown> } }[] };
  const change = (fn: (w: Loose) => Loose) => setChanged({ card, world: fn(world as unknown as Loose) as unknown as WorldDefinition });
  const bookOf = (lore: string) => (lore === "card" ? undefined : lore);
  const edit: CardMapEdit = {
    shareLore: (aiId, known) => change((w) => ({ ...w, worldbooks: w.worldbooks.map((b) => (b.id === aiId && b.station ? { ...b, station: { ...b.station, sees: { ...b.station.sees, lore: known } } } : b)) })),
    copyEntry: (id, to) => change((w) => ({ ...w, entries: w.entries.flatMap((e) => (e.id === id ? [e, { ...e, id: `${e.id}-copy-${w.entries.length}`, worldbookId: bookOf(to) }] : [e])) })),
    moveOntoCard: (calls) => console.info("ask the assistant to move:", calls.join(", ")),
    moveEntry: (id, to) => change((w) => ({ ...w, entries: w.entries.map((e) => (e.id === id ? { ...e, worldbookId: bookOf(to) } : e)) })),
  };
  const pick: CardMapPick = q.get("ai") ? { ai: q.get("ai")! } : q.get("box") ? { box: q.get("box")! } : null;
  return (
    <div className="dark flex h-screen flex-col bg-[#0d0e12] text-foreground">
      {!q.has("bare") && (
        <div className="flex shrink-0 flex-wrap gap-2 border-b border-white/[0.07] bg-[#0b0c12] px-4 py-2.5">
          {CARDS.map(([k, label]) => (
            <button key={k} type="button" onClick={() => { history.replaceState(null, "", `?c=${k}`); setCard(k); }}
              className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold ${card === k ? "border-white/25 bg-white/10 text-white" : "border-white/10 text-white/55"}`}>{label}</button>
          ))}
        </div>
      )}
      <div className="relative min-h-0 flex-1">
        <CardMap key={card} world={world} initialPick={card === (q.get("c") ?? "one") ? pick : null} edit={edit} onOpen={(id) => console.info("open on canvas:", id)} />
      </div>
      <div id="ready" />
    </div>
  );
}

void (async () => {
  // ?json=local/x.json draws a card file kept beside this page (preview/card-map/local/ is ignored by
  // git: a real creator's card is looked at here and never committed).
  if (q.get("json")) {
    const raw = await (await fetch(q.get("json")!)).json() as { schema?: unknown; world?: unknown };
    const card = (raw.schema ?? raw.world ?? raw) as WorldDefinition;
    CARDS.push(["json", "From a file", () => card]);
    history.replaceState(null, "", `?${new URLSearchParams({ ...Object.fromEntries(q), c: "json" })}`);
    q.set("c", "json");
  }
  if (q.get("lang")) await i18n.changeLanguage(q.get("lang")!);
  await i18n.loadNamespaces(["editor", "common"]);
  createRoot(document.getElementById("root")!).render(<Page />);
})();
