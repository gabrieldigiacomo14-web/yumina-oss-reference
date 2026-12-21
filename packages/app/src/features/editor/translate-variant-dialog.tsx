import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { useRouter } from "@tanstack/react-router";
import { AlertTriangle, Check, ChevronLeft, Clock, Languages, Loader2, WifiOff, X } from "lucide-react";
import { LANGUAGE_OPTIONS } from "@/lib/languages";
import { useEditorStore } from "@/stores/editor";

const apiBase = import.meta.env.VITE_API_URL || "";
/** Languages the translator supports (server: CARD_TRANSLATE_LANGS). */
export const AI_TRANSLATE_LANGS = ["en", "zh", "es", "ko", "id", "ru"] as const;
const JOB_KEY = (worldId: string) => `yumina:translate-job:${worldId}`;
const BATCH_KEY = (worldId: string) => `yumina:translate-batch:${worldId}`;

/** new: a version that does not exist yet; full: the whole card once (no record of the last translation); changes: only what changed. */
type Mode = "new" | "full" | "changes";
interface Changes { total: number; changed: number; added: number; removed: number }
interface Quote { targetLang: string; estimateMushies: number; quoteMushies: number; balance: number; existingVariantId: string | null; updatable?: boolean; mode?: Mode; changes?: Changes | null }
interface AllQuote { items: Quote[]; totalEstimate: number; totalQuote: number; balance: number; maxRunning: number }
type ProblemKind = "missing" | "refused" | "untranslated" | "placeholders" | "duplicate" | "too_short" | "state_value" | "interface_kept";
type ProblemField = "title" | "description" | "opening" | "entry" | "variable" | "behavior" | "interface" | "situation" | "media" | "settings";
interface Problem { kind: ProblemKind; field: ProblemField; where: string }
interface Job {
  id: string; status: "queued" | "running" | "succeeded" | "failed"; step: string; done: number; total: number;
  targetLang: string; quoteMushies: number; chargedMushies?: number; variantId?: string; variantName?: string; updateVariantId?: string;
  problems?: Problem[]; error?: string; nothingChanged?: boolean;
  /** Words the card shows and its rules or code check, kept as written (card-translate-rename.ts on the server). */
  keptWords?: Array<{ term: string; why: string }>;
}
/** A failed request, as a key under translate.error plus what the message needs. */
interface RequestError { code: string; values?: Record<string, unknown>; variantId?: string; jobId?: string }

const PROBLEM_ORDER: ProblemKind[] = ["refused", "missing", "state_value", "interface_kept", "untranslated", "placeholders", "too_short", "duplicate"];
const KNOWN_ERRORS = new Set(["network", "unauthorized", "rate_limited", "not_found", "bad_language", "no_source_language", "same_language", "exists", "insufficient_credits", "unavailable", "running", "too_many", "nothing_changed"]);
const KNOWN_FAILS = new Set(["interrupted", "refused", "model_error", "save_failed", "not_found", "unavailable", "source_changed"]);

function readStoredJob(worldId: string): string | null {
  try { return localStorage.getItem(JOB_KEY(worldId)); } catch { return null; }
}
function storeJob(worldId: string, jobId: string | null) {
  try { if (jobId) localStorage.setItem(JOB_KEY(worldId), jobId); else localStorage.removeItem(JOB_KEY(worldId)); } catch { /* per-viewer convenience only */ }
}
function readStoredBatch(worldId: string): string[] | null {
  try { const v = JSON.parse(localStorage.getItem(BATCH_KEY(worldId)) ?? "null"); return Array.isArray(v) && v.length ? v.filter((x) => typeof x === "string") : null; } catch { return null; }
}
function storeBatch(worldId: string, ids: string[] | null) {
  try { if (ids?.length) localStorage.setItem(BATCH_KEY(worldId), JSON.stringify(ids)); else localStorage.removeItem(BATCH_KEY(worldId)); } catch { /* per-viewer convenience only */ }
}
/** Whether an update quote has something to do (a version with nothing changed has not). */
const hasWork = (q: Quote) => q.mode !== "changes" || (q.changes?.total ?? 0) > 0;

