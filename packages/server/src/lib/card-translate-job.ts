/**
 * "Translate my card into another language": a background job a creator starts from Studio
 * (language menu, or the assistant's translate_card tool).
 *
 * Flow: quote -> start (balance must cover the quote) -> translateCard() -> a DRAFT language
 * variant in the same group, created the way create-variant does -> charge the real cost
 * (x STUDIO_AGENT_MARKUP), never more than the quote. Nothing is charged when it fails.
 *
 * Restarts: the runner holds a lease it renews every 20 s. When an instance goes away (a deploy),
 * the lease lapses and a sweeper on any instance picks the job up and runs it again; model calls
 * the job already made are cached, so the second run replays them instead of paying twice.
 *
 * Job state lives in Redis (24h) so any instance can answer the polling request; without Redis
 * (local dev) it falls back to this process's memory.
 */
import { createHash } from "node:crypto";
import { and, asc, desc, eq, inArray, sql, type AnyColumn } from "drizzle-orm";
import { worldLive } from "./world-trash.js";
import { estimateTokens } from "@yumina/engine";
import { clampWorldTags } from "@yumina/shared";
import { db } from "../db/index.js";
import { assetReferences, worldPendingEdits, worldReviewSubmissions, worlds } from "../db/schema.js";
import { CARD_TRANSLATE_LANGS, isTruncation, translateCard, type CardLang, type ChatFn, type ChatResult, type TranslateProblem } from "./card-translate.js";
import { hasVisibleProse } from "./card-translate-tsx.js";
import { uiDocTexts } from "./card-translate-uidoc.js";
import { uiDocOwnedFiles } from "./studio-tools/ui-doc-tools.js";
import { checkBalance, deductCredits, deductCreditsUpToBalance, ensureWallet, refundCredits, STUDIO_AGENT_MARKUP } from "./credit-service.js";
import { env } from "./env.js";
import { notify } from "./notify.js";
import { applyHoldPlan, getPendingEdit, planMaterialHold, resolveWorldCopyMaterial } from "./pending-edit.js";
import { captureEditCheckpoint } from "./world-version-history.js";
import { versionMetadata } from "./world-version-content.js";
import { stampCompiledLater } from "./card-code/stamp.js";
import { redis } from "./redis.js";
import { buildTranslationProviderOptions } from "./translate.js";
import { recordUsageLog } from "./usage-log.js";
import { usageObservation } from "./usage-observation.js";
import { estimateWorldCopyTokens } from "./world-copy-material.js";
import { estimateWorldTurnTokens } from "./world-turn-tokens.js";
import { bookKey, diffParts, entryKey, fileKey, folderKey, mergeUpdate, partFingerprints, ruleKey, storedSource, TRANSLATION_SOURCE_KEY, TRANSLATION_SOURCE_VERSION, translationSourceFor, varKey, type PartChanges, type VersionText } from "./card-translate-parts.js";
import { leftoverScan } from "./card-translate-leftover.js";
import type { KeptTerm } from "./card-translate-rename.js";
import { UNREAD_KEYS, partOfPath, schemaLeaves, sentenceValue } from "./card-translate-fields.js";

/** queued: started with other languages and waiting for one of the creator's two translation slots. */
export type TranslateJobStatus = "queued" | "running" | "succeeded" | "failed";
/** new: a version that does not exist yet. full: a version with no record of what it was translated from, so the
 *  whole card is translated once. changes: only the parts changed since its last translation. */
export type TranslateMode = "new" | "full" | "changes";
export interface ChangeCount { total: number; changed: number; added: number; removed: number }
export interface TranslateJob {
  id: string;
  userId: string;
  sourceWorldId: string;
  sourceLang: CardLang;
  targetLang: CardLang;
  status: TranslateJobStatus;
  step: string;
  done: number;
  total: number;
  quoteMushies: number;
  /** Held from the wallet when the job started (the quote); settled to the real cost once, at the end. */
  heldMushies?: number;
  /** How much of the hold came from purchased (non-expiring) mushies, so a refund puts it back there. */
  addonHeld?: number;
  settled?: boolean;
  /** Runs so far (1 = the first); a restart resumes the job and counts another. */
  attempts?: number;
  sourceName?: string;
  /** Set when the job refreshes an existing version instead of creating one. */
  updateVariantId?: string;
  mode?: TranslateMode;
  /** For mode "changes": what the run found changed when it started. */
  changes?: ChangeCount;
  /** Fingerprint of the work the quote priced (scopeOf). The run translates exactly this or fails and refunds. */
  scope?: string;
  /** The update found nothing to do: nothing was written or charged. */
  nothingChanged?: boolean;
  chargedMushies?: number;
  variantId?: string;
  variantName?: string;
  issues?: string[];
  problems?: TranslateProblem[];
  warnings?: string[];
  /** Words shown and checked: how many took the new language everywhere, and the ones kept as written. */
  renamedWords?: number;
  keptWords?: KeptTerm[];
  error?: string;
  startedAt: number;
  updatedAt: number;
}

export class TranslateJobError extends Error {
  constructor(public code: "not_found" | "bad_language" | "no_source_language" | "same_language" | "exists" | "running" | "too_many" | "insufficient_credits" | "unavailable" | "nothing_changed", message: string, public extra?: Record<string, unknown>) {
    super(message);
  }
}

/** Why a started job ended without a version. Nothing is charged for any of these. */
export type TranslateFailReason = "refused" | "model_error" | "save_failed" | "not_found" | "interrupted" | "unavailable" | "source_changed";
class TranslateJobFailure extends Error {
  constructor(public reason: TranslateFailReason, message: string) { super(message); }
}

/** For the assistant: what each failure means and what retrying can do. */
const FAIL_MEANING: Record<TranslateFailReason, string> = {
  refused: "The models refused most of this card. Retrying usually gives the same result; the creator can translate it by hand or with the write tools.",
  model_error: "The translation models failed or timed out on most of the text. Retrying usually works.",
  save_failed: "The translation finished but the draft could not be saved. Retry.",
  not_found: "The card was deleted during the translation.",
  interrupted: "The server restarted during the translation. Retry.",
  unavailable: "Translation is not available right now.",
  source_changed: "The original changed after the price was shown, so nothing was translated or charged. Quote it again and start again.",
};

/**
 * Order the translator tries models in. Picked by a refusal benchmark (2026-11-18, card-factory/stage/i18n-pilot/bench):
 * 30 of the most explicit / dark passages from adult cards, en->zh and zh->en, with the product prompt.
 *  - DeepSeek V4.1 Flash 1017: 29/30 (1 network error, no refusal), median 8 s, $0.027; prose close to GLM.
 *  - GLM-5.3: 28/30 (1 refusal), median 31 s, $0.51; the most idiomatic prose, so the first fallback.
 *  - Grok 4.3: 30/30, median 18 s, $0.12; more translationese, so the last resort that never refuses.
 * Whole-card run (Kayla, en->zh): $0.018 in 77 s with DeepSeek first vs $0.085-0.147 in ~10 min with GLM first.
 */
export const CARD_TRANSLATE_MODELS = ["deepseek/deepseek-v4.1-flash-1017", "z-ai/glm-5.3", "x-ai/grok-4.3"] as const;
/**
 * Models asked not to think. Probe 2026-11-22 on DanMachi's 15k-char narrator prompt: with reasoning on, DeepSeek
 * spent 11.6k of 16.4k output tokens thinking and hit the output cap under the full rules, so the batch fell back to
 * GLM; off, 5.1k tokens, a third of the cost, same translation.
 */
export const REASONING_OFF: ReadonlySet<string> = new Set(["deepseek/deepseek-v4.1-flash-1017"]);

const JOB_TTL_S = 24 * 3600;
const LOCK_TTL_S = 45 * 60;
const memory = new Map<string, string>();
/** Each key's expiry. A renewal replaces it: a lease set again must not be dropped by its first timer. */
const memoryTimers = new Map<string, ReturnType<typeof setTimeout>>();

async function kvGet(key: string): Promise<string | null> {
  if (redis) return redis.get(key);
  return memory.get(key) ?? null;
}
async function kvSet(key: string, value: string, ttlS: number, onlyIfAbsent = false): Promise<boolean> {
  if (redis) return (onlyIfAbsent ? await redis.set(key, value, "EX", ttlS, "NX") : await redis.set(key, value, "EX", ttlS)) === "OK";
  if (onlyIfAbsent && memory.has(key)) return false;
  memory.set(key, value);
  clearTimeout(memoryTimers.get(key));
  const timer = setTimeout(() => { memory.delete(key); memoryTimers.delete(key); }, ttlS * 1000);
  timer.unref?.();
  memoryTimers.set(key, timer);
  return true;
}
async function kvDel(key: string): Promise<void> {
  if (redis) await redis.del(key); else { memory.delete(key); clearTimeout(memoryTimers.get(key)); memoryTimers.delete(key); }
}
const jobKey = (id: string) => `card-translate:job:${id}`;
const lockKey = (worldId: string, lang: string) => `card-translate:lock:${worldId}:${lang}`;

