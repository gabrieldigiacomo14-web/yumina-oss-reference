/**
 * The Map: what a card holds and who acts on it, worked out from the card alone.
 *
 * Left, the game when it calls an AI itself (its own code, on Yumina or in another engine), then one
 * box per lorebook, set of variables and memory. Right, one box per AI with what comes in,
 * what it knows and what goes out. Nothing is written per card: lorebooks come from the card's
 * entries, variable boxes from `variableSets`, memories from the engine's `memoriesOf`, the AIs from
 * the canvas's own `placeAis`, what an AI reads from `sees` and what it may change from `writesOf`.
 *
 * Pure: no store, no DOM. The component (card-map.tsx) draws this and measures the lines.
 */
import { CARD_LOREBOOK } from "../lorebook/lore-for.js";
import { memoriesOf, type CardMemory } from "../room/memories.js";
import { CARD_AI, resolveStation } from "../lorebook/station.js";
import { writesOf } from "../state/variable-activation.js";
import { expandVariableRefs } from "../state/variable-sets.js";
import type { WorldDefinition } from "../types/index.js";
import { placeAis, type PlaceAiRow } from "./place-ais.js";

export type Translate = (key: string, opts?: Record<string, unknown>) => string;
export type MapKind = "lore" | "val" | "mem" | "game";
export type MapIcon = "type" | "mic" | "game" | "words" | "speech" | "picture" | "video" | "ai";

export interface MapRow {
  name: string;
  tag?: { text: string; kind?: MapKind };
  /** The canvas object a double click opens. */
  open?: string;
}
export interface MapBox {
  id: string;
  kind: MapKind;
  title: string;
  sub?: string;
  /** Said only when the box is unusual: kept to one scenario, per player, or saved between sessions. */
  label?: string;
  count?: number;
  rows: MapRow[];
  more: number;
  /** A lorebook's rows past the first few, shown when the box is opened out. */
  rest?: MapRow[];
  /** A lorebook: the id it is named by in `sees.lore` ("card" for the card's own). */
  lore?: string;
  /** Rows drawn two to a line (variables). */
  two?: boolean;
  /** Lorebooks drawn together as one box (nine "X Knowledge Base" that switch on alike): each still a place an entry can go. */
  members?: { lore: string; title: string }[];
}
export interface MapKnow {
  box: string; kind: MapKind; label: string; amount?: string;
  /** For variables: the ones meant, by id, so a board can point at each of them. */
  vars?: string[];
  /** For lorebooks drawn together as one box: each of them, by id, so a board can light every one. */
  lore?: string[];
}
export interface MapOut {
  text: string; icon?: MapIcon; kind?: MapKind; box?: string;
  /** For variables: the ones it sets, by id. */
  vars?: string[];
}
export interface MapAi {
  id: string;
  name: string;
  when: string;
  model: { icon: MapIcon; text: string };
  into?: { icon: MapIcon; text: string };
  /** The box that hands it its input: the game, when the game calls it. Drawn like a box it reads. */
  from?: string;
  /** The words a game's code calls it with, ready to copy. */
  call?: string;
  /** Nothing is handed to it. */
  bare?: boolean;
  knows: MapKnow[];
  outs: MapOut[];
  /** A call the card's code makes itself: a name, and nothing the card declares. */
  code?: boolean;
  /** Where that call is written ("brain.tsx:7"), for asking the assistant to move it onto the card. */
  codeAt?: string;
  /** The canvas object a double click opens. */
  open?: string;
  /** An AI whose lorebooks can be chosen: its own (always known) and the others it is given by name. */
  lore?: { own: string; known: string[] };
}
export interface CardMapView { boxes: MapBox[]; ais: MapAi[]; rules: { names: string[]; more: number } | null }

