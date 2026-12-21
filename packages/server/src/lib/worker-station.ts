import { stationSampling } from "./station-sampling.js";
import { and, desc, eq, gte, lte, ne, or, sql } from "drizzle-orm";
import {
  aiCallRetries,
  extractJson,
  GameStateManager,
  mayChange,
  ReactionEvaluator,
  routeFields,
  runReactionChain,
  validateFields,
  workerFieldsText,
  workerSeenValues,
  writesOf,
  type AiOutputField,
  type GameEvent,
  buildWorkerPrompt,
  computeActiveWorldbookIds,
  MAX_WORKER_TOKENS,
  MODULE_TRANSCRIPT_MAX,
  resolveInputs,
  resolveStation,
  workerCauseText,
  workerPersona,
  workerLore,
  type GameState,
  type WorkerCause,
  type WorldDefinition,
  type Worldbook,
} from "@yumina/engine";
// Which workers a turn wakes and what each is asked live in the engine (room/workers.ts), so a
// game that embeds it runs the same ones. Here: the slot in the session, the rows, the model call.
export { dueWorkers, type WorkerCause } from "@yumina/engine";
import { db } from "../db/index.js";
import { messages, playSessions } from "../db/schema.js";
import type { ChatMessage } from "./llm/types.js";
import { applyModelRedirect } from "./llm/model-redirects.js";
import { generateStorySummaryText } from "./session-compaction.js";
import { worldAiModel } from "./role-model.js";
import { buildSummaryLanguageInstruction, normalizeSessionSummaryLanguage } from "./summary-language.js";
import { normalizeGameState } from "./game-state.js";
import { appendPendingContext } from "./pending-context.js";
import { withSessionRowLock } from "./session-lock.js";
import {
  buildInputBlocksFor,
  type FoldableRow,
  type RunMemories,
  type RunRecord,
  type WorkerOutput,
} from "./run-scopes.js";

/**
 * Worker stations — the AIs on a card that never speak to the player.
 *
 * A dungeon finishes; a chronicler reads what happened and writes three lines
 * for the next dungeon's narrator to open with. That chronicler is a module
 * like any other — its entries are its character, its inputs are what it may
 * look at — except that its turn is triggered by the game rather than by a
 * player, and its answer becomes context instead of a reply.
 *
 * Everything here is fire-and-forget and degrades to silence. A worker that
 * fails leaves a failed record, the consumer's block is simply absent, and the
 * player's turn never waited on any of it.
 */

const causeText = workerCauseText;

/** Append a pending record and hand back its identity, so a late result can
 *  find its own slot even after other workers have written theirs. */
export async function reserveSlot(
  sessionId: string,
  bookId: string,
  cause: WorkerCause,
  expectedGeneration: string | undefined,
  database: Pick<typeof db, "transaction"> = db,
): Promise<WorkerOutput | null> {
  return database.transaction(async (tx) => {
    const locked = await tx.execute(
      sql`SELECT run_memories FROM play_sessions WHERE id = ${sessionId} FOR UPDATE`,
    );
    if (locked.rows.length === 0) return null;
    const current = ((locked.rows[0] as { run_memories: RunMemories | null }).run_memories ?? {}) as RunMemories;
    // Loading the worker's context may have overlapped a rewind. Check under
    // the write lock so an old job cannot create a fresh slot after the reset.
    if (current.generation !== expectedGeneration) return null;
    const workers = current.workers ?? [];
    const index = workers.filter((o) => o.bookId === bookId).length + 1;
    const slot: WorkerOutput = {
      bookId,
      index,
      at: new Date().toISOString(),
      status: "pending",
      cause: causeText(cause),
      generation: expectedGeneration,
    };
    await tx
      .update(playSessions)
      .set({ runMemories: { ...current, workers: [...workers, slot] } as unknown as Record<string, unknown> })
      .where(eq(playSessions.id, sessionId));
    return slot;
  });
}