// ---------------------------------------------------------------------------
// billing: hold, settle once, running cap, sweep

const MAX_RUNNING_PER_USER = 2;
const runningKey = (userId: string) => `card-translate:running:${userId}`;

async function takeRunningSlot(userId: string): Promise<boolean> {
  if (redis) {
    const n = await redis.incr(runningKey(userId));
    await redis.expire(runningKey(userId), LOCK_TTL_S);
    if (n > MAX_RUNNING_PER_USER) { await redis.decr(runningKey(userId)); return false; }
    return true;
  }
  const n = Number(memory.get(runningKey(userId)) ?? 0) + 1;
  if (n > MAX_RUNNING_PER_USER) return false;
  memory.set(runningKey(userId), String(n));
  return true;
}
async function releaseRunningSlot(userId: string): Promise<void> {
  if (redis) { const n = await redis.decr(runningKey(userId)); if (n < 0) await redis.set(runningKey(userId), "0", "EX", LOCK_TTL_S); return; }
  memory.set(runningKey(userId), String(Math.max(0, Number(memory.get(runningKey(userId)) ?? 0) - 1)));
}

// Languages started together wait here for a slot, oldest first. Each waiting job already holds its quote and
// its language lock; the job that frees a slot starts the next, and the sweeper starts any a lost instance left.
const queueKey = (userId: string) => `card-translate:queue:${userId}`;

async function enqueue(userId: string, job: TranslateJob): Promise<void> {
  if (redis) {
    await redis.zadd(queueKey(userId), job.startedAt, job.id);
    await redis.expire(queueKey(userId), JOB_TTL_S);
    return;
  }
  const ids = JSON.parse(memory.get(queueKey(userId)) ?? "[]") as string[];
  memory.set(queueKey(userId), JSON.stringify([...ids, job.id]));
}
async function queuedIds(userId: string): Promise<string[]> {
  if (redis) return redis.zrange(queueKey(userId), 0, -1);
  return JSON.parse(memory.get(queueKey(userId)) ?? "[]") as string[];
}
async function dequeue(userId: string, jobId: string): Promise<void> {
  if (redis) { await redis.zrem(queueKey(userId), jobId); return; }
  memory.set(queueKey(userId), JSON.stringify((JSON.parse(memory.get(queueKey(userId)) ?? "[]") as string[]).filter((x) => x !== jobId)));
}

/** Start waiting jobs while the creator has a free slot. Claiming the job's lease makes each start once-only. */
async function kickQueue(userId: string): Promise<void> {
  for (const id of await queuedIds(userId)) {
    if (!(await takeRunningSlot(userId))) return;
    const token = crypto.randomUUID();
    if (!(await claimLease(id, token))) { await releaseRunningSlot(userId); continue; }
    const raw = await kvGet(jobKey(id));
    const job = raw ? (JSON.parse(raw) as TranslateJob) : null;
    await dequeue(userId, id);
    if (!job || job.status !== "queued") { await kvDel(leaseKey(id)); await releaseRunningSlot(userId); continue; }
    Object.assign(job, { status: "running", step: "glossary", attempts: 1 });
    await kvSet(lockKey(job.sourceWorldId, job.targetLang), job.id, LOCK_TTL_S);
    await saveJob(job);
    void runTranslateJob(job, token);
  }
}

/**
 * Settle a job's hold exactly once: keep `charge` and give the rest back (the whole hold when charge is 0).
 * The once-only guard is a Redis NX key, so two instances (the job's own and a sweeper) cannot both refund.
 */
/** Returns false when the hold had already been settled elsewhere (nothing was done here). */
async function settleHold(job: TranslateJob, charge: number, description: string): Promise<boolean> {
  if (job.settled) return false;
  const held = job.heldMushies ?? 0;
  if (!(await kvSet(`card-translate:settled:${job.id}`, "1", JOB_TTL_S * 2, true))) { job.settled = true; return false; }
  const refund = Math.max(0, held - Math.max(0, charge));
  if (refund > 0) await refundCredits(job.userId, refund, `card-translate-settle:${job.id}`, description, undefined, Math.min(refund, job.addonHeld ?? 0));
  job.chargedMushies = held - refund;
  job.settled = true;
  return true;
}

// ---------------------------------------------------------------------------
// surviving a restart: a lease, a call cache, a sweeper that resumes

/** The runner that owns a job renews this lease; a running job whose lease lapsed lost its instance. */
const LEASE_MS = 60_000;
const HEARTBEAT_MS = 20_000;
/** Runs per job before it fails as interrupted (and is refunded). */
const MAX_ATTEMPTS = 3;
const leaseKey = (id: string) => `card-translate:lease:${id}`;
const cacheKey = (id: string, hash: string) => `card-translate:cache:${id}:${hash}`;
const RENEW_LEASE = "if redis.call('get', KEYS[1]) == ARGV[1] then return redis.call('pexpire', KEYS[1], ARGV[2]) else return 0 end";

async function claimLease(jobId: string, token: string): Promise<boolean> {
  return kvSet(leaseKey(jobId), token, Math.ceil(LEASE_MS / 1000), true);
}
/** Extend the lease if it is still ours; false means another runner owns the job now. */
async function renewLease(jobId: string, token: string): Promise<boolean> {
  if (redis) return Number(await redis.eval(RENEW_LEASE, 1, leaseKey(jobId), token, String(LEASE_MS))) === 1;
  if (memory.get(leaseKey(jobId)) !== token) return false;
  await kvSet(leaseKey(jobId), token, Math.ceil(LEASE_MS / 1000));
  return true;
}
async function ownsLease(jobId: string, token: string): Promise<boolean> {
  return (await kvGet(leaseKey(jobId))) === token;
}

class LeaseLost extends Error {}

/** Model calls this job already paid for are kept 2 hours, so a resumed run replays them instead of paying again. */
export function cachedChat(jobId: string, chat: ChatFn, stillOwner: () => boolean): ChatFn {
  return async (messages, opts) => {
    if (!stillOwner()) throw new LeaseLost("another runner owns this job");
    const hash = createHash("sha256").update(JSON.stringify([messages, opts.json ?? false, opts.maxTokens ?? null])).digest("hex").slice(0, 32);
    const hit = await kvGet(cacheKey(jobId, hash)).catch(() => null);
    if (hit) return JSON.parse(hit) as ChatResult;
    const result = await chat(messages, opts);
    await kvSet(cacheKey(jobId, hash), JSON.stringify(result), 2 * 3600).catch(() => {});
    return result;
  };
}

let sweeper: ReturnType<typeof setInterval> | null = null;
/** Started at boot: resumes running jobs whose instance went away. Claiming the lease makes it once-only across instances. */
export function startCardTranslateSweeper(): void {
  if (sweeper || !redis) return;
  const r = redis;
  sweeper = setInterval(async () => {
    try {
      let cursor = "0";
      do {
        const [next, keys] = await r.scan(cursor, "MATCH", "card-translate:job:*", "COUNT", 200);
        cursor = next;
        for (const key of keys) {
          const raw = await r.get(key);
          if (!raw) continue;
          const job = JSON.parse(raw) as TranslateJob;
          if (job.status === "queued" && Date.now() - job.updatedAt >= LEASE_MS) { await enqueue(job.userId, job); await kickQueue(job.userId); continue; }
          if (job.status !== "running" || Date.now() - job.updatedAt < LEASE_MS) continue;
          if (await r.exists(leaseKey(job.id))) continue;
          const token = crypto.randomUUID();
          if (await claimLease(job.id, token)) await resumeJob(job.id, token);
        }
      } while (cursor !== "0");
    } catch (e) { console.warn("[card-translate] sweep failed:", (e as Error).message); }
  }, 30_000);
  sweeper.unref?.();
}

async function resumeJob(jobId: string, token: string): Promise<void> {
  // Re-read under the lease: it may have finished between the scan and the claim.
  const raw = await kvGet(jobKey(jobId));
  const job = raw ? (JSON.parse(raw) as TranslateJob) : null;
  if (!job || job.status !== "running") { await kvDel(leaseKey(jobId)); return; }
  job.attempts = (job.attempts ?? 1) + 1;
  if (job.attempts > MAX_ATTEMPTS) {
    await finishFailed(job, "interrupted", "the server restarted too many times");
    await releaseJob(job, token);
    return;
  }
  console.log(`[card-translate] resuming job ${job.id} (run ${job.attempts})`);
  await kvSet(lockKey(job.sourceWorldId, job.targetLang), job.id, LOCK_TTL_S);
  await saveJob(job);
  void runTranslateJob(job, token);
}