type Entry = { id: string; name?: string; role?: string; worldbookId?: string; alwaysSend?: boolean; keywords?: string[]; enabled?: boolean; conditions?: { variableId?: string; operator?: string; value?: unknown }[] };
type Variable = { id: string; name?: string; setId?: string; worldbookId?: string; persist?: string; perPlayer?: boolean; aiAccess?: string; internal?: boolean; formula?: string };
type Book = { id: string; name: string; host?: string; enabled?: boolean; activation?: { mode?: string }; station?: Record<string, unknown> };
type RawStation = {
  kind?: string; name?: string; model?: string; takes?: string; trigger?: { on?: string };
  sees?: { lore?: string[]; variables?: string[] }; inputs?: { kind: string }[];
  output?: { name: string; to?: { kind: string; variableId?: string } }[];
};

const K = "blueprint.cardMap.";
const LORE_ROWS = 3;
const VAR_ROWS = 4;
const RULE_ROWS = 3;
/** Variables an AI sets, named one by one before the rest fold into "+ N". */
const SETS_SHOWN = 3;

const short = (text: string, n: number) => (text.length > n ? text.slice(0, n - 1).trimEnd() + "…" : text);
const strip = (text: string | undefined) => (text ?? "").replace(/^→\s*/, "");
const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** A JSON answer's fields as words: "{ say, persona_line, … }" is "Say · persona line · …". */
const fieldsSaid = (text: string) => {
  const inner = /^\{\s*(.*?)\s*\}$/.exec(text)?.[1];
  if (!inner) return cap(text);
  return cap(inner.split(/\s*,\s*/).map((f) => (f === "…" ? "…" : f.replace(/_+/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase())).join(" · "));
};

export const loreBoxId = (id: string) => `lore:${id}`;
export const varBoxId = (setId: string) => `val:${setId}`;
export const memBoxId = (id: string) => `mem:${id}`;
/** The game itself: the code that calls AIs by name and holds its own state. One per card at most. */
export const GAME_BOX = "game";
const GAME_ROWS = 4;

/** A memory's name: the card's own when it gave one, otherwise said in the reader's language by kind. */
function memoryName(memory: CardMemory, world: WorldDefinition, books: Book[], t: Translate): string {
  const declared = ((world as { memories?: { id: string; name?: string }[] }).memories ?? []).find((m) => m.id === memory.id)?.name;
  if (declared) return declared;
  const book = (id: string) => books.find((b) => b.id === id);
  const aiName = (id: string) => (book(id)?.station as RawStation | undefined)?.name?.trim() || book(id)?.name || id;
  if (memory.kind === "conversation") return t(`${K}memName.conversation`);
  if (memory.kind === "pool") return memory.where === "card" ? memory.name : t(`${K}memName.pool`, { name: book(memory.where)?.name ?? memory.where });
  const owner = memory.id.slice(memory.id.indexOf(":") + 1);
  return t(`${K}memName.${memory.kind}`, { name: aiName(owner) });
}

export function cardMapOf(world: WorldDefinition, t: Translate): CardMapView {
  const w = world as unknown as { name?: string; entries?: Entry[]; variables?: Variable[]; worldbooks?: Book[]; variableSets?: { id: string; name: string }[]; rules?: { name?: string }[]; reactions?: { name?: string }[] };
  const entries = (w.entries ?? []).filter((e) => e.role !== "greeting" && e.enabled !== false);
  const variables = w.variables ?? [];
  const books = w.worldbooks ?? [];
  const bookOf = (id: string | undefined) => books.find((b) => b.id === id);
  const varName = (id: string) => variables.find((x) => x.id === id)?.name ?? id;
  const sometimes = (book: Book | undefined) => !!book && (book.activation?.mode ?? "always") !== "always";
  const during = (book: Book | undefined) => (sometimes(book) ? t(`${K}scope.onlyDuring`, { name: book!.name }) : undefined);
  /** On a lorebook's own box its name is already the title: "Dungeon · only during Dungeon" said it twice. */
  const duringHere = (book: Book | undefined) => (sometimes(book) ? t(`${K}scope.sometimes`) : undefined);

  // ── what exists ──
  const loreRow = (e: Entry): MapRow => {
    const cond = e.conditions?.find((c) => c.variableId);
    const tag = cond
      ? { text: `${varName(cond.variableId!)} ${cond.operator ? t(`blueprint.operators.${cond.operator}`) : ""} ${cond.value ?? ""}`.replace(/\s+/g, " ").trim(), kind: "val" as MapKind }
      : !e.alwaysSend && e.keywords?.length ? { text: t(`${K}whenMentioned`) } : undefined;
    return { name: e.name || e.id, tag, open: `entry:${e.id}` };
  };
  const loreBox = (id: string, title: string, own: Entry[], label?: string): MapBox => ({
    id: loreBoxId(id), kind: "lore", lore: id, title, label, count: own.length, more: Math.max(0, own.length - LORE_ROWS),
    rows: own.slice(0, LORE_ROWS).map(loreRow), rest: own.slice(LORE_ROWS).map(loreRow),
  });
  const boxes: MapBox[] = [];
  const cardLore = entries.filter((e) => !e.worldbookId);
  if (cardLore.length) boxes.push(loreBox(CARD_LOREBOOK, w.name || t(`${K}thisCard`), cardLore));
  for (const book of books) {
    const own = entries.filter((e) => e.worldbookId === book.id);
    if (own.length && book.enabled !== false) boxes.push(loreBox(book.id, book.name, own, duringHere(book)));
  }
  const hasLore = (id: string) => boxes.some((b) => b.id === loreBoxId(id));

  const varBox = (id: string, title: string, own: Variable[]): MapBox => {
    const place = own.every((x) => x.worldbookId && x.worldbookId === own[0]!.worldbookId) ? bookOf(own[0]!.worldbookId) : undefined;
    const label = own.every((x) => x.persist === "player") ? t(`${K}scope.savedForNext`) : own.every((x) => x.perPlayer) ? t(`${K}scope.perPlayer`) : during(place);
    return {
      id: varBoxId(id), kind: "val", title, label, count: own.length, two: true, more: Math.max(0, own.length - VAR_ROWS),
      rows: own.slice(0, VAR_ROWS).map((x) => ({ name: x.name || x.id, open: `var:${x.id}` })),
    };
  };
  const sets = w.variableSets ?? [];
  const setIds = new Set(sets.map((s) => s.id));
  const boxOfVar = (variable: Variable) => varBoxId(variable.setId && setIds.has(variable.setId) ? variable.setId : "");
  for (const set of sets) {
    const own = variables.filter((x) => x.setId === set.id);
    if (own.length) boxes.push(varBox(set.id, set.name, own));
  }
  const loose = variables.filter((x) => !x.setId || !setIds.has(x.setId));
  if (loose.length) boxes.push(varBox("", t(`${K}variables`), loose));
  const varBoxes = boxes.filter((b) => b.kind === "val");
  const varsIn = (boxId: string) => variables.filter((x) => boxOfVar(x) === boxId);

  const memories = memoriesOf(world).map((memory) => ({ ...memory, name: memoryName(memory, world, books, t) }));
  for (const memory of memories) {
    boxes.push({
      id: memBoxId(memory.id), kind: "mem", title: memory.name, sub: memory.note || t(`${K}keeps.${memory.kind}`),
      label: memory.where === "card" ? undefined : during(bookOf(memory.where)), rows: [], more: 0,
    });
  }

  // ── who acts ──
  const seen = new Set<string>();
  const rows: { row: PlaceAiRow; place?: string }[] = [];
  const take = (found: PlaceAiRow[], place?: string) => {
    for (const row of found) {
      if (row.away || row.off || seen.has(row.key) || (place !== undefined && row.key === "narrator")) continue;
      seen.add(row.key);
      rows.push({ row, place });
    }
  };
  take(placeAis(world, undefined, t).rows);
  for (const book of books) if (book.host === undefined && book.enabled !== false) take(placeAis(world, book.id, t).rows, book.id);

  // What reaches the prompt, as the prompt builder decides it: internal variables and aiAccess "none" never do.
  const exposed = (x: Variable) => !x.internal && (x.aiAccess ?? "write") !== "none";
  const allVars = (): MapKnow[] => varBoxes.flatMap((b) => {
    const own = varsIn(b.id);
    const seen = own.filter(exposed);
    if (!seen.length) return [];
    return [{ box: b.id, kind: "val" as MapKind, label: b.title, amount: seen.length === own.length ? t(`${K}amount.allN`, { n: own.length }) : t(`${K}amount.nOf`, { n: seen.length, total: own.length }), vars: seen.map((x) => x.id) }];
  });
  const someVars = (ids: string[]): MapKnow[] => varBoxes.flatMap((b) => {
    const own = varsIn(b.id);
    const got = own.filter((x) => ids.includes(x.id));
    if (!got.length) return [];
    const vars = got.map((x) => x.id);
    if (got.length === 1) return [{ box: b.id, kind: "val" as MapKind, label: got[0]!.name || got[0]!.id, vars }];
    return [{ box: b.id, kind: "val" as MapKind, label: b.title, amount: got.length === own.length ? t(`${K}amount.allN`, { n: own.length }) : t(`${K}amount.nOf`, { n: got.length, total: own.length }), vars }];
  });
  const lore = (id: string, amount: "all" | "alwaysSent" | "whileOn"): MapKnow[] =>
    hasLore(id) ? [{ box: loreBoxId(id), kind: "lore", label: boxes.find((b) => b.id === loreBoxId(id))!.title, ...(amount === "all" ? {} : { amount: t(`${K}amount.${amount}`) }) }] : [];
  const remembers = (aiId: string): MapKnow[] => memories.filter((m) => m.readers.includes(aiId)).map((m) => ({ box: memBoxId(m.id), kind: "mem", label: m.name }));
  const keeps = (aiId: string): MapOut[] => memories.filter((m) => m.writers.includes(aiId)).map((m) => ({ text: t(`${K}gives.keptIn`, { name: m.name }), kind: "mem", box: memBoxId(m.id) }));
  // What an answer may change, as the engine allows it: never an internal variable or a formula.
  const writable = variables.filter((x) => !x.internal && !x.formula && (x.aiAccess ?? "write") === "write");
  const setsSome = (list: Variable[]): MapOut[] => {
    const head: MapOut[] = list.slice(0, SETS_SHOWN).map((x) => ({ text: t(`${K}gives.sets`, { name: x.name || x.id }), kind: "val", box: boxOfVar(x), vars: [x.id] }));
    const rest = list.slice(SETS_SHOWN);
    return rest.length ? [...head, { text: `+ ${rest.length}`, kind: "val", box: boxOfVar(rest[0]!), vars: rest.map((x) => x.id) }] : head;
  };
  /** What an answering AI changes: the list it names, or every box holding a variable an AI may write. */
  const changes = (aiId: string | null): MapOut[] => {
    const named = writesOf(world, aiId);
    if (named) return setsSome(writable.filter((x) => named.has(x.id)));
    return varBoxes.filter((b) => varsIn(b.id).some((x) => writable.includes(x)))
      .map((b) => ({ text: varBoxes.length > 1 ? t(`${K}gives.sets`, { name: b.title }) : t(`${K}gives.setsVariables`), kind: "val" as MapKind, box: b.id, vars: varsIn(b.id).filter((x) => writable.includes(x)).map((x) => x.id) }));
  };

  const playerModel = { icon: "words" as MapIcon, text: t(`${K}model.player`) };
  const playerLine = { icon: "type" as MapIcon, text: t(`${K}into.line`) };
  const reply: MapOut = { text: t(`${K}gives.reply`), icon: "words" };
  const calledWhen = t(`${K}when.called`);

  /** What the game hands the AIs it calls, as each AI's own `takes` says it. */
  const passed: string[] = [];
  const ais: MapAi[] = rows.map(({ row, place }) => {
    if (row.key === "narrator") {
      const places = books.filter((b) => b.host === undefined && b.enabled !== false && !b.station);
      return {
        id: CARD_AI, name: row.name, when: row.job, model: playerModel, into: playerLine,
        knows: [...lore(CARD_LOREBOOK, "all"), ...places.flatMap((b) => lore(b.id, sometimes(b) ? "whileOn" : "all")), ...allVars(), ...remembers(CARD_AI)],
        outs: [reply, ...changes(null), ...keeps(CARD_AI)],
      };
    }
    if (row.type === "platform") {
      const kind = row.key.replace("platform:", "");
      const icon: MapIcon = kind === "tts" ? "speech" : kind === "voice-input" ? "mic" : kind === "film-camera" ? "video" : kind === "illustrate" ? "picture" : "words";
      const modelKey = kind === "tts" ? "speech" : kind === "voice-input" ? "listening" : kind === "film-camera" ? "video" : kind === "illustrate" ? "picture" : "textBuiltIn";
      const handed = cap(short(row.receives ?? "", 60));
      return {
        id: row.key, name: row.name, when: row.job, model: { icon, text: t(`${K}model.${modelKey}`) },
        ...(handed ? { into: { icon: kind === "voice-input" ? "mic" as MapIcon : "ai" as MapIcon, text: handed } } : {}),
        knows: [], outs: [{ text: cap(strip(row.returns)) || t(`${K}gives.reply`), icon: kind === "voice-input" || kind === "film-director" ? "words" : icon }],
      };
    }
    if (row.type === "game") {
      if (row.game?.gets) passed.push(row.game.gets);
      return {
        id: row.key, name: row.name, when: calledWhen, model: playerModel, from: GAME_BOX,
        into: { icon: "game", text: short(row.game?.gets ?? t(`${K}into.game`), 64) },
        knows: row.game?.book ? lore(row.game.book, "all") : [], outs: [{ text: short(row.game?.returns ?? t(`${K}gives.reply`), 54), kind: "game", box: GAME_BOX }],
      };
    }
    if (row.key.startsWith("voice:")) {
      return {
        id: row.key, name: row.name, when: t(`${K}when.wholeCall`), model: { icon: "speech", text: t(`${K}model.voiceLive`) }, into: { icon: "mic", text: t(`${K}into.voice`) },
        knows: place ? lore(place, "all") : lore(CARD_LOREBOOK, "all"), outs: [{ text: t(`${K}gives.speaksLive`), icon: "speech" }],
      };
    }
    const book = bookOf(row.bookId);
    if (row.type === "script" || !book) {
      // A call the code makes itself. What the code says about it (its first instruction, what it is
      // sent, the answer's shape) is shown; nothing on the card declares it.
      // It knows what it is handed, and the entries it picks by tag when it picks any: those are a
      // lorebook on the board, so they are a line to it like any AI's.
      const handed = cap(short(row.handed ?? row.receives ?? "", 70));
      const back = short(fieldsSaid(strip(row.returns)), 54);
      const reads = row.readsLore && hasLore(row.readsLore.book) ? row.readsLore : undefined;
      return {
        id: row.key, name: row.name, when: row.code?.purpose ? short(row.job, 90) : "", model: playerModel, code: true, from: GAME_BOX,
        ...(row.code ? { codeAt: `${row.code.file}:${row.code.line}` } : {}),
        into: { icon: "game" as MapIcon, text: handed || t(`${K}into.game`) },
        knows: reads ? [{ box: loreBoxId(reads.book), kind: "lore" as MapKind, label: boxes.find((b) => b.id === loreBoxId(reads.book))!.title, amount: reads.count >= reads.total ? t(`${K}amount.allN`, { n: reads.count }) : t(`${K}amount.nOf`, { n: reads.count, total: reads.total }) }] : [],
        outs: [back ? { text: t(`${K}gives.fields`, { fields: back.charAt(0).toLowerCase() + back.slice(1) }), kind: "game" as MapKind, box: GAME_BOX } : { text: t(`${K}gives.reply`), icon: "words" as MapIcon }],
      };
    }

    const raw = (book.station ?? {}) as RawStation;
    const station = resolveStation(book as never);
    const model = raw.model ? { icon: "words" as MapIcon, text: t(`${K}model.textNamed`, { model: short(raw.model.split("/").pop()!, 22) }) } : playerModel;
    const open = `module:${book.id}`;
    if (station?.kind === "narrator") {
      return {
        id: book.id, name: row.name, when: row.job, model, into: playerLine, open,
        knows: [...lore(CARD_LOREBOOK, "all"), ...lore(book.id, "all"), ...allVars(), ...remembers(book.id)],
        outs: [reply, ...changes(book.id), ...keeps(book.id)],
      };
    }
    const called = raw.kind === "custom" || raw.trigger?.on === "ui" || raw.trigger?.on === "quiet";
    const chosen = Array.isArray(raw.sees?.lore) ? raw.sees!.lore!.filter((id) => id !== book.id).flatMap((id) => lore(id, id === CARD_LOREBOOK ? "alwaysSent" : "all")) : null;
    const knowsLore = [...(chosen ?? (called ? lore(CARD_LOREBOOK, "alwaysSent") : [])), ...lore(book.id, "all")];
    // A background AI woken by the turn sees the values of the variables it names, as a called AI does
    // (server worker-station.ts, workerSeenValues), besides what its inputs carry.
    const seenVars = expandVariableRefs(world, raw.sees?.variables);
    const knowsVars = raw.trigger?.on === "quiet" ? allVars() : called ? someVars(seenVars) : raw.inputs?.some((i) => i.kind === "variables") ? allVars() : someVars(seenVars);
    const named = writesOf(world, book.id);
    const fields = raw.output ?? [];
    // What its answer changes, as the engine routes it (routeFields): each variable a field goes to,
    // narrowed only by the list it names (mayChange).
    const toVar = fields.filter((f) => f.to?.kind === "variable" && f.to.variableId && (!named || named.has(f.to.variableId)));
    const setVars = setsSome(toVar.map((f) => variables.find((x) => x.id === f.to!.variableId)).filter((x): x is Variable => !!x));
    const plain = fields.filter((f) => f.to?.kind !== "variable").map((f) => f.name);
    // Woken by the turn it still writes notes other AIs read ("name: value" lines when it answers in
    // fields), and each field routed to a variable changes it (server worker-station.ts, applyWorkerFields).
    const outs: MapOut[] = called
      ? [{ text: plain.length ? short(plain.join(", "), 40) : t(`${K}gives.reply`), kind: "game", box: GAME_BOX }, ...setVars, ...keeps(book.id)]
      : [{ text: t(`${K}gives.notes`), icon: "words" }, ...setVars, ...keeps(book.id)];
    const when = row.type === "ui" ? calledWhen : row.short || row.when || row.job;
    const handed = called && !!raw.takes;
    if (handed) passed.push(raw.takes!);
    return {
      id: book.id, name: row.name, when, model, open,
      ...(called ? { from: GAME_BOX, call: `callAi("${book.name}")` } : {}),
      // What it is given by name, or what its kind of AI has when it names nothing (the engine's `chosenLore`).
      lore: { own: book.id, known: Array.isArray(raw.sees?.lore) ? raw.sees!.lore!.filter((id) => id !== book.id) : called ? [CARD_LOREBOOK] : [] },
      ...(handed ? { into: { icon: "game" as MapIcon, text: short(raw.takes!, 70) } } : { bare: true }),
      knows: [...knowsLore, ...knowsVars, ...remembers(book.id)], outs,
    };
  });

  foldLookAlikeLorebooks(boxes, ais, books, t);

  // A memory nobody reads or writes is not on the card: the conversation of a game with no chat.
  const used = boxes.filter((b) => b.kind !== "mem" || ais.some((ai) => usesBox(ai, b.id)));
  // The game, first: where the calls come from. Its rows are what it hands over, said once each.
  if (ais.some((ai) => ai.from === GAME_BOX)) {
    const things = [...new Set(passed.flatMap((p) => p.split(/[,，、;；]/)).map((p) => p.trim()).filter(Boolean))];
    used.unshift({
      // How it asks: by an AI's name on the card, in its own code, or both.
      id: GAME_BOX, kind: "game", title: t(`${K}game.title`), two: true,
      sub: t(`${K}game.${ais.some((ai) => ai.code) ? (ais.some((ai) => ai.call) ? "subBoth" : "subCode") : "sub"}`),
      rows: things.slice(0, GAME_ROWS).map((name) => ({ name })), more: Math.max(0, things.length - GAME_ROWS),
    });
  }
  const ruleNames = [...(w.rules ?? []), ...(w.reactions ?? [])].map((r) => r.name || t(`${K}aRule`));
  return { boxes: used, ais, rules: ruleNames.length ? { names: ruleNames.slice(0, RULE_ROWS), more: Math.max(0, ruleNames.length - RULE_ROWS) } : null };
}

// ── lorebooks that look alike ──

/** Fewer than this many alike stay one box each: three boxes read fine, nine "X Knowledge Base" did not. */
const FOLD_AT = 4;
/** A lorebook this small is a note about one thing (one member, one place): many of them are a list, not boxes. */
const FOLD_ENTRIES = 3;
const GROUP_ROWS = 10;

/** The words every name shares at its end ("Knowledge Base"), or at its start, if they make a name. */
function sharedWords(names: string[]): { words: string; at: "end" | "start" } | null {
  const split = names.map((n) => n.trim().split(/\s+/));
  const shared = (pick: (ws: string[], i: number) => string | undefined) => {
    const out: string[] = [];
    for (let i = 0; ; i++) {
      const w = pick(split[0]!, i);
      if (w === undefined || split.some((ws) => pick(ws, i) !== w || ws.length <= i + 1)) break;
      out.push(w);
    }
    return out;
  };
  const end = shared((ws, i) => ws[ws.length - 1 - i]).reverse().join(" ");
  if (end.length >= 3) return { words: end, at: "end" };
  const start = shared((ws, i) => ws[i]).join(" ");
  return start.length >= 3 ? { words: start, at: "start" } : null;
}

/**
 * Lorebooks that only switch on now and then, hold a note or two each and are read by the same AIs
 * the same way (AHOF's nine member files) become one box listing them, and an AI that knows them says
 * so once. A lorebook an AI lives in, or one an AI is given by name, keeps its own box: its lines matter.
 */
function foldLookAlikeLorebooks(boxes: MapBox[], ais: MapAi[], books: Book[], t: Translate): void {
  const own = new Set(ais.flatMap((ai) => (ai.lore ? [ai.lore.own] : [])));
  const named = new Set(ais.flatMap((ai) => ai.lore?.known ?? []));
  const readers = (box: MapBox) => ais.flatMap((ai) => ai.knows.filter((k) => k.box === box.id).map((k) => `${ai.id}=${k.amount ?? ""}`)).sort().join("|");
  const groups = new Map<string, MapBox[]>();
  for (const box of boxes) {
    if (box.kind !== "lore" || !box.lore || box.lore === CARD_LOREBOOK || own.has(box.lore) || named.has(box.lore)) continue;
    const book = books.find((b) => b.id === box.lore);
    if (!book || book.station || (book.activation?.mode ?? "always") === "always" || (box.count ?? 0) > FOLD_ENTRIES) continue;
    const key = readers(box);
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), box]);
  }
  let n = 0;
  for (const members of groups.values()) {
    if (members.length < FOLD_AT) continue;
    const id = `lore-group:${n++}`;
    const shared = sharedWords(members.map((m) => m.title));
    const rowName = (title: string) => {
      if (!shared) return title;
      const cut = shared.at === "end" ? title.slice(0, title.length - shared.words.length) : title.slice(shared.words.length);
      return cut.trim() || title;
    };
    const rows: MapRow[] = members.map((m) => ({ name: rowName(m.title), open: `module:${m.lore}` }));
    const title = shared?.words ?? t(`${K}group.title`);
    const group: MapBox = {
      id, kind: "lore", title, label: t(`${K}group.label`, { n: members.length }), count: members.reduce((sum, m) => sum + (m.count ?? 0), 0),
      two: true, rows: rows.slice(0, GROUP_ROWS), more: Math.max(0, rows.length - GROUP_ROWS),
      members: members.map((m) => ({ lore: m.lore!, title: m.title })),
    };
    const at = boxes.indexOf(members[0]!);
    const gone = new Set(members.map((m) => m.id));
    boxes.splice(at, 0, group);
    for (let i = boxes.length - 1; i >= 0; i--) if (gone.has(boxes[i]!.id)) boxes.splice(i, 1);
    // Each AI that knew them: one chip where the first one stood.
    for (const ai of ais) {
      const first = ai.knows.findIndex((k) => gone.has(k.box));
      if (first < 0) continue;
      const was = ai.knows[first]!;
      ai.knows = ai.knows.filter((k, i) => i === first || !gone.has(k.box));
      ai.knows[first] = { box: id, kind: "lore", label: title, lore: members.map((m) => m.lore!), amount: was.amount ? t(`${K}group.amount`, { n: members.length, how: was.amount }) : t(`${K}group.count`, { n: members.length }) };
    }
  }
}