/** One place that turns every way a call can fail into a known error code. */
async function request<T>(url: string, init?: RequestInit): Promise<{ data: T } | { error: RequestError }> {
  let res: Response;
  try { res = await fetch(url, { credentials: "include", ...init }); } catch { return { error: { code: "network" } }; }
  let body: any = null;
  try { body = await res.json(); } catch { /* an HTML error page or an empty body */ }
  if (res.ok && body?.data) return { data: body.data as T };
  if (res.status === 401) return { error: { code: "unauthorized" } };
  if (res.status === 429) return { error: { code: "rate_limited" } };
  const code = typeof body?.code === "string" && KNOWN_ERRORS.has(body.code) ? body.code : res.status >= 500 ? "unavailable" : "unknown";
  return { error: { code, values: { need: body?.quoteMushies, balance: body?.balance != null ? Math.floor(body.balance) : undefined }, variantId: body?.variantId, jobId: body?.jobId } };
}

/**
 * "AI 翻译成…": pick a language, see the likely and the maximum price, run the translation in
 * the background, open the draft it creates. Closing the dialog does not stop the job; reopening
 * it picks the job back up. Every failure says what happened and that nothing was charged.
 *
 * Updating a language that already has a version translates only what changed in this card since that
 * version was last translated, and says how many places that is. "Update all language versions" does the
 * same for every version at once: each language with its count and price, one total, two running at a time.
 *
 * The version list's "needs update" mark opens it on one language (startLanguage) with the original as
 * worldId, whichever version is open in the editor. A version updated while it is open takes the new text
 * in as it lands.
 */