async function releaseJob(job: TranslateJob, token: string): Promise<void> {
  if (!(await ownsLease(job.id, token))) return;
  await kvDel(lockKey(job.sourceWorldId, job.targetLang));
  await releaseRunningSlot(job.userId);
  await kvDel(leaseKey(job.id));
  // A language started with others may be waiting for this slot.
  await kickQueue(job.userId).catch((e) => console.warn("[card-translate] starting the next language failed:", (e as Error).message));
}

/** Fail a job: refund its hold (once), save, and tell the creator. */
async function finishFailed(job: TranslateJob, reason: string, detail: string): Promise<void> {
  job.status = "failed";
  job.error = reason;
  console.warn(`[card-translate] job ${job.id} failed (${reason}):`, detail);
  await settleHold(job, 0, "Card translation refund (failed)").catch((err) => console.error(`[card-translate] refund for ${job.id} failed:`, err));
  await saveJob(job);
  await notifyFinished(job);
}

/** A bell notification, so a creator who closed the page learns how it went. */
async function notifyFinished(job: TranslateJob): Promise<void> {
  try {
    if (job.status === "succeeded") {
      await notify(job.userId, "card_translation_completed", {
        worldId: job.variantId, worldName: job.variantName ?? "", sourceWorldId: job.sourceWorldId,
        targetLang: job.targetLang, jobId: job.id, problemCount: job.problems?.length ?? 0,
      }, { dedupeKey: `card-translate:${job.id}` });
    } else if (job.status === "failed") {
      await notify(job.userId, "card_translation_failed", {
        worldId: job.sourceWorldId, worldName: job.sourceName ?? "", targetLang: job.targetLang, jobId: job.id, reason: job.error ?? "model_error",
      }, { dedupeKey: `card-translate:${job.id}` });
    }
  } catch (e) { console.error(`[card-translate] notification for ${job.id} failed:`, e); }
}

async function saveJob(job: TranslateJob): Promise<void> {
  job.updatedAt = Date.now();
  await kvSet(jobKey(job.id), JSON.stringify(job), JOB_TTL_S);
}

export async function getTranslateJob(userId: string, jobId: string): Promise<TranslateJob | null> {
  const raw = await kvGet(jobKey(jobId));
  if (!raw) return null;
  const job = JSON.parse(raw) as TranslateJob;
  if (job.userId !== userId) return null;
  return job;
}

// ---------------------------------------------------------------------------
// price

/**
 * What the model reads and writes: prose (text fields) and interface code (files with visible text).
 * `only`: count just these parts (card-translate-parts.ts keys), for an update that translates what changed.
 */
export function translatableChars(row: { name: string; description: string | null; extendedDescription?: string | null; announcement?: string | null }, schema: Record<string, any>, sourceLang: CardLang, only?: ReadonlySet<string>, glossarySeed?: Record<string, string>): { prose: number; code: number } {
  const want = (part: string) => !only || only.has(part);
  const len = (x: unknown) => (typeof x === "string" ? x.length : 0);
  const list = (x: unknown): any[] => (Array.isArray(x) ? x : []);
  // Every text a part sends: an entry's keywords go to the model too, a variable's default value can hold shown text.
  const words = (x: unknown) => list(x).reduce((n, w) => n + len(w), 0);
  const leaves = (x: unknown, depth = 0): number => typeof x === "string" ? x.length
    : x && typeof x === "object" && depth < 8 ? Object.values(x).reduce((n: number, y) => n + leaves(y, depth + 1), 0) : 0;
  let prose = 0;
  if (want("title")) prose += len(row.name);
  if (want("description")) prose += len(row.description);
  if (want("extended")) prose += len(row.extendedDescription);
  if (want("announcement")) prose += len(row.announcement);
  list(schema.entries).forEach((e, i) => { if (want(entryKey(e, i))) prose += len(e?.content) + len(e?.name) + words(e?.keywords) + words(e?.secondaryKeywords); });
  list(schema.variables).forEach((v, i) => { if (want(varKey(v, i))) prose += len(v?.name) + len(v?.description) + len(v?.behaviorRules) + (v?.type === "string" || v?.type === "json" ? leaves(v?.defaultValue) : 0); });
  list(schema.rules).forEach((r, i) => {
    if (want(ruleKey(r, i))) prose += len(r?.name) + len(r?.description) + list(r?.actions).reduce((n, a) => n + len(a?.message) + (a?.type === "inject-directive" ? len(a?.content) : 0), 0);
  });
  list(schema.entryFolders).forEach((f, i) => { if (want(folderKey(f, i))) prose += len(f?.name); });
  list(schema.worldbooks).forEach((b, i) => { if (want(bookKey(b, i))) prose += len(b?.name) + len(b?.description); });
  if (want("greeting") && schema.settings?.greeting && !list(schema.entries).some((e: any) => e?.content === schema.settings.greeting)) prose += len(schema.settings.greeting);
  if (want("systemPrompt")) prose += len(schema.settings?.systemPrompt);
  // The rest of the card's text (card-translate-fields.ts): behaviours' notices, situations' and AIs' instructions,
  // labels, track and picture notes, trigger words, and the long values effects write.
  for (const leaf of schemaLeaves(schema)) {
    const rule = leaf.rule;
    if (!rule || rule.core || UNREAD_KEYS.has(String(leaf.path[0]))) continue;
    if (rule.cls !== "text" && rule.cls !== "match" && !(rule.cls === "value" && sentenceValue(leaf.text, sourceLang))) continue;
    const part = partOfPath(leaf.path, schema, rule);
    if (part && want(part)) prose += leaf.text.length;
  }
  let code = 0;
  // An interface built in the visual editor is translated as its document's texts, and its files are compiled
  // again from it rather than sent as code.
  if (want("ui")) {
    const ui = uiDocTexts(schema.uiDoc);
    for (const l of ui.leaves) prose += l.text.length;
    // Every custom part goes to the translator when the interface changed, with or without visible text.
    for (const c of ui.custom) code += c.code.length;
  }
  const owned = schema.uiDoc && schema.rootComponent?.generatedFrom === "uiDoc" ? uiDocOwnedFiles(schema as any) : new Set<string>();
  for (const [name, f] of Object.entries(schema.rootComponent?.files ?? {}) as Array<[string, any]>) {
    if (owned.has(name) || !want(fileKey(name))) continue;
    const text = typeof f === "string" ? f : f?.content ?? "";
    if (hasVisibleProse(text, sourceLang)) code += text.length;
  }
  // The glossary call also reads the title, the description and the names an earlier translation settled on.
  if (prose + code > 0) prose += len(row.name) + len(row.description) + (glossarySeed ? Math.min(4000, JSON.stringify(glossarySeed).length) : 0);
  return { prose, code };
}

/**
 * What a card usually costs with CARD_TRANSLATE_MODELS (DeepSeek first). Least-squares fit on 14 whole-card
 * runs (2026-11-18): prose dominates, interface code is cheap per char. A Chinese source costs ~2.3x per
 * char (English output runs longer and goes in smaller batches): 夏日三分线 33k + 26k chars, $0.157.
 * Examples: Kayla 12k prose + 17k code $0.018 (fit $0.023); Party Foul 12k + 193k $0.071 (fit $0.065).
 */
export function typicalTranslateUsd(chars: { prose: number; code: number }, sourceLang: CardLang = "en"): number {
  const base = chars.prose * 2.04e-6 + chars.code * 2.5e-7;
  // Korean sources share Chinese's small batches and longer output; no fitted runs yet, so priced the same.
  // Cyrillic takes about 1.5x the tokens per char of Latin text; no fitted Russian runs yet either.
  return Math.max(0.01, base * (sourceLang === "zh" || sourceLang === "ko" ? 2.3 : sourceLang === "ru" ? 1.5 : 1));
}

/**
 * The quote's upper bound, which the charge never exceeds: 4x the typical cost plus a floor. The worst run
 * so far was 1.2x its fit. If a run falls back to the pricier GLM-5.3 for most of the card it can cost
 * more than this; the platform absorbs the difference rather than charging past the quote.
 */
export function estimateTranslateUsd(chars: { prose: number; code: number }, sourceLang: CardLang = "en"): number {
  return 0.05 + 4 * typicalTranslateUsd(chars, sourceLang);
}

export const mushiesFor = (usd: number) => Math.max(1, Math.ceil((usd * STUDIO_AGENT_MARKUP) / 0.001));
/** The likely and the maximum price of translating this much text; nothing to translate costs nothing. */
export function priceFor(chars: { prose: number; code: number }, sourceLang: CardLang): { estimateMushies: number; quoteMushies: number } {
  if (chars.prose + chars.code === 0) return { estimateMushies: 0, quoteMushies: 0 };
  return { estimateMushies: mushiesFor(typicalTranslateUsd(chars, sourceLang)), quoteMushies: mushiesFor(estimateTranslateUsd(chars, sourceLang)) };
}