export async function finishSlot(
  sessionId: string,
  slot: WorkerOutput,
  text: string | null,
  database: Pick<typeof db, "transaction"> = db,
): Promise<void> {
  await database.transaction(async (tx) => {
    const locked = await tx.execute(
      sql`SELECT run_memories FROM play_sessions WHERE id = ${sessionId} FOR UPDATE`,
    );
    if (locked.rows.length === 0) return;
    const current = ((locked.rows[0] as { run_memories: RunMemories | null }).run_memories ?? {}) as RunMemories;
    if (current.generation !== slot.generation) return;
    const workers = current.workers ?? [];
    const idx = workers.findIndex((o) => o.bookId === slot.bookId && o.index === slot.index && o.at === slot.at && o.generation === slot.generation);
    // Gone means the session was reverted past this worker's run while it was
    // thinking. Its answer describes a future that no longer happened.
    if (idx === -1) return;
    const next = [...workers];
    next[idx] = text
      ? { ...next[idx]!, status: "ready", text }
      : { ...next[idx]!, status: "failed" };
    await tx
      .update(playSessions)
      .set({ runMemories: { ...current, workers: next } as unknown as Record<string, unknown> })
      .where(eq(playSessions.id, sessionId));
  });
}

/** Only the rows a transcript input actually reaches — a worker that reads no
 *  transcript costs no query at all. */
export async function loadRowsForInputs(
  sessionId: string,
  book: Worldbook,
  books: Worldbook[] | undefined,
  memories: RunMemories | null,
  database: Pick<typeof db, "select"> = db,
  cutoffAt: string = new Date().toISOString(),
): Promise<FoldableRow[]> {
  const limits = new Map<string, number>();
  for (const input of resolveInputs(book, books)) {
    if (input.kind !== "transcript") continue;
    // Several wires can read one source as different kinds of context. Load
    // its largest requested tail once; each block applies its own limit.
    const limit = Math.min(MODULE_TRANSCRIPT_MAX, input.limit);
    if (!Number.isInteger(limit) || limit < 1) continue;
    limits.set(input.from, Math.max(limits.get(input.from) ?? 0, limit));
  }
  const cutoff = Date.parse(cutoffAt);
  if (!Number.isFinite(cutoff)) return [];
  const batches = await Promise.all([...limits].map(async ([sourceId, limit]) => {
    // The card itself: the conversation's tail, up to the moment it was
    // asked. Failed replies never happened, as in the player's own history.
    if (sourceId === "core") {
      return database
        .select({ id: messages.id, role: messages.role, content: messages.content, createdAt: messages.createdAt })
        .from(messages)
        .where(and(
          eq(messages.sessionId, sessionId),
          lte(messages.createdAt, new Date(cutoff)),
          ne(messages.status, "failed"),
          or(eq(messages.role, "user"), eq(messages.role, "assistant")),
        ))
        .orderBy(desc(messages.createdAt), desc(messages.id))
        .limit(limit);
    }
    const open = memories?.open?.[sourceId];
    const spans = [
      ...(memories?.closed ?? []).filter((r) => r.bookId === sourceId)
        .map((r) => [Date.parse(r.fromAt), Date.parse(r.toAt)] as const),
      ...(open ? [[Date.parse(open.fromAt), cutoff] as const] : []),
    ].map(([from, to]) => [from, Math.min(to, cutoff)] as const)
      .filter(([from, to]) => Number.isFinite(from) && Number.isFinite(to) && from <= to);
    if (spans.length === 0) return [];

    // Filter to this source BEFORE limiting. A global session tail either
    // returns the first attempt forever or lets another module crowd out the
    // source this worker was actually wired to read.
    return database
      .select({ id: messages.id, role: messages.role, content: messages.content, createdAt: messages.createdAt })
      .from(messages)
      .where(and(eq(messages.sessionId, sessionId), or(...spans.map(([from, to]) =>
        and(gte(messages.createdAt, new Date(from)), lte(messages.createdAt, new Date(to))),
      ))))
      .orderBy(desc(messages.createdAt), desc(messages.id))
      .limit(limit);
  }));
  // Overlapping modules can own the same message. Keep it once, in transcript
  // order, so the downstream per-source span filter sees an ordinary history.
  const rows = [...new Map(batches.flat().map((row) => [row.id, row])).values()];
  rows.sort((a, b) => (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0) || a.id.localeCompare(b.id));
  return rows;
}