export function TranslateVariantDialog({ open, onClose, worldId, currentLanguage, existingLanguages, destination, onChangeLanguage, startAll = false, startLanguage }: {
  open: boolean;
  onClose: () => void;
  /** The card translated from: the open one, or the original when a version's update was asked for. */
  worldId: string;
  currentLanguage: string | null;
  existingLanguages: ReadonlySet<string>;
  destination: "/app/worlds/$worldId/edit" | "/app/studio/$worldId";
  /** Opens the editor's own "change language" picker (for a card with no or an unsupported language). */
  onChangeLanguage?: () => void;
  /** Open on every language version's changes and price instead of the language picker. */
  startAll?: boolean;
  /** Open on this language's changes and price instead of the language picker. */
  startLanguage?: string;
}) {
  const { t } = useTranslation("editor");
  const { t: tc } = useTranslation("common");
  const router = useRouter();
  const ref = useRef<HTMLDivElement>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [job, setJob] = useState<Job | null>(null);
  const [allQuote, setAllQuote] = useState<AllQuote | null>(null);
  /** The jobs of an all-languages run, in the order they were started. */
  const [batch, setBatch] = useState<Job[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RequestError | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);
  /** The language whose price is being fetched straight after opening (startLanguage). */
  const [opening, setOpening] = useState<string | null>(null);
  const openWorldId = useEditorStore((s) => s.serverWorldId);
  // An update that landed on the version open in this editor: read it in, the way a write from anywhere
  // else arrives (unsaved edits survive the merge). Once per job.
  const merged = useRef(new Set<string>());
  const landed = useCallback((j: Job) => {
    if (j.status !== "succeeded" || j.nothingChanged || !j.variantId || merged.current.has(j.id)) return;
    const editor = useEditorStore.getState();
    if (j.variantId !== editor.serverWorldId) return;
    merged.current.add(j.id);
    void editor.refreshWorldSchema();
  }, []);

  const sourceSupported = !!currentLanguage && (AI_TRANSLATE_LANGS as readonly string[]).includes(currentLanguage);
  // Languages that already have a version stay pickable: from the original, picking one refreshes it.
  const choices = LANGUAGE_OPTIONS.filter((l) => (AI_TRANSLATE_LANGS as readonly string[]).includes(l.code) && l.code !== currentLanguage);
  const versionCount = choices.filter((l) => existingLanguages.has(l.code)).length;

  const poll = useCallback(async (jobId: string) => {
    const r = await request<Job>(`${apiBase}/api/worlds/${worldId}/translate/jobs/${jobId}`);
    if ("error" in r) {
      // A dropped connection does not stop the job on the server: keep polling and say so.
      if (r.error.code === "network" || r.error.code === "unavailable") { setConnectionLost(true); return; }
      // A remembered job that has expired (24 h) or never existed: forget it quietly and show the picker.
      storeJob(worldId, null);
      setJob(null);
      if (r.error.code === "unauthorized") setError(r.error);
      return;
    }
    setConnectionLost(false);
    setJob(r.data);
    // A finished job stays remembered until the creator acts on it (open / try again): it may
    // finish while the dialog is closed, and reopening should still show what it cost and what to check.
    if (r.data.status === "succeeded") { void useEditorStore.getState().loadVariants(); landed(r.data); }
  }, [worldId, landed]);

  const pollBatch = useCallback(async (ids: string[]) => {
    const results = await Promise.all(ids.map((id) => request<Job>(`${apiBase}/api/worlds/${worldId}/translate/jobs/${id}`)));
    if (results.some((r) => "error" in r && (r.error.code === "network" || r.error.code === "unavailable"))) { setConnectionLost(true); return; }
    setConnectionLost(false);
    const jobs = results.flatMap((r) => ("data" in r ? [r.data] : []));
    // Expired (24 h) or never existed: forget the run and show the picker.
    if (!jobs.length) { storeBatch(worldId, null); setBatch(null); return; }
    setBatch(jobs);
    if (jobs.some((j) => j.status === "succeeded")) void useEditorStore.getState().loadVariants();
    jobs.forEach(landed);
  }, [worldId, landed]);

  // The parent passes a fresh onClose each render; reading it through a ref keeps the
  // open-effect below from re-running (and resetting the dialog) on every render.
  const onCloseRef = useRef(onClose);
  // Closing after a finished job has been shown forgets it, so the next open starts fresh.
  const jobRef = useRef<Job | null>(null);
  jobRef.current = job;
  const batchRef = useRef<Job[] | null>(null);
  batchRef.current = batch;
  const startAllRef = useRef(startAll);
  startAllRef.current = startAll;
  const startLanguageRef = useRef(startLanguage);
  startLanguageRef.current = startLanguage;
  const pickRef = useRef<(lang: string) => Promise<void>>(async () => {});
  const pickAllRef = useRef<() => Promise<void>>(async () => {});
  onCloseRef.current = () => {
    if (jobRef.current && jobRef.current.status !== "running") storeJob(worldId, null);
    if (batchRef.current && batchRef.current.every((j) => j.status === "succeeded" || j.status === "failed")) storeBatch(worldId, null);
    onClose();
  };

  // Reopening picks up a job that is still running (or just finished) for this card.
  useEffect(() => {
    if (!open) return;
    setError(null);
    setConnectionLost(false);
    setAllQuote(null);
    const storedBatch = readStoredBatch(worldId);
    const stored = readStoredJob(worldId);
    if (storedBatch) { setJob(null); setQuote(null); void pollBatch(storedBatch); }
    else if (stored) { setBatch(null); void poll(stored); }
    else {
      setJob(null); setQuote(null); setBatch(null);
      const lang = startLanguageRef.current;
      if (lang) { setOpening(lang); void pickRef.current(lang).finally(() => setOpening(null)); }
      else if (startAllRef.current) void pickAllRef.current();
    }
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !e.defaultPrevented) { e.preventDefault(); onCloseRef.current(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, worldId, poll, pollBatch]);

  // Closed, a job is left to itself, except one that is rewriting the version open here: that one is
  // followed to the end so the editor takes the new text in.
  const followClosed = !!job?.updateVariantId && job.updateVariantId === openWorldId;
  useEffect(() => {
    if (job?.status !== "running" || (!open && !followClosed)) return;
    const timer = setInterval(() => void poll(job.id), 4000);
    return () => clearInterval(timer);
  }, [open, followClosed, job, poll]);

  const batchActive = !!batch?.some((j) => j.status === "queued" || j.status === "running");
  useEffect(() => {
    if (!open || !batch || !batchActive) return;
    const ids = batch.map((j) => j.id);
    const timer = setInterval(() => void pollBatch(ids), 4000);
    return () => clearInterval(timer);
  }, [open, batch, batchActive, pollBatch]);

  const pick = async (lang: string) => {
    setBusy(true); setError(null);
    try {
      const r = await request<Quote>(`${apiBase}/api/worlds/${worldId}/translate/quote?language=${lang}`);
      if ("error" in r) setError(r.error); else setQuote(r.data);
    } finally { setBusy(false); }
  };
  pickRef.current = pick;

  const pickAll = async () => {
    setBusy(true); setError(null);
    try {
      const r = await request<AllQuote>(`${apiBase}/api/worlds/${worldId}/translate/quote-all`);
      if ("error" in r) setError(r.error); else setAllQuote(r.data);
    } finally { setBusy(false); }
  };
  pickAllRef.current = pickAll;

  const startAllLanguages = async () => {
    if (!allQuote) return;
    setBusy(true); setError(null);
    try {
      const editor = useEditorStore.getState();
      if (editor.isDirty && !(await editor.saveDraft())) { setError({ code: "save_first" }); return; }
      const r = await request<{ jobs: Job[]; skipped: Array<{ targetLang: string; reason: string; jobId?: string }> }>(`${apiBase}/api/worlds/${worldId}/translate/all`, { method: "POST" });
      if ("error" in r) { setError(r.error); return; }
      // A language already being translated (another tab, the assistant) is followed rather than started again.
      const ids = [...r.data.jobs.map((j) => j.id), ...r.data.skipped.flatMap((x) => (x.reason === "running" && x.jobId ? [x.jobId] : []))];
      if (!ids.length) { void pickAll(); return; }
      storeBatch(worldId, ids);
      setAllQuote(null);
      setBatch(r.data.jobs);
      void pollBatch(ids);
    } finally { setBusy(false); }
  };

  const start = async () => {
    if (!quote) return;
    setBusy(true); setError(null);
    try {
      // Translate what is saved: unsaved edits in the editor would otherwise be left out.
      const editor = useEditorStore.getState();
      if (editor.isDirty && !(await editor.saveDraft())) { setError({ code: "save_first" }); return; }
      const r = await request<Job>(`${apiBase}/api/worlds/${worldId}/translate`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ language: quote.targetLang, ...(quote.existingVariantId ? { update: true } : {}) }),
      });
      if ("error" in r) {
        // Already running (another tab, or the assistant): follow that run instead of failing.
        if (r.error.code === "running" && r.error.jobId) { storeJob(worldId, r.error.jobId); void poll(r.error.jobId); return; }
        setError(r.error);
        return;
      }
      storeJob(worldId, r.data.id);
      setJob(r.data);
    } finally { setBusy(false); }
  };

  const openVariant = (id: string) => {
    storeJob(worldId, null);
    onCloseRef.current();
    // Already open: its new text came in when the job finished (see landed).
    if (id === useEditorStore.getState().serverWorldId) return;
    router.navigate({ to: destination, params: { worldId: id } });
  };
  const reset = () => { storeJob(worldId, null); storeBatch(worldId, null); setJob(null); setQuote(null); setBatch(null); setAllQuote(null); setError(null); };

  if (!open) return null;
  const langLabel = (code: string) => LANGUAGE_OPTIONS.find((l) => l.code === code)?.label ?? code;
  const stepLabel = (j: Job) => {
    const name = t(`translate.step.${j.step}`, j.step);
    return j.total > 1 && j.step !== "done" ? `${name} ${j.done}/${j.total}` : name;
  };
  const errorText = (e: RequestError) =>
    e.code === "save_first" ? t("variantBar.saveFirst")
      : t(`translate.error.${KNOWN_ERRORS.has(e.code) ? e.code : "unknown"}`, { ...(e.values ?? {}), defaultValue: t("translate.error.unknown") });
  const where = (p: Problem) => (p.where ? t("translate.where", { field: t(`translate.field.${p.field}`), name: p.where }) : t(`translate.field.${p.field}`));
  const grouped = PROBLEM_ORDER
    .map((kind) => ({ kind, items: [...new Set((job?.problems ?? []).filter((p) => p.kind === kind).map(where))] }))
    .filter((g) => g.items.length);
  const problemCount = grouped.reduce((n, g) => n + g.items.length, 0);
  const keptWords = [...new Set((job?.keptWords ?? []).map((k) => k.term))];

  // Rendered into <body>, but React still bubbles its events up the component tree to whatever opened it (the
  // phone ⋯ sheet's language row, 12/1): stop them at the dialog's edge so a tap in here never reaches the sheet.
  const stop = (e: React.SyntheticEvent) => e.stopPropagation();
  // Before a job starts, the price can be stepped back from to pick another language.
  const canStepBack = !job && !batch && (!!quote || !!allQuote);
  /** What an update of one language involves, in a few words (the all-languages rows). */
  const scopeText = (q: Quote) => !q.updatable ? t("translate.notUpdatable")
    : q.mode === "changes" ? (q.changes?.total ? t("translate.changes", { count: q.changes.total }) : t("translate.noChanges"))
    : t("translate.wholeCard");
  const rowStatus = (j: Job) => j.status === "queued" ? t("translate.queued")
    : j.status === "running" ? stepLabel(j)
    : j.status === "failed" ? t("translate.failedRow")
    : j.nothingChanged ? t("translate.noChanges")
    : t("translate.doneRow", { count: j.chargedMushies ?? 0 });
  const allRuns = allQuote?.items.filter((q) => q.updatable && hasWork(q)) ?? [];
  return createPortal(
    <div className="contents" onClick={stop} onPointerDown={stop} onPointerUp={stop} onMouseDown={stop} onTouchStart={stop} onTouchEnd={stop}>
      <div className="fixed inset-0 z-50 modal-backdrop" aria-hidden />
      {/* A tap beside the card closes it: this layer covers the backdrop, so it is the one that hears the tap. */}
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={(e) => { if (e.target === e.currentTarget) onCloseRef.current(); }}>
        <div ref={ref} role="dialog" aria-modal="true" aria-label={t("translate.title")} tabIndex={-1}
          className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-2xl border border-border bg-card p-6 shadow-2xl outline-none">
          <div className="-mr-2 -mt-2 mb-4 flex items-center gap-1">
            {canStepBack && (
              <button type="button" onClick={() => { setQuote(null); setAllQuote(null); setError(null); }} aria-label={tc("action.back")} title={tc("action.back")}
                className="-ml-2 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
                <ChevronLeft className="h-5 w-5" />
              </button>
            )}
            <h2 className="min-w-0 flex-1 text-lg font-semibold text-foreground">
              {batch || allQuote ? t("translate.updateAll") : job ? t("translate.titleTo", { language: langLabel(job.targetLang) }) : quote ? t("translate.titleTo", { language: langLabel(quote.targetLang) }) : opening ? t("translate.titleTo", { language: langLabel(opening) }) : t("translate.title")}
            </h2>
            <button type="button" onClick={() => onCloseRef.current()} aria-label={tc("action.close")} title={tc("action.close")}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground">
              <X className="h-5 w-5" />
            </button>
          </div>

          {!job && !quote && !allQuote && !batch && opening && (
            <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
          )}

          {!job && !quote && !allQuote && !batch && !opening && (
            !sourceSupported ? (
              <div className="space-y-3">
                <p className="text-sm text-muted-foreground">{t("translate.error.no_source_language")}</p>
                {onChangeLanguage && (
                  <button type="button" onClick={() => { onClose(); onChangeLanguage(); }} className="w-full rounded-xl border border-border p-3 text-sm hover:bg-accent">
                    {t("translate.changeLanguage")}
                  </button>
                )}
              </div>
            ) : choices.length ? (
              <div className="space-y-3">
              {versionCount >= 2 && (
                <button type="button" disabled={busy} onClick={() => void pickAll()}
                  className="flex w-full items-center gap-2.5 rounded-xl border border-border p-3 text-left transition-colors hover:bg-accent disabled:opacity-50">
                  <Languages className="h-4 w-4 shrink-0 text-primary" />
                  <span className="min-w-0 flex-1 text-sm font-medium text-foreground">{t("translate.updateAll")}</span>
                  {busy && <Loader2 className="h-4 w-4 shrink-0 animate-spin" />}
                </button>
              )}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {choices.map((lang) => (
                  <button key={lang.code} type="button" disabled={busy} onClick={() => void pick(lang.code)}
                    className="flex min-w-0 items-center gap-2 rounded-xl border border-border p-2.5 transition-colors hover:bg-accent disabled:opacity-50">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10 text-xs font-bold">{lang.short}</span>
                    <span className="min-w-0 text-left">
                      <span className="block text-sm font-medium text-foreground">{lang.label}</span>
                      {existingLanguages.has(lang.code) && <span className="block text-[11px] text-muted-foreground">{t("translate.updateTag")}</span>}
                    </span>
                  </button>
                ))}
              </div>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">{t("translate.noneLeft")}</p>
            )
          )}

          {!job && quote && (
            quote.existingVariantId && !quote.updatable ? (
              <button type="button" onClick={() => openVariant(quote.existingVariantId!)} className="w-full rounded-xl border border-border p-3 text-sm hover:bg-accent">
                {t("translate.alreadyExists")}
              </button>
            ) : !hasWork(quote) ? (
              <div className="space-y-3">
                <p className="flex items-center gap-2 rounded-xl border border-border px-4 py-3 text-sm text-foreground"><Check className="h-4 w-4 shrink-0 text-primary" />{t("translate.nothingChanged")}</p>
                {quote.existingVariantId !== openWorldId && (
                  <button type="button" onClick={() => openVariant(quote.existingVariantId!)} className="w-full rounded-xl p-2 text-xs text-muted-foreground hover:text-foreground">
                    {t("translate.openExisting")}
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {quote.existingVariantId && (
                  <div className="flex items-baseline justify-between rounded-xl border border-border px-4 py-3">
                    <span className="text-sm text-muted-foreground">{t("translate.changesLabel")}</span>
                    <span className="text-sm font-semibold text-foreground">{scopeText(quote)}</span>
                  </div>
                )}
                <div className="flex items-baseline justify-between rounded-xl border border-border px-4 py-3">
                  <span className="text-sm text-muted-foreground">{t("translate.price")}</span>
                  <span className="text-right"><span className="block text-sm font-semibold text-foreground">{t("translate.about", { count: quote.estimateMushies })}</span><span className="block text-xs text-muted-foreground">{t("translate.atMost", { count: quote.quoteMushies })}</span></span>
                </div>
                <div className="flex items-baseline justify-between px-1 text-xs text-muted-foreground">
                  <span>{t("translate.balance")}</span><span>{Math.floor(quote.balance).toLocaleString()}</span>
                </div>
                <button type="button" disabled={busy || quote.balance < quote.quoteMushies} onClick={() => void start()}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary p-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                  {quote.balance < quote.quoteMushies ? t("translate.notEnough") : quote.existingVariantId ? t("translate.updateStart", { language: langLabel(quote.targetLang) }) : t("translate.start")}
                </button>
                {quote.existingVariantId && quote.existingVariantId !== openWorldId && (
                  <button type="button" onClick={() => openVariant(quote.existingVariantId!)} className="w-full rounded-xl p-2 text-xs text-muted-foreground hover:text-foreground">
                    {t("translate.openExisting")}
                  </button>
                )}
              </div>
            )
          )}

          {allQuote && !batch && (
            <div className="space-y-3">
              <ul className="divide-y divide-border rounded-xl border border-border">
                {allQuote.items.map((q) => (
                  <li key={q.targetLang} className="flex items-baseline justify-between gap-3 px-4 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">{langLabel(q.targetLang)}</span>
                      <span className="block text-xs text-muted-foreground">{scopeText(q)}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm text-foreground">{q.updatable && hasWork(q) ? t("translate.about", { count: q.estimateMushies }) : "–"}</span>
                  </li>
                ))}
              </ul>
              <div className="flex items-baseline justify-between rounded-xl border border-border px-4 py-3">
                <span className="text-sm text-muted-foreground">{t("translate.total")}</span>
                <span className="text-right"><span className="block text-sm font-semibold text-foreground">{t("translate.about", { count: allQuote.totalEstimate })}</span><span className="block text-xs text-muted-foreground">{t("translate.atMost", { count: allQuote.totalQuote })}</span></span>
              </div>
              <div className="flex items-baseline justify-between px-1 text-xs text-muted-foreground">
                <span>{t("translate.balance")}</span><span>{Math.floor(allQuote.balance).toLocaleString()}</span>
              </div>
              {allRuns.length > 0 ? (
                <>
                  <button type="button" disabled={busy || allQuote.balance < allQuote.totalQuote} onClick={() => void startAllLanguages()}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary p-3 text-sm font-semibold text-primary-foreground disabled:opacity-50">
                    {busy && <Loader2 className="h-4 w-4 animate-spin" />}
                    {allQuote.balance < allQuote.totalQuote ? t("translate.notEnough") : t("translate.startAll", { count: allRuns.length })}
                  </button>
                </>
              ) : (
                <p className="flex items-center gap-2 px-1 text-sm text-foreground"><Check className="h-4 w-4 shrink-0 text-primary" />{t("translate.allUpToDate")}</p>
              )}
            </div>
          )}

          {batch && (
            <div className="space-y-3">
              <ul className="divide-y divide-border rounded-xl border border-border">
                {batch.map((j) => (
                  <li key={j.id} className="flex items-center justify-between gap-3 px-4 py-2.5">
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-foreground">{langLabel(j.targetLang)}</span>
                      <span className={`flex items-center gap-1.5 text-xs ${j.status === "failed" ? "text-destructive" : "text-muted-foreground"}`}>
                        {j.status === "queued" && <Clock className="h-3 w-3" />}
                        {j.status === "running" && <Loader2 className="h-3 w-3 animate-spin text-primary" />}
                        {j.status === "succeeded" && <Check className="h-3 w-3 text-primary" />}
                        {rowStatus(j)}
                      </span>
                    </span>
                    {j.status === "succeeded" && j.variantId && !j.nothingChanged && j.variantId !== openWorldId && (
                      <button type="button" onClick={() => openVariant(j.variantId!)} className="shrink-0 rounded-lg border border-border px-2.5 py-1 text-xs hover:bg-accent">{t("translate.open")}</button>
                    )}
                  </li>
                ))}
              </ul>
              {connectionLost ? (
                <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400"><WifiOff className="h-3.5 w-3.5" />{t("translate.connectionLost")}</p>
              ) : batchActive ? (
                <p className="text-xs text-muted-foreground">{t("translate.keepsRunning")}</p>
              ) : (
                <button type="button" onClick={reset} className="w-full rounded-xl border border-border p-3 text-sm hover:bg-accent">{t("translate.backToLanguages")}</button>
              )}
              {batch.some((j) => j.status === "queued") && <p className="text-xs text-muted-foreground">{t("translate.queueNote", { max: 2 })}</p>}
            </div>
          )}

          {job?.status === "running" && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-sm text-foreground">
                <Loader2 className="h-4 w-4 animate-spin text-primary" />{stepLabel(job)}
              </div>
              {connectionLost ? (
                <p className="flex items-center gap-1.5 text-xs text-amber-600 dark:text-amber-400"><WifiOff className="h-3.5 w-3.5" />{t("translate.connectionLost")}</p>
              ) : (
                <p className="text-xs text-muted-foreground">{t("translate.keepsRunning")}</p>
              )}
            </div>
          )}

          {job?.status === "succeeded" && job.nothingChanged && (
            <p className="flex items-center gap-2 text-sm text-foreground"><Check className="h-4 w-4 text-primary" />{t("translate.nothingDone")}</p>
          )}

          {job?.status === "succeeded" && job.variantId && !job.nothingChanged && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-sm text-foreground">
                <Check className="h-4 w-4 text-primary" />{t(job.updateVariantId ? "translate.doneUpdate" : "translate.doneDraft", { count: job.chargedMushies ?? 0 })}
              </div>
              {problemCount > 0 && (
                <details className="rounded-xl border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-xs">
                  <summary className="flex cursor-pointer items-center gap-1.5 text-amber-600 dark:text-amber-400">
                    <AlertTriangle className="h-3.5 w-3.5" />{t("translate.issues", { count: problemCount })}
                  </summary>
                  <div className="mt-2 space-y-2">
                    {grouped.map((g) => (
                      <div key={g.kind}>
                        <p className="text-foreground/90">{t(`translate.problem.${g.kind}`)}</p>
                        <p className="text-muted-foreground">{g.items.slice(0, 8).join(t("translate.listSep"))}{g.items.length > 8 ? ` +${g.items.length - 8}` : ""}</p>
                      </div>
                    ))}
                  </div>
                </details>
              )}
              {keptWords.length > 0 && (
                <div className="space-y-1 rounded-xl border border-border px-3 py-2 text-xs">
                  <p className="text-foreground/90">{t("translate.keptWords")}</p>
                  <p className="text-muted-foreground">{keptWords.slice(0, 12).join(t("translate.listSep"))}{keptWords.length > 12 ? ` +${keptWords.length - 12}` : ""}</p>
                </div>
              )}
              <button type="button" onClick={() => openVariant(job.variantId!)} className="w-full rounded-xl bg-primary p-3 text-sm font-semibold text-primary-foreground">
                {job.variantId === openWorldId ? tc("action.close") : t("translate.open")}
              </button>
            </div>
          )}

          {job?.status === "failed" && (
            <div className="space-y-3">
              <div className="space-y-1">
                <p className="text-sm text-destructive">{t(`translate.fail.${KNOWN_FAILS.has(job.error ?? "") ? job.error : "model_error"}`, { defaultValue: t("translate.fail.model_error") })}</p>
                <p className="text-xs text-muted-foreground">{t("translate.notCharged")}</p>
              </div>
              {job.error !== "not_found" && (
                <button type="button" onClick={reset} className="w-full rounded-xl border border-border p-3 text-sm hover:bg-accent">
                  {t("translate.retry")}
                </button>
              )}
            </div>
          )}

          {error && (
            <div className="mt-3 space-y-2">
              <p className="text-sm text-destructive">{errorText(error)}</p>
              {error.code === "exists" && error.variantId && (
                <button type="button" onClick={() => openVariant(error.variantId!)} className="w-full rounded-xl border border-border p-3 text-sm hover:bg-accent">{t("translate.openExisting")}</button>
              )}
              {error.code === "no_source_language" && onChangeLanguage && (
                <button type="button" onClick={() => { onClose(); onChangeLanguage(); }} className="w-full rounded-xl border border-border p-3 text-sm hover:bg-accent">{t("translate.changeLanguage")}</button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