/** existingVariantId: a version in the target language already exists. updatable: that version can be
 *  refreshed from this card (it is not the group's original and not waiting in first-publish review). */
export interface TranslateQuote {
  sourceLang: CardLang; targetLang: CardLang; chars: { prose: number; code: number }; estimateMushies: number; quoteMushies: number; balance: number;
  existingVariantId: string | null; updatable: boolean;
  /** What an update would do (see TranslateMode); changes is set for mode "changes". */
  mode: TranslateMode; changes: ChangeCount | null;
}

async function loadSource(userId: string, worldId: string) {
  const [source] = await db.select().from(worlds).where(and(eq(worlds.id, worldId), eq(worlds.creatorId, userId), worldLive)).limit(1);
  if (!source) throw new TranslateJobError("not_found", "World not found or not authorized");
  const copy = await resolveWorldCopyMaterial(source, userId);
  return { source, copy };
}

async function existingVariant(groupId: string | null, lang: CardLang) {
  if (!groupId) return null;
  const [row] = await db.select({ id: worlds.id, status: worlds.status, language: worlds.language })
    .from(worlds).where(and(eq(worlds.languageGroupId, groupId), eq(worlds.language, lang)))
    .orderBy(desc(worlds.isPrimaryVariant), asc(worlds.createdAt)).limit(1);
  return row ?? null;
}

/** The group's original: its oldest version, the one the others were translated from. */
async function groupOriginalId(groupId: string, exec: Pick<typeof db, "select"> = db): Promise<string | null> {
  const [first] = await exec.select({ id: worlds.id }).from(worlds)
    .where(eq(worlds.languageGroupId, groupId)).orderBy(asc(worlds.createdAt), asc(worlds.id)).limit(1);
  return first?.id ?? null;
}
async function isGroupOriginal(source: { id: string; languageGroupId: string | null }, exec: Pick<typeof db, "select"> = db): Promise<boolean> {
  if (!source.languageGroupId) return true;
  return (await groupOriginalId(source.languageGroupId, exec)) === source.id;
}

/** Refreshing overwrites a version's text, so only from the original (never translate a translation
 *  over another version, or over the original itself), and never into a version whose first publish
 *  is in review (withdraw it first). */
const isUpdatable = (v: { status: string } | null, fromOriginal: boolean) => !!v && fromOriginal && v.status !== "pending_review";

/** A version's text as the creator works on it: a published version's held update when it has one. */
async function versionWorking(variantId: string, exec: Pick<typeof db, "select"> = db): Promise<VersionText | null> {
  const [row] = await exec.select().from(worlds).where(eq(worlds.id, variantId)).limit(1);
  if (!row) return null;
  const held = row.status === "published" ? await getPendingEdit(row.id, exec as typeof db) : null;
  return workingText(row, held);
}
function workingText(row: typeof worlds.$inferSelect, held: Awaited<ReturnType<typeof getPendingEdit>>): VersionText {
  const meta = (held?.metadata ?? {}) as Record<string, unknown>;
  return {
    name: typeof meta.name === "string" && meta.name ? meta.name : row.name,
    description: typeof meta.description === "string" ? meta.description : row.description ?? "",
    extendedDescription: row.extendedDescription ?? null,
    announcement: "announcement" in meta ? (meta.announcement as string | null) ?? null : row.announcement ?? null,
    schema: (held?.schema ?? row.schema ?? {}) as Record<string, any>,
  };
}

interface UpdatePlan { mode: TranslateMode; changes: PartChanges | null; parts: Record<string, string>; stored?: Record<string, string>; storedVersion?: number; glossarySeed?: Record<string, string>; renameSeed?: Record<string, string> }
/** What updating a version from the original involves: everything once (no record), or only the changed parts. */
function planUpdate(source: typeof worlds.$inferSelect, schema: Record<string, any>, targetLang: string, version: VersionText | null): UpdatePlan {
  return planFromParts(sourceParts(source, schema), source, targetLang, version);
}
/** The original's fingerprints, part by part: what every version's record is compared with. */
function sourceParts(source: typeof worlds.$inferSelect, schema: Record<string, any>): Record<string, string> {
  return partFingerprints({ name: source.name, description: source.description, extendedDescription: source.extendedDescription, announcement: source.announcement }, schema);
}
/** A version's record of the original, when it was written before every text field was translated. */
const recordIsOld = (stored: { v?: number } | null): boolean => !!stored && (stored.v ?? 1) < TRANSLATION_SOURCE_VERSION;
/**
 * `version` needs its whole text only while its record is an old one (recordIsOld): the parts to translate once
 * more are found by reading it. For a current record its outline is enough (versionOutline).
 */
function planFromParts(parts: Record<string, string>, source: { id: string; language: string | null }, targetLang: string, version: VersionText | null): UpdatePlan {
  if (!version) return { mode: "new", changes: null, parts };
  const stored = storedSource(version.schema, source.id, targetLang);
  if (!stored) return { mode: "full", changes: null, parts };
  const changes = diffParts(parts, stored.parts, version);
  // A record from before every text field was translated: parts that match their fingerprint can still carry
  // text the translator of the day never sent (a rule's trigger words, a long value an effect writes). Those
  // parts are translated once more; the record written after this update is current, so it happens once.
  if (recordIsOld(stored) && source.language) {
    const due = new Set(changes.changed);
    const left = leftoverScan({ name: version.name, description: version.description, extendedDescription: version.extendedDescription, announcement: version.announcement }, version.schema ?? {}, source.language as CardLang, targetLang as CardLang);
    for (const g of left.shown) if (g.part in parts && g.part in stored.parts && !due.has(g.part)) { due.add(g.part); changes.changed.push(g.part); changes.total++; }
  }
  return { mode: "changes", changes, parts, stored: stored.parts, storedVersion: stored.v ?? 1, glossarySeed: stored.glossary, renameSeed: stored.renamed };
}
/** What a quote priced, as one fingerprint: the parts it translates (with their text's fingerprints) and the parts it removes. */
function scopeOf(plan: UpdatePlan): string {
  const work = plan.changes ? plan.changes.changed : Object.keys(plan.parts);
  const body = { mode: plan.mode, work: work.map((k) => `${k}=${plan.parts[k] ?? ""}`).sort(), removed: [...(plan.changes?.removed ?? [])].sort() };
  return createHash("sha256").update(JSON.stringify(body)).digest("hex").slice(0, 32);
}
const countOf = (c: PartChanges | null): ChangeCount | null => c && { total: c.total, changed: c.changed.length - c.added.length, added: c.added.length, removed: c.removed.length };

async function quoteFor(userId: string, source: typeof worlds.$inferSelect, copy: Awaited<ReturnType<typeof resolveWorldCopyMaterial>>, targetLang: string, balance?: number): Promise<TranslateQuote> {
  const { scope: _scope, ...quote } = await scopedQuote(userId, source, copy, targetLang, balance);
  return quote;
}
/** The quote plus the fingerprint of the work it priced, which a job keeps so it never does more than was quoted. */
async function scopedQuote(userId: string, source: typeof worlds.$inferSelect, copy: Awaited<ReturnType<typeof resolveWorldCopyMaterial>>, targetLang: string, balance?: number): Promise<TranslateQuote & { scope: string }> {
  if (!(CARD_TRANSLATE_LANGS as readonly string[]).includes(targetLang)) throw new TranslateJobError("bad_language", "Translation supports en, zh, es, ko, id and ru");
  const sourceLang = source.language as CardLang | null;
  if (!sourceLang || !(CARD_TRANSLATE_LANGS as readonly string[]).includes(sourceLang)) throw new TranslateJobError("no_source_language", "Set this card's language (en, zh, es, ko, id or ru) first");
  if (sourceLang === targetLang) throw new TranslateJobError("same_language", "The card is already in that language");
  const schema = copy.schema as Record<string, any>;
  const existing = await existingVariant(source.languageGroupId, targetLang as CardLang);
  const updatable = isUpdatable(existing, !!existing && await isGroupOriginal(source));
  const plan = planUpdate(source, schema, targetLang, existing && updatable ? await versionWorking(existing.id) : null);
  const only = plan.changes ? new Set(plan.changes.changed) : undefined;
  const chars = translatableChars({ name: source.name, description: source.description, extendedDescription: source.extendedDescription, announcement: source.announcement }, schema, sourceLang, only, plan.glossarySeed);
  const price = priceFor(chars, sourceLang);
  // A changed or new part is never free, even when none of its text counts (the run then charges only what it spent).
  if (plan.changes?.changed.length && price.quoteMushies < 1) Object.assign(price, { estimateMushies: 1, quoteMushies: 1 });
  return {
    sourceLang, targetLang: targetLang as CardLang, chars, ...price, balance: balance ?? (await checkBalance(userId)).balance,
    existingVariantId: existing?.id ?? null, updatable,
    mode: existing && !updatable ? "full" : plan.mode, changes: countOf(plan.changes), scope: scopeOf(plan),
  };
}