export async function runWorkerNow(args: {
  sessionId: string;
  userId: string;
  worldName: string | null | undefined;
  worldDef: WorldDefinition;
  book: Worldbook;
  state: GameState;
  cause: WorkerCause;
  expectedGeneration: string | undefined;
}): Promise<void> {
  const station = resolveStation(args.book);
  if (station?.kind !== "worker") return;
  const task = (station.task ?? "").trim();
  // A worker with no task has nothing to be. Silence beats a generic summary
  // the creator never asked for.
  if (!task) return;

  const [session] = await db
    .select({
      summaryModel: playSessions.summaryModel,
      summaryLanguage: playSessions.summaryLanguage,
      runMemories: playSessions.runMemories,
    })
    .from(playSessions)
    .where(eq(playSessions.id, args.sessionId))
    .limit(1);
  if (!session) return;

  const memories = (session.runMemories as RunMemories | null) ?? null;
  if (memories?.generation !== args.expectedGeneration) return;
  const books = args.worldDef.worldbooks;
  const slot = await reserveSlot(args.sessionId, args.book.id, args.cause, args.expectedGeneration);
  if (!slot) return;

  try {
    const rows = await loadRowsForInputs(args.sessionId, args.book, books, memories, db, slot.at);

    const context = buildInputBlocksFor(args.book, {
      worldbooks: books,
      activeBookIds: computeActiveWorldbookIds(books, args.state),
      memories,
      alreadyInHistory: new Set<RunRecord>(),
      rows,
      variables: args.worldDef.variables,
      state: args.state,
    })
      .map((b) => b.content)
      .join("\n\n");
    const material = context;

    const persona = workerPersona(args.worldDef, args.book.id);
    const lore = workerLore(args.worldDef, args.state, args.book.id);

    const model = applyModelRedirect(
      await worldAiModel(args.userId, station.model, session.summaryModel),
    );
    const language = normalizeSessionSummaryLanguage(session.summaryLanguage);

    // Once the slot exists it MUST be resolved. A worker that throws — a model
    // that returns nothing, a provider that refuses — used to leave its record
    // pending forever, which reads downstream as "still writing" and gives the
    // creator nothing to act on. Failed is a worse answer than a briefing and a
    // far better one than a spinner.
    const fields = station.output ?? [];
    const prompt = buildWorkerPrompt({
      worldName: args.worldName,
      book: args.book,
      persona,
      lore,
      task,
      context: material,
      languageInstruction: buildSummaryLanguageInstruction(language, { keepEnglishHeadings: false }),
      values: workerSeenValues(args.worldDef, args.state, station.sees?.variables),
      fields,
    });
    const ask = (messages: ChatMessage[]) => generateStorySummaryText({
      userId: args.userId,
      sessionId: args.sessionId,
      model,
      prompt: messages,
      endpoint: "module-worker",
      ...stationSampling(station, MAX_WORKER_TOKENS),
    });
    if (!fields.length) {
      await finishSlot(args.sessionId, slot, await ask(prompt));
      return;
    }

    // An answer with fields: checked, asked once more on a bad one (like a called AI), then each
    // field goes where the creator routed it. Without this the fields were dropped and the
    // variables never moved.
    let values: Record<string, unknown> | null = null;
    let tryPrompt = prompt;
    for (let attempt = 0; attempt <= aiCallRetries(station.onError) && !values; attempt++) {
      const raw = await ask(tryPrompt);
      if (!raw.trim()) continue;
      const checked = validateFields(fields, extractJson(raw));
      if (checked.ok) values = checked.fields;
      else tryPrompt = [...prompt, { role: "assistant", content: raw.slice(0, 2000) }, { role: "user", content: `That answer was not usable (${checked.reason}). Reply again with ONLY the JSON object, exactly the fields asked.` }];
    }
    if (!values) {
      const lines = (station.onError?.fallback ?? []).map((l) => l.trim()).filter(Boolean);
      await finishSlot(args.sessionId, slot, lines.length ? lines[Math.floor(Math.random() * lines.length)]! : null);
      return;
    }
    await applyWorkerFields({ ...args, fields, values });
    await finishSlot(args.sessionId, slot, workerFieldsText(fields, values));
  } catch (err) {
    console.error(
      `[Worker] ${args.sessionId} ${args.book.id}#${slot.index} generation failed:`,
      err instanceof Error ? err.message : err,
    );
    await finishSlot(args.sessionId, slot, null);
  }
}