// ── what a pick lights up ──

export const readsOf = (ai: MapAi): string[] => [...new Set([...(ai.from ? [ai.from] : []), ...ai.knows.map((k) => k.box)])];
export const writesTo = (ai: MapAi): string[] => [...new Set(ai.outs.flatMap((o) => (o.box ? [o.box] : [])))];
export const usesBox = (ai: MapAi, box: string): boolean => readsOf(ai).includes(box) || writesTo(ai).includes(box);

/**
 * Each AI its own colour while a glance can still tell them apart: the first six on a card, and one
 * neutral for any past that. Six is about how many categories a picture can keep apart by colour
 * alone (Moody, "The Physics of Notations", 2009: graphic economy).
 *
 * The first four are the ones cards with up to four AIs already wear. The two added sit in the widest
 * gaps left on the hue circle by those four and by the block heads a pill stands on (lore purple,
 * variables blue, memory green, behaviors orange): a green-teal between memory's green and the cyan,
 * and a red between the pink and the orange. All six are the same light pastel, so none shouts and
 * each reads on the dark glass at a pill's size.
 */
export const AI_COLOURS = ["#f9a8d4", "#fcd34d", "#67e8f9", "#fdba74", "#6ee7b7", "#fca5a5"] as const;
export const NEUTRAL_AI = "#cbd5e1";
export function aiColours(ais: MapAi[]): Map<string, string> {
  return new Map(ais.map((ai, i) => [ai.id, AI_COLOURS[i] ?? NEUTRAL_AI]));
}