export async function quoteTranslation(userId: string, worldId: string, targetLang: string): Promise<TranslateQuote> {
  const { source, copy } = await loadSource(userId, worldId);
  return quoteFor(userId, source, copy, targetLang);
}

/** Every language version this card can update, with what each would cost; the total is what starting all of them holds. */
export interface TranslateAllQuote { sourceLang: CardLang | null; items: TranslateQuote[]; totalEstimate: number; totalQuote: number; balance: number; maxRunning: number }
export async function quoteAllTranslations(userId: string, worldId: string): Promise<TranslateAllQuote> {
  const { source, copy } = await loadSource(userId, worldId);
  const sourceLang = source.language as CardLang | null;
  if (!sourceLang || !(CARD_TRANSLATE_LANGS as readonly string[]).includes(sourceLang)) throw new TranslateJobError("no_source_language", "Set this card's language (en, zh, es, ko, id or ru) first");
  const { balance } = await checkBalance(userId);
  const items: TranslateQuote[] = [];
  for (const lang of CARD_TRANSLATE_LANGS) {
    if (lang === sourceLang || !(await existingVariant(source.languageGroupId, lang))) continue;
    items.push(await quoteFor(userId, source, copy, lang, balance));
  }
  const runs = items.filter(willRun);
  return { sourceLang, items, totalEstimate: runs.reduce((n, q) => n + q.estimateMushies, 0), totalQuote: runs.reduce((n, q) => n + q.quoteMushies, 0), balance, maxRunning: MAX_RUNNING_PER_USER };
}
/** An update that would do something: an updatable version with changes (or no record yet). */
const willRun = (q: TranslateQuote) => !!q.existingVariantId && q.updatable && (q.mode !== "changes" || (q.changes?.total ?? 0) > 0);

// ---------------------------------------------------------------------------
// which versions are behind the original (the language menu's "needs update")

/**
 * A version's schema cut down to what planning an update reads from it: its record of the original (without the
 * glossary) and which single-slot parts it has (versionHasSlot in card-translate-parts.ts; keep the two in step).
 * The text itself stays in the database.
 */
const RECORD = sql.raw(`'${TRANSLATION_SOURCE_KEY}'`);
const versionOutline = (schema: AnyColumn) => sql<Record<string, any> | null>`case when ${schema} is null or jsonb_typeof(${schema}) <> 'object' then null else jsonb_build_object(
  ${RECORD}, case when jsonb_typeof(${schema}->${RECORD}) = 'object' then (${schema}->${RECORD}) - 'glossary' - 'renamed' end,
  'settings', jsonb_build_object(
    'greeting', case when jsonb_typeof(${schema}#>'{settings,greeting}') = 'string' and ${schema}#>>'{settings,greeting}' <> '' then '1' else '' end,
    'systemPrompt', case when jsonb_typeof(${schema}#>'{settings,systemPrompt}') = 'string' and ${schema}#>>'{settings,systemPrompt}' <> '' then '1' else '' end,
    'playerName', case when jsonb_typeof(${schema}#>'{settings,playerName}') = 'string' then '1' end,
    'multiplayer', case when jsonb_typeof(${schema}#>'{settings,multiplayer}') = 'object' then '{}'::jsonb end),
  'uiDoc', case when jsonb_typeof(${schema}->'uiDoc') = 'object' then '{}'::jsonb end,
  'rootComponent', jsonb_build_object(
    'name', case when jsonb_typeof(${schema}#>'{rootComponent,name}') = 'string' then '1' end,
    'files', (
      select coalesce(jsonb_object_agg(k, ''::text), '{}'::jsonb)
      from jsonb_object_keys(case when jsonb_typeof(${schema}#>'{rootComponent,files}') = 'object' then ${schema}#>'{rootComponent,files}' else '{}'::jsonb end) as k))
) end`;

/**
 * The language versions an update from the original would change right now, by world id: exactly the versions
 * the update dialog shows a change count and a price for (quoteTranslation from the original: updatable, mode
 * "changes", at least one change). A version with no record of the original (written by hand, or translated
 * before records were kept) is not one of them, and neither is one whose first publish is in review.
 *
 * Same rules and the same comparison as the quote (the one version per language an update writes to, its
 * working text, planFromParts), read narrowly: of each version only its outline, and the original's text once,
 * and only when some version has a record of it.
 */
export async function versionsBehindOriginal(userId: string, groupId: string): Promise<{ originalId: string | null; behind: Set<string> }> {
  const behind = new Set<string>();
  const originalId = await groupOriginalId(groupId);
  if (!originalId) return { originalId, behind };
  // The order existingVariant picks in: the first of each language is the version an update writes to.
  const rows = await db.select({ id: worlds.id, language: worlds.language, status: worlds.status, creatorId: worlds.creatorId })
    .from(worlds).where(eq(worlds.languageGroupId, groupId))
    .orderBy(desc(worlds.isPrimaryVariant), asc(worlds.createdAt));
  const original = rows.find((r) => r.id === originalId);
  const sourceLang = original?.language;
  if (!original || original.creatorId !== userId || !sourceLang || !(CARD_TRANSLATE_LANGS as readonly string[]).includes(sourceLang)) return { originalId, behind };
  const targets = new Map<string, (typeof rows)[number]>();
  for (const r of rows) if (r.language && !targets.has(r.language)) targets.set(r.language, r);
  const candidates = [...targets.values()].filter((r) => r.language !== sourceLang && (CARD_TRANSLATE_LANGS as readonly string[]).includes(r.language!)
    && r.creatorId === userId && isUpdatable(r, true));
  if (!candidates.length) return { originalId, behind };

  const ids = candidates.map((r) => r.id);
  const published = candidates.filter((r) => r.status === "published").map((r) => r.id);
  const [live, held] = await Promise.all([
    db.select({ id: worlds.id, outline: versionOutline(worlds.schema) }).from(worlds).where(inArray(worlds.id, ids)),
    published.length
      ? db.select({ id: worldPendingEdits.worldId, outline: versionOutline(worldPendingEdits.schema) }).from(worldPendingEdits).where(inArray(worldPendingEdits.worldId, published))
      : [],
  ]);
  // A published version's working text is its held update when it has one (versionWorking).
  const outlines = new Map(live.map((r) => [r.id, r.outline ?? {}]));
  for (const h of held) if (h.outline) outlines.set(h.id, h.outline);
  const recorded = candidates.filter((r) => storedSource(outlines.get(r.id), originalId, r.language!));
  if (!recorded.length) return { originalId, behind };

  const loaded = await loadSource(userId, originalId).catch(() => null);
  if (!loaded) return { originalId, behind };
  const parts = sourceParts(loaded.source, loaded.copy.schema as Record<string, any>);
  for (const r of recorded) {
    // An old record is planned from the version's whole text, as the quote plans it; a current one from its outline.
    const whole = recordIsOld(storedSource(outlines.get(r.id), originalId, r.language!)) ? await versionWorking(r.id) : null;
    const plan = planFromParts(parts, loaded.source, r.language!, whole ?? { name: "", description: "", extendedDescription: null, announcement: null, schema: outlines.get(r.id) ?? {} });
    if (plan.mode === "changes" && (plan.changes?.total ?? 0) > 0) behind.add(r.id);
  }
  return { originalId, behind };
}

/**
 * Update every language version at once. Each language is its own job with its own hold, so each is charged
 * for its own work; beyond the creator's two running translations they wait their turn (status "queued").
 */
export async function startAllTranslations(userId: string, worldId: string): Promise<{ jobs: TranslateJob[]; skipped: Array<{ targetLang: CardLang; reason: string; jobId?: string }> }> {
  const all = await quoteAllTranslations(userId, worldId);
  if (all.balance < all.totalQuote) throw new TranslateJobError("insufficient_credits", "Not enough mushies", { quoteMushies: all.totalQuote, balance: all.balance });
  const jobs: TranslateJob[] = [];
  const skipped: Array<{ targetLang: CardLang; reason: string; jobId?: string }> = [];
  for (const q of all.items) {
    if (!willRun(q)) { skipped.push({ targetLang: q.targetLang, reason: q.updatable ? "nothing_changed" : "not_updatable" }); continue; }
    try {
      jobs.push(await startTranslateJob(userId, worldId, q.targetLang, { update: true, queue: true }));
    } catch (e) {
      if (!(e instanceof TranslateJobError)) throw e;
      skipped.push({ targetLang: q.targetLang, reason: e.code, ...(typeof e.extra?.jobId === "string" ? { jobId: e.extra.jobId } : {}) });
    }
  }
  return { jobs, skipped };
}