const workerReactions = new ReactionEvaluator();

/**
 * Writes a worker's routed fields into the session, as a called AI's are (lib/ai-call.ts):
 * written as routed, narrowed only by the variables it names (`station.writes`), then the
 * behaviors that react to the change. A session rewound while it thought is left alone.
 */
async function applyWorkerFields(args: {
  sessionId: string;
  worldDef: WorldDefinition;
  book: Worldbook;
  expectedGeneration: string | undefined;
  fields: AiOutputField[];
  values: Record<string, unknown>;
}): Promise<void> {
  const world = args.worldDef;
  const named = writesOf(world, args.book.id);
  const routed = routeFields(args.fields, args.values, (id) => mayChange(world, named, id));
  if (routed.skipped.length > 0) console.log(`[Worker] ${args.sessionId} ${args.book.id}: ${routed.skipped.length} field(s) not written, outside what it may change: ${routed.skipped.join(", ")}`);
  if (routed.effects.length === 0) return;
  const done = await withSessionRowLock(args.sessionId, async (tx, row) => {
    const memories = await tx.execute(sql`SELECT run_memories FROM play_sessions WHERE id = ${args.sessionId}`);
    const generation = ((memories.rows[0] as { run_memories: RunMemories | null } | undefined)?.run_memories ?? {}).generation;
    if (generation !== args.expectedGeneration) return false;
    const manager = new GameStateManager(world, normalizeGameState(world, row.state));
    const changes = manager.applyEffects(routed.effects);
    manager.drainRejectedWrites();
    const events: GameEvent[] = changes.map((c) => ({ type: "state:changed" as const, variableId: c.variableId, oldValue: c.oldValue, newValue: c.newValue }));
    const rules = runReactionChain(workerReactions, manager, events, world.reactions ?? [], world.rules ?? [], { worldbooks: world.worldbooks });
    appendPendingContext(manager, rules.contextMessages);
    await tx.update(playSessions).set({ state: manager.getSnapshot() as unknown as Record<string, unknown>, updatedAt: new Date() }).where(eq(playSessions.id, args.sessionId));
    return true;
  }).catch((err) => {
    console.error(`[Worker] ${args.sessionId} ${args.book.id} apply failed:`, err instanceof Error ? err.message : err);
    return false;
  });
  if (done === true) console.log(`[Worker] ${args.sessionId} ${args.book.id} wrote ${routed.effects.length} field(s)`);
}

/** Fire-and-forget entry point — never throws into the caller's turn. */
export function scheduleWorkerRun(args: {
  sessionId: string;
  userId: string;
  worldName: string | null | undefined;
  worldDef: WorldDefinition;
  book: Worldbook;
  state: GameState;
  cause: WorkerCause;
  /** Identity of the timeline that committed the triggering transition. */
  expectedGeneration: string | undefined;
}): void {
  void runWorkerNow(args).catch((err) => {
    console.error(
      `[Worker] ${args.sessionId} ${args.book.id} failed:`,
      err instanceof Error ? err.message : err,
    );
  });
}