export const MAX_TAGS = 3;
/** The AIs named on a box: three at most, the picked one always among them, the rest as a count. */
export function tagsOf(view: CardMapView, box: string, pickedAi?: string): { shown: MapAi[]; rest: number } {
  // On the game, only AIs with a name of their own: a call the code makes itself is named by where it
  // is written ("Interface code · index.tsx:4337"), and three of those crowded the game's own line out.
  const users = view.ais.filter((ai) => usesBox(ai, box) && !(box === GAME_BOX && ai.code));
  let shown = users.slice(0, MAX_TAGS);
  const picked = users.find((ai) => ai.id === pickedAi);
  if (picked && !shown.includes(picked)) shown = [...shown.slice(0, MAX_TAGS - 1), picked];
  return { shown, rest: users.length - shown.length };
}

/** What was picked comes first: a picked AI, or the AIs that use a picked box. The rest keep the card's order. */
export function orderAis(view: CardMapView, pick: { ai?: string; box?: string }): MapAi[] {
  if (pick.ai) { const picked = view.ais.find((ai) => ai.id === pick.ai); return picked ? [picked, ...view.ais.filter((ai) => ai !== picked)] : view.ais; }
  if (pick.box) return [...view.ais.filter((ai) => usesBox(ai, pick.box!)), ...view.ais.filter((ai) => !usesBox(ai, pick.box!))];
  return view.ais;
}