// ---------------------------------------------------------------------------
// model calls (platform key, same models and routing as community translation)

/**
 * The translation models on the platform key, in CARD_TRANSLATE_MODELS order. A pack's listing text
 * (lib/bundle-translations.ts) uses the same models with a shorter wait, since its creator waits for it.
 */
export function platformChat(userId: string, opts: { timeoutMs?: number; attempts?: number; endpoint?: string; title?: string } = {}): ChatFn {
  const { timeoutMs = 240_000, attempts = 2, endpoint = "card-translation", title = "Yumina card translation" } = opts;
  return async (messages, { json, maxTokens = 16000 }) => {
    if (!env.YUMINA_OPENROUTER_KEY) throw new TranslateJobError("unavailable", "Translation is not configured");
    let last: Error | null = null;
    for (const model of CARD_TRANSLATE_MODELS) {
      for (let attempt = 0; attempt < attempts; attempt++) {
        const started = Date.now();
        try {
          const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
            method: "POST",
            signal: AbortSignal.timeout(timeoutMs),
            headers: { Authorization: `Bearer ${env.YUMINA_OPENROUTER_KEY}`, "Content-Type": "application/json", "X-Title": title },
            body: JSON.stringify({ model, messages, max_tokens: maxTokens, temperature: 0.3, usage: { include: true }, provider: buildTranslationProviderOptions(model), ...(REASONING_OFF.has(model) ? { reasoning: { enabled: false } } : {}), ...(json ? { response_format: { type: "json_object" } } : {}) }),
          });
          const data = (await res.json()) as any;
          const usage = data.usage ?? {};
          if (usage.prompt_tokens || usage.completion_tokens) {
            void recordUsageLog({
              ...usageObservation({ promptTokens: usage.prompt_tokens ?? 0, completionTokens: usage.completion_tokens ?? 0, totalTokens: (usage.prompt_tokens ?? 0) + (usage.completion_tokens ?? 0), providerCostUsd: usage.cost, providerRequestId: data.id }),
              userId, model, promptTokens: usage.prompt_tokens ?? 0, completionTokens: usage.completion_tokens ?? 0,
              totalTokens: (usage.prompt_tokens ?? 0) + (usage.completion_tokens ?? 0), endpoint, apiKeyTier: "internal", generationTimeMs: Date.now() - started,
            }).catch(() => {});
          }
          const text: string = data.choices?.[0]?.message?.content ?? "";
          const finish = data.choices?.[0]?.finish_reason;
          if (!res.ok || data.error || !text.trim() || finish === "length") throw new Error(`${model}: ${res.status} ${finish ?? ""}`);
          if (text.length < 400 && /(I can(?:'|no)t|I'm sorry|unable to (?:help|assist|translate)|无法(?:协助|提供|翻译)|抱歉)/i.test(text)) throw new Error(`${model}: refused`);
          return { text, costUsd: Number(usage.cost ?? 0), model };
        } catch (e) {
          last = e as Error;
          // Cut off at the output cap: the text is too long, not the model at fault. Hand it back so the
          // translator splits the batch instead of trying the same length on every model.
          if (isTruncation(last.message)) throw last;
        }
      }
    }
    throw last ?? new Error("translation model failed");
  };
}

// ---------------------------------------------------------------------------
// start / run

/**
 * update: translate this card into the existing version (its text becomes a draft update there): only the
 * parts changed since that version was last translated, or the whole card once if it has no record of that.
 * queue: when the creator already has two translations running, wait for a slot instead of refusing.
 */
export async function startTranslateJob(userId: string, worldId: string, targetLang: string, opts: { update?: boolean; queue?: boolean } = {}): Promise<TranslateJob> {
  const loaded = await loadSource(userId, worldId);
  const quote = await scopedQuote(userId, loaded.source, loaded.copy, targetLang);
  if (quote.existingVariantId && !(opts.update && quote.updatable)) {
    throw new TranslateJobError("exists", "This card already has a version in that language", { variantId: quote.existingVariantId, updatable: quote.updatable });
  }
  if (quote.mode === "changes" && !quote.changes?.total) throw new TranslateJobError("nothing_changed", "Nothing changed since that version was last translated", { variantId: quote.existingVariantId });
  if (quote.balance < quote.quoteMushies) throw new TranslateJobError("insufficient_credits", "Not enough mushies", { quoteMushies: quote.quoteMushies, balance: quote.balance });
  const id = crypto.randomUUID();
  if (!(await kvSet(lockKey(worldId, targetLang), id, LOCK_TTL_S, true))) {
    const running = await kvGet(lockKey(worldId, targetLang));
    throw new TranslateJobError("running", "A translation into that language is already running", { jobId: running });
  }
  // At most MAX_RUNNING_PER_USER translations at once per creator: failed runs are free to them, so
  // this bounds what repeated failing runs can spend on the platform. Started together, the rest wait.
  const running = await takeRunningSlot(userId);
  if (!running && !opts.queue) {
    await kvDel(lockKey(worldId, targetLang));
    throw new TranslateJobError("too_many", "Too many translations running", { max: MAX_RUNNING_PER_USER });
  }
  // Hold the quote now, atomically (two jobs cannot both pass on the same balance); settle to the real cost at the end.
  // An update with nothing to translate (only removals) holds and costs nothing.
  let heldMushies = 0, addonHeld = 0;
  try {
    if (quote.quoteMushies > 0) {
      const before = await ensureWallet(userId);
      const d = await deductCredits(userId, quote.quoteMushies, `card-translate-hold:${id}`, `Card translation hold (${quote.sourceLang}→${quote.targetLang})`);
      heldMushies = d.creditsDeducted;
      // Read outside the wallet lock, so clamp: a refund can never move more than the hold into the purchased pile.
      addonHeld = Math.min(heldMushies, Math.max(0, before.addonBalance - d.newAddonBalance));
    }
  } catch (e) {
    await kvDel(lockKey(worldId, targetLang));
    if (running) await releaseRunningSlot(userId);
    if ((e as Error).message === "INSUFFICIENT_CREDITS") throw new TranslateJobError("insufficient_credits", "Not enough mushies", { quoteMushies: quote.quoteMushies, balance: quote.balance });
    throw e;
  }
  const job: TranslateJob = {
    id, userId, sourceWorldId: worldId, sourceLang: quote.sourceLang, targetLang: quote.targetLang,
    status: running ? "running" : "queued", step: running ? "glossary" : "queued", done: 0, total: 1, quoteMushies: quote.quoteMushies, heldMushies, addonHeld,
    attempts: running ? 1 : 0, startedAt: Date.now(), updatedAt: Date.now(), mode: quote.mode, scope: quote.scope,
    ...(quote.changes ? { changes: quote.changes } : {}),
    ...(quote.existingVariantId ? { updateVariantId: quote.existingVariantId } : {}),
  };
  if (!running) {
    await saveJob(job);
    await enqueue(userId, job);
    // A slot may have freed between the check above and now.
    await kickQueue(userId);
    return (await getTranslateJob(userId, id)) ?? job;
  }
  const token = crypto.randomUUID();
  await claimLease(id, token);
  await saveJob(job);
  void runTranslateJob(job, token);
  return job;
}

async function runTranslateJob(job: TranslateJob, token: string): Promise<void> {
  // Renew the lease (and show we are alive) every 20 s. Losing it means another instance resumed
  // this job: stop spending and write nothing.
  let lost = false;
  const heartbeat = setInterval(() => {
    void renewLease(job.id, token).then((ok) => { if (!ok) lost = true; else void saveJob(job); }).catch(() => {});
  }, HEARTBEAT_MS);
  heartbeat.unref?.();
  try {
    const { source, copy } = await loadSource(job.userId, job.sourceWorldId).catch(async (e) => {
      if (e instanceof TranslateJobError && e.code === "not_found") job.sourceName = "";
      throw e;
    });
    job.sourceName = source.name;
    // What changed since the version was last translated, read now: the creator may have edited since the quote.
    const plan = planUpdate(source, copy.schema as Record<string, any>, job.targetLang, job.updateVariantId ? await versionWorking(job.updateVariantId) : null);
    job.mode = plan.mode;
    if (plan.changes) job.changes = countOf(plan.changes)!;
    if (plan.changes && plan.changes.total === 0) {
      // Nothing to do (reverted since the quote): nothing written, nothing charged.
      await settleHold(job, 0, "Card translation refund (nothing changed)");
      Object.assign(job, { status: "succeeded", step: "done", variantId: job.updateVariantId, nothingChanged: true, chargedMushies: 0 });
      const [v] = await db.select({ name: worlds.name }).from(worlds).where(eq(worlds.id, job.updateVariantId!)).limit(1);
      job.variantName = v?.name ?? "";
      await saveJob(job);
      return;
    }
    // The job does exactly the work its hold was quoted for. The creator edited since (queued, or waiting on a
    // slot): fail and refund rather than translate more than was paid for; opening the update again re-quotes it.
    if (job.scope && scopeOf(plan) !== job.scope) throw new TranslateJobFailure("source_changed", "the original changed after the quote");
    const translate = plan.changes ? new Set(plan.changes.changed) : undefined;
    // Nothing held, nothing spent: a job with no hold never reaches the model.
    const held = (job.heldMushies ?? 0) > 0;
    const noModel: ChatFn = async () => { throw new TranslateJobFailure("model_error", "no hold for a model call"); };
    let lastSave = 0;
    const result = await translateCard(
      {
        name: source.name, description: source.description ?? "", extendedDescription: source.extendedDescription, announcement: source.announcement, schema: copy.schema as Record<string, any>, sourceLang: job.sourceLang, targetLang: job.targetLang,
        ...(translate ? { only: translate, glossarySeed: plan.glossarySeed, renameSeed: plan.renameSeed } : {}),
        // A version updated in full keeps the state words its saves hold (only a new version gets renamed words).
        decideRenames: !job.updateVariantId,
      },
      held ? cachedChat(job.id, platformChat(job.userId), () => !lost) : noModel,
      (step, done, total) => {
        job.step = step; job.done = done; job.total = total;
        if (!lost && (Date.now() - lastSave > 3000 || done === total)) { lastSave = Date.now(); void saveJob(job); }
      },
    );
    // A version with a quarter of its text still in the source language is not worth handing over:
    // fail (free) and say whether the model refused or simply errored, so the creator knows what retrying can do.
    const r = result.report;
    if (r.unitsTotal && (r.unitsMissing / r.unitsTotal > 0.25 || !result.name.trim())) {
      throw new TranslateJobFailure(r.unitsRefused * 2 >= r.unitsMissing ? "refused" : "model_error", `${r.unitsMissing}/${r.unitsTotal} texts missing (${r.unitsRefused} refused)`);
    }
    if (lost || !(await ownsLease(job.id, token))) throw new LeaseLost("another runner owns this job");

    // The version records what it now matches, so its next update translates only what changes after this.
    const record = translationSourceFor({ from: source.id, lang: job.targetLang, parts: plan.parts, untranslated: r.untranslatedParts, glossary: result.glossary, renamed: result.renamed });
    const translated = { ...result, schema: { ...result.schema, [TRANSLATION_SOURCE_KEY]: record } };
    let variant: { id: string; name: string; updatedAt: Date | null; held?: boolean; schema?: Record<string, any> };
    try {
      variant = job.updateVariantId
        ? await writeTranslatedUpdate(source, translated, job.targetLang, job.updateVariantId, translate ? { translate, stored: plan.stored ?? {}, storedVersion: plan.storedVersion } : null)
        : await createTranslatedVariant(source, copy, translated, job.targetLang);
    } catch (e) {
      throw new TranslateJobFailure("save_failed", (e as Error).message);
    }
    // Translated interface files lost their precompiled bundle; compile them on the server like any other write.
    // A held update is not the live row: the editor compiles it the way it compiles any held edit.
    if (!variant.held) stampCompiledLater({ id: variant.id, updatedAt: variant.updatedAt, schema: variant.schema ?? translated.schema });
    // No model call, no charge (mushiesFor rounds any cost up to 1).
    const charge = r.calls > 0 ? Math.min(job.heldMushies ?? 0, mushiesFor(r.costUsd)) : 0;
    const settledHere = await settleHold(job, charge, `Card translation (${job.sourceLang}→${job.targetLang}): ${source.name}`);
    if (!settledHere && charge > 0) {
      // The hold was settled elsewhere already: charge the real cost now, under its own reference.
      const late = await deductCreditsUpToBalance(job.userId, charge, `card-translate-late:${job.id}`, `Card translation (${job.sourceLang}→${job.targetLang}): ${source.name}`).catch(() => null);
      job.chargedMushies = late?.creditsDeducted ?? 0;
    }
    Object.assign(job, {
      status: "succeeded", step: "done", variantId: variant.id, variantName: variant.name,
      issues: r.issues, problems: r.problems, warnings: r.warnings,
      renamedWords: r.renamed.length, keptWords: r.keptWords.slice(0, 60),
    });
    await saveJob(job);
    await notifyFinished(job);
  } catch (e) {
    if (e instanceof LeaseLost || lost) {
      console.log(`[card-translate] job ${job.id}: another instance took it over, this run stops`);
      return;
    }
    const reason = e instanceof TranslateJobFailure ? e.reason
      : e instanceof TranslateJobError ? e.code
      : /refus/i.test(String((e as Error).message)) ? "refused" : "model_error";
    await finishFailed(job, reason, (e as Error).message);
  } finally {
    clearInterval(heartbeat);
    if (!lost) await releaseJob(job, token).catch(() => {});
  }
}

/** Same row create-variant writes, with the translated text: a draft the creator reviews and publishes. */
async function createTranslatedVariant(
  source: typeof worlds.$inferSelect,
  copy: Awaited<ReturnType<typeof resolveWorldCopyMaterial>>,
  t: { name: string; description: string; extendedDescription: string | null; announcement: string | null; schema: Record<string, any> },
  lang: CardLang,
) {
  const groupId = source.languageGroupId ?? crypto.randomUUID();
  return db.transaction(async (tx) => {
    if (!source.languageGroupId) await tx.update(worlds).set({ languageGroupId: groupId, updatedAt: new Date() }).where(eq(worlds.id, source.id));
    const sibling = await tx.select({ id: worlds.id }).from(worlds)
      .where(and(eq(worlds.languageGroupId, groupId), sql`coalesce(${worlds.language},'') = ${lang}`)).limit(1);
    const [row] = await tx.insert(worlds).values({
      creatorId: source.creatorId,
      name: t.name.slice(0, 200),
      description: t.description,
      extendedDescription: t.extendedDescription,
      announcement: t.announcement,
      schema: t.schema,
      retained: source.retained,
      // the translation keeps entry ids, so it keeps what its creator keeps for their club
      clubLocked: source.clubLocked,
      sealedContent: source.sealedContent,
      ...(source.sealedContent || source.retained ? { allowCustomApi: false } : {}),
      thumbnailUrl: copy.thumbnailUrl,
      tags: clampWorldTags(source.tags ?? []),
      language: lang,
      languageGroupId: groupId,
      variantLabel: null,
      isPrimaryVariant: sibling.length === 0,
      status: "draft",
      isPublished: false,
      isNsfw: copy.isNsfw ?? false,
      allowEdit: source.allowEdit ?? true,
      allowReviews: source.allowReviews ?? true,
      ageRating: copy.ageRating,
      blurCover: source.blurCover,
      visibility: source.visibility,
      galleryImages: source.galleryImages,
      approxTime: source.approxTime,
      totalTokens: estimateWorldCopyTokens(t.schema) || (t.schema.entries ?? []).reduce((s: number, e: any) => s + estimateTokens(e.content ?? ""), 0),
      turnTokens: estimateWorldTurnTokens(t.schema),
    }).returning();
    const refs = await tx.select({ assetId: assetReferences.assetId }).from(assetReferences).where(eq(assetReferences.worldId, source.id));
    if (refs.length) await tx.insert(assetReferences).values(refs.map((r) => ({ worldId: row!.id, assetId: r.assetId })));
    return { id: row!.id, name: row!.name, updatedAt: row!.updatedAt };
  });
}

/**
 * Refresh an existing language version with a fresh translation of the source, the way a Studio save
 * would: a published version gets it as a held update (players keep the live one until the creator
 * publishes it and it passes review); an unpublished one is overwritten. Either way the text it had
 * is kept as a version-history checkpoint first.
 *
 * incremental: only `translate` parts were translated; every other part is taken from the version as it is
 * at this moment (card-translate-parts.ts mergeUpdate), so edits the creator made there meanwhile stay.
 */
async function writeTranslatedUpdate(
  source: typeof worlds.$inferSelect,
  translated: VersionText,
  lang: CardLang,
  variantId: string,
  incremental: { translate: ReadonlySet<string>; stored: Record<string, string>; storedVersion?: number } | null,
) {
  return db.transaction(async (tx) => {
    const [target] = await tx.select().from(worlds).where(eq(worlds.id, variantId)).for("update").limit(1);
    if (!target || target.creatorId !== source.creatorId || target.id === source.id
      || !source.languageGroupId || target.languageGroupId !== source.languageGroupId || target.language !== lang
      || !isUpdatable(target, await isGroupOriginal(source, tx))) {
      throw new Error("the version to update changed during the translation");
    }
    const existing = target.status === "published" ? await getPendingEdit(target.id, tx) : null;
    const version = workingText(target, existing);
    // A whole-card refresh keeps the version's own title: it is how players already know it, and a fresh
    // title pass can drift (a test refresh turned "七日" into "4 days"). An update of what changed takes a
    // new title only when the original's title changed.
    const t = incremental ? mergeUpdate({ out: translated, version, translate: incremental.translate, stored: incremental.stored, storedVersion: incremental.storedVersion }) : { ...translated, name: version.name };
    const name = t.name.slice(0, 200);
    const schema: Record<string, any> = { ...t.schema, name };
    const working = existing ?? target;
    await captureEditCheckpoint(tx, target, {
      schema: working.schema as Record<string, unknown>,
      thumbnailUrl: working.thumbnailUrl ?? null,
      ageRating: working.ageRating ?? "all",
    });

    if (target.status === "published") {
      const plan = planMaterialHold({
        worldId: target.id,
        creatorId: target.creatorId,
        live: { schema: target.schema, thumbnailUrl: target.thumbnailUrl, ageRating: target.ageRating ?? "all", languageGroupId: target.languageGroupId, updatedAt: target.updatedAt },
        proposedSchema: schema,
        liveMetadata: versionMetadata(target),
        proposedMetadata: versionMetadata({ ...target, ...existing?.metadata, name, description: t.description, announcement: t.announcement }),
        proposedThumbnailUrl: existing ? existing.thumbnailUrl ?? null : target.thumbnailUrl,
        proposedAgeRating: existing?.ageRating ?? target.ageRating ?? "all",
        existing: existing ? { ...existing, status: "draft" } : null,
      });
      // A submitted update goes back to draft: what is in review is no longer the latest.
      if (existing?.status === "pending") {
        await tx.update(worldReviewSubmissions)
          .set({ decision: "withdrawn", decidedBy: target.creatorId, decidedAt: new Date() })
          .where(and(eq(worldReviewSubmissions.worldId, target.id), eq(worldReviewSubmissions.decision, "pending"), eq(worldReviewSubmissions.submissionType, "edit")));
      }
      await applyHoldPlan(plan, tx);
      // The long description is not held (same as a Studio save): it changes on the live row.
      // The club's marks are no part of review: they go on the live row, the same as the source's (ids are kept).
      const [row] = await tx.update(worlds).set({ extendedDescription: t.extendedDescription, clubLocked: source.clubLocked, updatedAt: new Date() }).where(eq(worlds.id, target.id)).returning();
      return { id: row!.id, name, updatedAt: row!.updatedAt, held: !!plan.upsert, schema };
    }

    const [row] = await tx.update(worlds).set({
      name,
      description: t.description,
      extendedDescription: t.extendedDescription,
      announcement: t.announcement,
      schema,
      totalTokens: estimateWorldCopyTokens(schema) || (schema.entries ?? []).reduce((s: number, e: any) => s + estimateTokens(e.content ?? ""), 0),
      turnTokens: estimateWorldTurnTokens(schema),
      clubLocked: source.clubLocked,
      updatedAt: new Date(),
    }).where(eq(worlds.id, target.id)).returning();
    return { id: row!.id, name: row!.name, updatedAt: row!.updatedAt, schema };
  });
}

// ---------------------------------------------------------------------------
// assistant / MCP tool

/** How an update's scope reads to the assistant. */
function scopeNote(q: { mode: TranslateMode; changes: ChangeCount | null }): string {
  if (q.mode === "changes") return q.changes?.total ? `Only what changed since that version was last translated: ${q.changes.total} part(s) (${q.changes.changed} edited, ${q.changes.added} new, ${q.changes.removed} removed). Unchanged parts keep their current translation, hand edits included; a part the creator edited in that version and that also changed here takes the new translation.` : "Nothing changed since that version was last translated.";
  if (q.mode === "full") return "That version has no record of what it was translated from (made before updates tracked changes), so this once the whole card is translated; later updates translate only what changed.";
  return "";
}

export async function runTranslateCardTool(userId: string, worldId: string, args: Record<string, unknown>): Promise<{ ok: boolean; result?: unknown; error?: string }> {
  try {
    if (typeof args.jobId === "string" && args.jobId) {
      const job = await getTranslateJob(userId, args.jobId);
      if (!job) return { ok: false, error: "No such translation job." };
      return { ok: true, result: {
        status: job.status, step: job.step, progress: `${job.done}/${job.total}`, language: job.targetLang,
        ...(job.status === "succeeded" && job.nothingChanged ? { note: "Nothing had changed by the time it ran: nothing was written or charged." } : {}),
        ...(job.status === "succeeded" && !job.nothingChanged ? { variantId: job.variantId, name: job.variantName, chargedMushies: job.chargedMushies, problems: (job.problems ?? []).slice(0, 30).map((p) => ({ kind: p.kind, field: p.field, where: p.where })), ...(job.keptWords?.length ? { keptWords: job.keptWords.map((k) => k.term), keptWordsNote: "Shown to players and checked by the card's rules or code, so they stay in the original until every place that uses them is changed together." } : {}), note: "A draft. Tell the creator; they open it from the language menu, check it and publish it. You can fix the listed issues with variant: \"" + job.targetLang + "\" on the write tools." } : {}),
        ...(job.status === "failed" ? { error: job.error, charged: 0, meaning: FAIL_MEANING[job.error as TranslateFailReason] ?? FAIL_MEANING.model_error } : {}),
        ...(job.status === "running" ? { note: "Usually 3-10 minutes. Check again later; do not start it again." } : {}),
        ...(job.status === "queued" ? { note: `Waiting: at most ${MAX_RUNNING_PER_USER} translations run at once, and it starts by itself when one finishes. Do not start it again.` } : {}),
      } };
    }
    const language = String(args.language ?? "");
    if (language === "all") {
      if (args.confirm !== true) {
        const all = await quoteAllTranslations(userId, worldId);
        if (!all.items.length) return { ok: true, result: { note: "This card has no other language versions to update. To make one, call with a single language." } };
        return { ok: true, result: {
          languages: all.items.map((q) => ({ language: q.targetLang, ...(q.updatable ? { scope: scopeNote(q) || undefined, priceMushies: willRun(q) ? `about ${q.estimateMushies}, at most ${q.quoteMushies}` : 0 } : { skipped: "cannot be updated from here (this is not the original, or its first publish is in review)" }) })),
          totalMushies: `about ${all.totalEstimate}, at most ${all.totalQuote}`, balance: all.balance,
          note: `Nothing has run. Ask the creator; call again with confirm: true once they agree. At most ${all.maxRunning} run at once; the rest wait and start by themselves.`,
        } };
      }
      const { jobs, skipped } = await startAllTranslations(userId, worldId);
      return { ok: true, result: {
        jobs: jobs.map((j) => ({ language: j.targetLang, jobId: j.id, status: j.status, maxMushies: j.quoteMushies })), skipped,
        note: "Started. Each language is its own job; check each with its jobId. Waiting ones start by themselves.",
      } };
    }
    if (args.confirm !== true) {
      const q = await quoteTranslation(userId, worldId, language);
      if (q.existingVariantId && !(args.update === true && q.updatable)) return { ok: true, result: { exists: true, variantId: q.existingVariantId, note: q.updatable
        ? `This card already has a version in that language. To bring it up to date with this card after edits, call again with update: true. ${scopeNote(q)} For small fixes, edit it with variant instead.`
        : "This card already has a version in that language and it cannot be refreshed from here (it is the original, or its first publish is in review); edit it with variant instead." } };
      if (q.mode === "changes" && !q.changes?.total) return { ok: true, result: { updates: q.existingVariantId, nothingChanged: true, note: "Nothing changed since that version was last translated, so there is nothing to update and nothing to pay." } };
      return { ok: true, result: { ...(q.existingVariantId ? { updates: q.existingVariantId, scope: scopeNote(q) || undefined } : {}), priceMushies: `about ${q.estimateMushies}, at most ${q.quoteMushies}`, balance: q.balance, from: q.sourceLang, to: q.targetLang, note: "Nothing has run. Ask the creator; call again with confirm: true once they agree." } };
    }
    const job = await startTranslateJob(userId, worldId, language, { update: args.update === true });
    return { ok: true, result: { jobId: job.id, status: job.status, maxMushies: job.quoteMushies, note: "Started. It takes a few minutes; check with jobId." } };
  } catch (e) {
    if (e instanceof TranslateJobError) return { ok: false, error: `${e.message}${e.extra ? ` ${JSON.stringify(e.extra)}` : ""}` };
    return { ok: false, error: "Translation failed to start." };
  }
}
